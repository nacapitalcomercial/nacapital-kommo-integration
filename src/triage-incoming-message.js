import { normalizeText } from "./keywords.js";

const WHATSAPP_ORIGINS = new Set(["waba", "whatsapp"]);

export function classifyTriageText(text) {
  const value = normalizeText(text);
  const shortStay = /\b(por hora|por horas|diaria|uso avulso|uso pontual|sala de reuniao|reuniao por hora)\b/.test(value);
  const virtual = /\b(escritorio virtual|endereco fiscal|endereco comercial|domicilio fiscal)\b/.test(value);
  const privateRoom = /\b(sala privativa|sala privada)\b/.test(value) && !shortStay;
  const desk = /\b(estacao de trabalho|estacao individual|mesa mensal|coworking mensal)\b/.test(value) && !shortStay;
  const matches = [
    virtual && { product: "Escritorio Virtual", pipeline: "escritorioVirtual", stage: "evQualificacao", enumId: 929473 },
    shortStay && { product: "Avulsos", pipeline: "avulsos", stage: "avulsosQualificacao", enumId: 929477 },
    privateRoom && { product: "Sala Privativa", pipeline: "residencia", stage: "residenciaContatoInicial", enumId: 939217 },
    desk && { product: "Estação de Trabalho", pipeline: "residencia", stage: "residenciaContatoInicial", enumId: 939215 }
  ].filter(Boolean);
  return matches.length === 1 ? matches[0] : null;
}

export function classifyTriageOrigin(text) {
  const value = normalizeText(text);
  const sources = [...value.matchAll(/utm_source\s*=\s*([a-z0-9_-]+)/g)].map((match) => match[1]);
  const google = sources.includes("google") || /\b(vim|encontrei|vi (um )?anuncio|pesquisei).{0,35}\bgoogle\b/.test(value);
  const instagram = sources.some((source) => ["meta", "instagram", "facebook"].includes(source)) ||
    /\b(vim|encontrei|vi (um )?anuncio).{0,35}\b(instagram|facebook)\b/.test(value);
  if (google === instagram) return null;
  return google ? { value: "Google", enumId: 929483 } : { value: "Instagram", enumId: 929485 };
}

function currentField(lead, fieldId) {
  return lead.custom_fields_values?.find((field) => Number(field.field_id) === Number(fieldId))?.values?.[0] || null;
}

function selectField(fieldId, enumId, value) {
  return { field_id: fieldId, values: [{ enum_id: enumId, value }] };
}

export async function triageIncomingMessage(message, kommo, settings) {
  if (!WHATSAPP_ORIGINS.has(message.origin)) return { status: "unsupported_channel", crmWrites: 0 };
  if (!settings.pipelineId || !settings.sourceStatusId) return { status: "not_configured", crmWrites: 0 };

  const lead = await kommo.getLead(message.leadId);
  if (!lead || Number(lead.pipeline_id) !== settings.pipelineId ||
      Number(lead.status_id) !== settings.sourceStatusId) {
    return { status: "outside_inbox", crmWrites: 0 };
  }
  const ageMs = (settings.now?.() ?? Date.now()) - Number(lead.created_at) * 1000;
  if (!Number.isFinite(ageMs) || ageMs < 0 || ageMs > (settings.maxLeadAgeDays ?? 7) * 86400000) {
    return { status: "old_or_undated_lead", crmWrites: 0 };
  }

  const product = classifyTriageText(message.messageText);
  const origin = classifyTriageOrigin(message.messageText);
  const fields = settings.fields;
  const existingProduct = currentField(lead, fields.product);
  if (product && existingProduct && Number(existingProduct.enum_id) !== product.enumId) {
    return { status: "product_conflict", crmWrites: 0 };
  }

  const changes = [];
  if (product && !existingProduct && fields.product) {
    changes.push(selectField(fields.product, product.enumId, product.product));
  }
  if (!currentField(lead, fields.channel) && fields.channel) {
    changes.push(selectField(fields.channel, 929501, "whatsapp"));
  }
  if (origin && !currentField(lead, fields.origin) && fields.origin) {
    changes.push(selectField(fields.origin, origin.enumId, origin.value));
  }

  const route = product && (product.pipeline !== "escritorioVirtual" || settings.allowEvMove);
  const pipelineId = route ? settings.pipelines[product.pipeline] : null;
  const statusId = route ? settings.stages[product.stage] : null;
  if (route && (!pipelineId || !statusId)) {
    return { status: "destination_not_configured", crmWrites: 0 };
  }
  if (!changes.length && !route) return { status: "no_change", crmWrites: 0 };

  const latest = await kommo.getLead(message.leadId);
  if (Number(latest?.pipeline_id) !== settings.pipelineId ||
      Number(latest?.status_id) !== settings.sourceStatusId) {
    return { status: "changed_before_write", crmWrites: 0 };
  }
  for (const field of changes) {
    if (currentField(latest, field.field_id)) {
      return { status: "fields_changed_before_write", crmWrites: 0 };
    }
  }
  await kommo.updateLead(message.leadId, {
    ...(route ? { pipeline_id: pipelineId, status_id: statusId } : {}),
    ...(changes.length ? { custom_fields_values: changes } : {})
  });
  return { status: route ? "routed" : "fields_updated", crmWrites: 1, product: product?.product || null };
}
