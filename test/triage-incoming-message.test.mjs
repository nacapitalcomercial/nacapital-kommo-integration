import assert from "node:assert/strict";
import test from "node:test";
import { classifyTriageOrigin, classifyTriageText, triageIncomingMessage } from "../src/triage-incoming-message.js";

const settings = {
  pipelineId: 10768071,
  sourceStatusId: 113000544,
  now: () => 2000000000000,
  maxLeadAgeDays: 7,
  allowEvMove: false,
  pipelines: { escritorioVirtual: 10768291, residencia: 10768327, avulsos: 10768331 },
  stages: { evQualificacao: 82572855, residenciaContatoInicial: 82573075, avulsosQualificacao: 82573103 },
  fields: { product: 1077665, origin: 1077667, channel: 1077669 }
};

function fixture(overrides = {}) {
  const lead = {
    id: 123, name: "Cliente confiavel", pipeline_id: 10768071,
    status_id: 113000544, created_at: 1999999990, custom_fields_values: [], ...overrides
  };
  const writes = [];
  const kommo = {
    getLead: async () => lead,
    updateLead: async (id, changes) => {
      writes.push({ id, changes });
      Object.assign(lead, changes);
    }
  };
  return { lead, writes, kommo };
}

const incoming = (text, origin = "waba") => ({ leadId: 123, messageText: text, origin });

test("distinguishes specialist products and leaves broad choices unclassified", () => {
  assert.equal(classifyTriageText("Sala de Reunião")?.pipeline, "avulsos");
  assert.equal(classifyTriageText("Preciso de uma sala privativa")?.pipeline, "residencia");
  assert.equal(classifyTriageText("Quero estação individual mensal")?.product, "Estação de Trabalho");
  assert.equal(classifyTriageText("Endereço fiscal")?.pipeline, "escritorioVirtual");
  assert.equal(classifyTriageText("Sala / Estação"), null);
  assert.equal(classifyTriageText("Sala de reunião ou escritório virtual"), null);
});

test("requires explicit evidence before assigning an advertising origin", () => {
  assert.equal(classifyTriageOrigin("utm_source=meta&utm_medium=paid_social")?.value, "Instagram");
  assert.equal(classifyTriageOrigin("utm_source=google")?.value, "Google");
  assert.equal(classifyTriageOrigin("Vim do Google")?.value, "Google");
  assert.equal(classifyTriageOrigin("Internet"), null);
  assert.equal(classifyTriageOrigin("utm_source=google e utm_source=meta"), null);
});

test("routes a new meeting-room message and fills only missing fields", async () => {
  const { kommo, writes, lead } = fixture();
  const result = await triageIncomingMessage(incoming("Sala de Reunião"), kommo, settings);
  assert.equal(result.status, "routed");
  assert.equal(result.crmWrites, 1);
  assert.equal(writes[0].changes.pipeline_id, 10768331);
  assert.equal(writes[0].changes.status_id, 82573103);
  assert.deepEqual(writes[0].changes.custom_fields_values.map((field) => field.values[0].enum_id), [929477, 929501]);
  assert.equal(lead.name, "Cliente confiavel");
  assert.equal((await triageIncomingMessage(incoming("Sala de Reunião"), kommo, settings)).crmWrites, 0);
});

test("virtual-office interest updates the field but avoids its stage-triggered Salesbot", async () => {
  const { kommo, writes } = fixture();
  const result = await triageIncomingMessage(incoming("Endereço fiscal"), kommo, settings);
  assert.equal(result.status, "fields_updated");
  assert.equal(writes[0].changes.pipeline_id, undefined);
  assert.equal(writes[0].changes.custom_fields_values[0].values[0].enum_id, 929473);
});

test("does not infer a product from Sala / Estação or Internet", async () => {
  const { kommo, writes } = fixture();
  const result = await triageIncomingMessage(incoming("Sala / Estação. Internet"), kommo, settings);
  assert.equal(result.status, "fields_updated");
  assert.deepEqual(writes[0].changes.custom_fields_values.map((field) => field.field_id), [1077669]);
});

test("does not touch other pipelines, channels or conflicting products", async () => {
  const outside = fixture({ pipeline_id: 10768331 });
  assert.equal((await triageIncomingMessage(incoming("Sala de Reunião"), outside.kommo, settings)).crmWrites, 0);
  assert.equal((await triageIncomingMessage(incoming("Sala de Reunião", "email"), outside.kommo, settings)).crmWrites, 0);
  const conflict = fixture({ custom_fields_values: [{ field_id: 1077665, values: [{ enum_id: 929473 }] }] });
  assert.equal((await triageIncomingMessage(incoming("Sala de Reunião"), conflict.kommo, settings)).status, "product_conflict");
  assert.equal(conflict.writes.length, 0);
});

test("does not triage historical or undated leads", async () => {
  const old = fixture({ created_at: 1900000000 });
  const undated = fixture({ created_at: null });
  assert.equal((await triageIncomingMessage(incoming("Sala de Reunião"), old.kommo, settings)).status, "old_or_undated_lead");
  assert.equal((await triageIncomingMessage(incoming("Sala de Reunião"), undated.kommo, settings)).status, "old_or_undated_lead");
  assert.equal(old.writes.length + undated.writes.length, 0);
});

test("does not overwrite a field filled during processing", async () => {
  const changed = fixture();
  let reads = 0;
  changed.kommo.getLead = async () => {
    reads += 1;
    return reads === 1 ? changed.lead : {
      ...changed.lead,
      custom_fields_values: [{ field_id: 1077665, values: [{ enum_id: 929477 }] }]
    };
  };
  assert.equal((await triageIncomingMessage(incoming("Sala de Reunião"), changed.kommo, settings)).status, "fields_changed_before_write");
  assert.equal(changed.writes.length, 0);
});

test("does not write if the destination is missing or a human moves the lead first", async () => {
  const missing = fixture();
  assert.equal((await triageIncomingMessage(incoming("Sala de Reunião"), missing.kommo, {
    ...settings, stages: {}
  })).status, "destination_not_configured");
  const changed = fixture();
  let reads = 0;
  changed.kommo.getLead = async () => {
    reads += 1;
    return reads === 1 ? changed.lead : { ...changed.lead, pipeline_id: 10768291 };
  };
  assert.equal((await triageIncomingMessage(incoming("Sala de Reunião"), changed.kommo, settings)).status, "changed_before_write");
  assert.equal(changed.writes.length, 0);
});
