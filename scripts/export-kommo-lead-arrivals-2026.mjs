import { writeFile } from "node:fs/promises";

const subdomain = process.env.KOMMO_SUBDOMAIN;
const token = process.env.KOMMO_LONG_LIVED_TOKEN;
if (!/^[a-z0-9-]+$/.test(subdomain || "") || !token) {
  throw new Error("Defina KOMMO_SUBDOMAIN e KOMMO_LONG_LIVED_TOKEN no ambiente.");
}

const base = `https://${subdomain}.kommo.com/api/v4`;
const categories = ["Instagram", "Google", "Indicação", "Meta", "Base / Retorno", "Não sabemos", "Eventos"];
const fields = {
  origin: 1077667, channel: 1077669, campaign: 1077671,
  utmSource: 222464, utmMedium: 222460, gclid: 222474,
  metaAd: 1082085, metaAdset: 1082087, metaCampaign: 1082089,
  metaCreative: 1082091, metaSource: 1082093,
  contactOrigin: 1020508,
};
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function get(path) {
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const response = await fetch(`${base}${path}`, {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(30000),
      });
      if (response.status === 429 || response.status >= 500) {
        await pause(1000 * (attempt + 1));
        continue;
      }
      if (response.status === 204) return {};
      if (!response.ok) throw new Error(`Kommo ${path.split("?")[0]}: HTTP ${response.status}`);
      return response.json();
    } catch (error) {
      if (/HTTP 4\d\d/.test(error.message || "")) throw error;
      if (attempt === 4) throw new Error(`Kommo ${path.split("?")[0]}: falha de rede após retentativas`, { cause: error });
      await pause(1000 * (attempt + 1));
    }
  }
  throw new Error(`Kommo ${path.split("?")[0]}: tentativas esgotadas`);
}

function field(entity, id) {
  return entity?.custom_fields_values?.find((item) => item.field_id === id)?.values
    ?.map((item) => String(item.value ?? "").trim()).filter(Boolean).join(" | ") || "";
}

function plain(value) {
  return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function classify(lead, contact) {
  const origin = plain(field(lead, fields.origin) || field(contact, fields.contactOrigin));
  const utm = plain(field(lead, fields.utmSource));
  const medium = plain(field(lead, fields.utmMedium));
  const metaSource = plain(field(lead, fields.metaSource));
  const tags = plain((lead._embedded?.tags || []).map((tag) => tag.name).join(" "));
  const metaId = [fields.metaAd, fields.metaAdset, fields.metaCampaign, fields.metaCreative]
    .some((id) => Boolean(field(lead, id)));
  const metaPaid = metaId || /\bad\b|paid|cpc/.test(metaSource)
    || (/instagram|facebook|meta/.test(utm) && /paid|cpc|ads/.test(medium));
  const googlePaid = Boolean(field(lead, fields.gclid))
    || (/google/.test(utm) && /paid|cpc|ppc/.test(medium));
  if (metaPaid && googlePaid) return { category: "Não sabemos", evidence: "conflito técnico" };
  if (metaPaid) return { category: "Meta", evidence: "rastro pago Meta" };
  if (googlePaid) return { category: "Google", evidence: "rastro pago Google" };
  if (/\bevento?s?\b/.test(origin)) return { category: "Eventos", evidence: "origem declarada" };
  if (/indic|parceir/.test(origin)) return { category: "Indicação", evidence: "origem declarada" };
  if (/base|retorno|reativ|recorrente|ex.cliente|cliente antigo/.test(`${origin} ${tags}`)) {
    return { category: "Base / Retorno", evidence: "origem ou etiqueta explícita" };
  }
  if (/google/.test(`${origin} ${utm}`)) return { category: "Google", evidence: "origem declarada" };
  if (/instagram/.test(`${origin} ${utm}`)) return { category: "Instagram", evidence: "origem declarada" };
  return { category: "Não sabemos", evidence: "sem origem suficiente" };
}

function monthInSaoPaulo(unixSeconds) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit",
  }).formatToParts(new Date(unixSeconds * 1000));
  return `${parts.find((item) => item.type === "year").value}-${parts.find((item) => item.type === "month").value}`;
}

const start = Math.floor(Date.parse("2026-01-01T00:00:00-03:00") / 1000);
const end = Math.floor(Date.parse("2026-12-31T23:59:59-03:00") / 1000);
const leads = new Map();
for (let page = 1; page <= 100; page++) {
  const query = new URLSearchParams({
    limit: "250", page: String(page), with: "contacts",
    "filter[created_at][from]": String(start), "filter[created_at][to]": String(end),
    "order[created_at]": "asc",
  });
  const batch = (await get(`/leads?${query}`))?._embedded?.leads || [];
  for (const lead of batch) leads.set(lead.id, lead);
  if (page % 5 === 0 || batch.length < 250) console.error(`Leads lidos: ${leads.size} (página ${page})`);
  if (batch.length < 250) break;
  if (page === 100) throw new Error("Limite de paginação: extração incompleta");
  await pause(200);
}

const contactIds = [...new Set([...leads.values()].map((lead) =>
  lead._embedded?.contacts?.find((item) => item.is_main)?.id || lead._embedded?.contacts?.[0]?.id
).filter(Boolean))];
const contacts = new Map();
for (let offset = 0; offset < contactIds.length; offset += 20) {
  const ids = contactIds.slice(offset, offset + 20);
  const query = ids.map((id) => `filter[id][]=${id}`).join("&");
  const batch = (await get(`/contacts?limit=20&${query}`))?._embedded?.contacts || [];
  for (const contact of batch) contacts.set(contact.id, contact);
  if (offset % 400 === 0) console.error(`Contatos de apoio lidos: ${offset + ids.length}/${contactIds.length}`);
  await pause(200);
}

const months = Object.fromEntries(Array.from({ length: 12 }, (_, index) => [
  `2026-${String(index + 1).padStart(2, "0")}`,
  Object.fromEntries(categories.map((category) => [category, 0])),
]));
const evidence = {};
let outsideYear = 0;
for (const lead of leads.values()) {
  const month = monthInSaoPaulo(lead.created_at);
  if (!months[month]) { outsideYear++; continue; }
  const contactId = lead._embedded?.contacts?.find((item) => item.is_main)?.id
    || lead._embedded?.contacts?.[0]?.id;
  const result = classify(lead, contacts.get(contactId));
  months[month][result.category]++;
  evidence[result.evidence] = (evidence[result.evidence] || 0) + 1;
}
if (outsideYear) throw new Error(`${outsideYear} leads fora de 2026: verifique o filtro da API`);

const totals = Object.fromEntries(categories.map((category) => [
  category, Object.values(months).reduce((sum, row) => sum + row[category], 0),
]));
const output = {
  year: 2026,
  asOf: new Date().toISOString(),
  source: "Kommo API v4/leads, created_at; origem do contato usada apenas como fallback",
  metric: "Leads criados no Kommo, um por ID, agrupados por mês em America/Sao_Paulo",
  categories,
  months,
  totals,
  total: leads.size,
  evidence,
  contactFallbackAvailable: contacts.size,
  caveat: "Não sabemos não equivale a orgânico. Meta requer rastro pago; Eventos requer origem declarada, não apenas interesse no serviço. Campos atuais podem ter sido editados após a criação do lead. Dezembro é parcial até a data da extração.",
};
if (Object.values(totals).reduce((sum, count) => sum + count, 0) !== leads.size) {
  throw new Error("Conciliação dos totais falhou");
}
const target = new URL("../docs/meta-ads-ultimo-mes/kommo-leads-2026.js", import.meta.url);
await writeFile(target, `globalThis.KOMMO_LEADS_2026 = ${JSON.stringify(output, null, 2)};\n`);
console.log(JSON.stringify({ total: output.total, totals, evidence, months: Object.fromEntries(Object.entries(months).map(([month, row]) => [month, Object.values(row).reduce((sum, count) => sum + count, 0)])), asOf: output.asOf }, null, 2));
