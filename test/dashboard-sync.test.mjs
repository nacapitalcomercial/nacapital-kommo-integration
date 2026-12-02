import test from "node:test";
import assert from "node:assert/strict";
import {
  monthsToSync, readDashboard, writeDashboard, conversationActions,
  applyMetaPaid, applyMetaProfile, applyGoogle, applyKommo, guardClosedMonthSpend,
} from "../scripts/dashboard-sync-lib.mjs";

test("uses Sao Paulo calendar and revisits previous month", () => {
  const periods = monthsToSync(new Date("2026-12-02T12:00:00Z"));
  assert.deepEqual(periods.map((row) => [row.period, row.since, row.until]), [
    ["Dezembro 2026", "2026-12-01", "2026-12-02"],
    ["Novembro 2026", "2026-11-01", "2026-11-30"],
  ]);
  assert.equal(monthsToSync(new Date("2026-12-01T02:00:00Z"))[0].period, "Novembro 2026");
});

test("replaces dashboard data without changing markup", () => {
  const html = '<script>\nconst REPORT_DATA = {"paidRows":[]};\nconst currency = 1;\n</script>';
  const updated = writeDashboard(html, { paidRows: [{ period: "Novembro 2026" }] });
  assert.equal(readDashboard(updated).data.paidRows.length, 1);
  assert.match(updated, /const currency = 1/);
  assert.equal(readDashboard(html.replaceAll("\n", "\r\n")).data.paidRows.length, 0);
});

test("does not double count Meta action aliases or other conversions", () => {
  assert.equal(conversationActions([
    { action_type: "onsite_conversion.messaging_conversation_started_7d", value: "5" },
    { action_type: "messaging_conversation_started_7d", value: "5" },
    { action_type: "lead", value: "3" },
  ]), 5);
});

test("blocks large changes to a documented closed month", () => {
  assert.doesNotThrow(() => guardClosedMonthSpend(100, 105, "Meta spend"));
  assert.throws(() => guardClosedMonthSpend(100, 150, "Meta spend"), /20%/);
});

test("upserts only selected month and keeps WhatsApp separate", () => {
  const data = {
    paidRows: [{ period: "Outubro 2026", spend_brl: 10 }, { period: "Novembro 2026", spend_brl: 99 }],
    billingRows: [], organicRows: [], googleAdsHistory: [], whatsappHistory: [],
  };
  applyMetaPaid(data, "Novembro 2026", [{
    campaign_id: "1", campaign_name: "Teste", spend: "20.00", impressions: "100", reach: "50",
    actions: [{ action_type: "link_click", value: "40" }, { action_type: "messaging_conversation_started_7d", value: "2" }],
  }], "2026-12-02");
  assert.equal(data.paidRows.length, 2);
  assert.equal(data.paidRows[1].attributed_conversations, 2);
  assert.equal(data.paidRows[1].link_clicks, 40);
  assert.equal(data.billingRows[0].spend_brl, 20);
  applyMetaProfile(data, "Novembro 2026", { Alcance: 100 }, "2026-12-02");
  assert.equal(data.organicRows[0].value, 100);
  applyGoogle(data, "Novembro 2026", [{ campaign: { id: "1", name: "Busca" }, metrics: {
    clicks: "3", impressions: "40", conversions: "1.5", costMicros: "2500000",
  } }], "2026-12-02");
  assert.equal(data.googleAdsHistory[0].spend_brl, 2.5);
  applyKommo(data, "Novembro 2026", 7, "2026-12-02");
  assert.equal(data.whatsappHistory[0].received_conversations, 7);
  assert.equal(data.paidRows[1].results, 2);
});
