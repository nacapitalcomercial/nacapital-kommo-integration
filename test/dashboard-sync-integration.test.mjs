import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { readDashboard } from "../scripts/dashboard-sync-lib.mjs";

test("collects three APIs and publishes only aggregated values", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "dashboard-sync-"));
  const reportPath = path.join(dir, "index.html");
  const originalFetch = globalThis.fetch;
  const originalEnv = { ...process.env };
  try {
    await fs.writeFile(reportPath,
      '<script>\nconst REPORT_DATA = {"paidRows":[],"billingRows":[],"organicRows":[],"googleAdsHistory":[]};\nconst currency = 1;\n</script>');
    Object.assign(process.env, {
      DASHBOARD_REPORT_PATH: reportPath,
      DASHBOARD_NOW: "2026-12-02T12:00:00Z",
      META_ACCESS_TOKEN: "test-meta", META_IG_USER_ID: "123", META_AD_ACCOUNT_ID: "456",
      GOOGLE_ADS_CLIENT_ID: "test-google", GOOGLE_ADS_CLIENT_SECRET: "test-secret",
      GOOGLE_ADS_REFRESH_TOKEN: "test-refresh", GOOGLE_ADS_DEVELOPER_TOKEN: "test-dev",
      GOOGLE_ADS_CUSTOMER_ID: "789", KOMMO_SUBDOMAIN: "test", KOMMO_LONG_LIVED_TOKEN: "test-kommo",
    });
    globalThis.fetch = async (input) => {
      const url = new URL(input);
      let body;
      if (url.hostname === "graph.facebook.com" && url.pathname.includes("/insights") && url.pathname.includes("act_")) {
        body = { data: [{ campaign_id: "1", campaign_name: "Campanha", spend: "10", impressions: "100", reach: "50",
          actions: [{ action_type: "messaging_conversation_started_7d", value: "2" }] }] };
      } else if (url.hostname === "graph.facebook.com") {
        body = { data: [{ total_value: { value: 25 } }] };
      } else if (url.hostname === "oauth2.googleapis.com") {
        body = { access_token: "test-access" };
      } else if (url.hostname === "googleads.googleapis.com") {
        body = [{ results: [{ campaign: { id: "2", name: "Busca" }, metrics: {
          clicks: "3", impressions: "40", conversions: "1", costMicros: "4000000",
        } }] }];
      } else if (url.pathname === "/api/v4/talks") {
        body = { _embedded: { talks: [{ talk_id: 100, origin: "whatsapp", created_at: Date.parse("2026-11-15T12:00:00Z") / 1000 },
          { talk_id: 101, origin: "whatsapp", created_at: Date.parse("2026-12-01T12:00:00Z") / 1000 }] } };
      } else if (url.pathname.includes("/messages")) {
        body = { _embedded: { messages: [{ type: "incoming", author: { type: "external" } }] } };
      } else throw new Error(`Unexpected test URL: ${url.origin}${url.pathname}`);
      return { ok: true, status: 200, json: async () => body };
    };
    await import(`../scripts/sync-dashboard.mjs?test=${Date.now()}`);
    const result = readDashboard(await fs.readFile(reportPath, "utf8")).data;
    assert.equal(result.paidRows.length, 2);
    assert.equal(result.billingRows.find((row) => row.period === "Novembro 2026").spend_brl, 10);
    assert.equal(result.googleAdsHistory.find((row) => row.period === "Novembro 2026").clicks, 3);
    assert.equal(result.whatsappHistory.find((row) => row.period === "Novembro 2026").received_conversations, 1);
    assert.equal(result.defaultPeriod, "Dezembro 2026");
    assert.doesNotMatch(await fs.readFile(reportPath, "utf8"), /test-secret|test-kommo|test-meta/);
  } finally {
    globalThis.fetch = originalFetch;
    process.env = originalEnv;
    await fs.rm(dir, { recursive: true, force: true });
  }
});
