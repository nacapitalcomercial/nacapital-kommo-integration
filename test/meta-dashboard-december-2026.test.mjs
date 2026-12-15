import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const html = readFileSync(new URL("../docs/meta-ads-ultimo-mes/index.html", import.meta.url), "utf8");
const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
assert.ok(script, "dashboard script should exist");
const withoutDomStartup = script.replace(/\nsetupFilters\(\);\s*render\(\);\s*$/, "");
new vm.Script(withoutDomStartup);

const data = vm.runInNewContext(`${withoutDomStartup}\n({ report: REPORT_DATA, googleCampaigns: GOOGLE_DECEMBER_CAMPAIGNS, conversationCount, financialSpend })`);
const meta = data.report.paidRows.filter((row) => row.period === "Dezembro 2026");
const google = data.report.googleAdsHistory.filter((row) => row.period === "Dezembro 2026");
const billing = data.report.billingRows.filter((row) => row.period === "Dezembro 2026");
const sum = (rows, key) => rows.reduce((total, row) => total + Number(row[key] || 0), 0);

assert.equal(meta.length, 3);
assert.equal(sum(meta, "spend_brl").toFixed(2), "239.89");
assert.equal(sum(meta, "impressions"), 31350);
assert.equal(sum(meta, "reach"), 18031);
assert.equal(sum(meta, "link_clicks"), 569);
assert.equal(sum(meta, "conversations_started"), 17);
assert.equal(data.conversationCount(meta), 17);
assert.equal(billing.length, 1);
assert.equal(billing[0].spend_brl, 239.89);
assert.equal(data.financialSpend({ channel: "Todos", campaign: "Todos", billing }), 239.89);
assert.equal(data.conversationCount(data.report.paidRows.filter((row) => row.period === "Novembro 2026")), 41);
assert.equal(google.length, 1);
assert.equal(google[0].clicks, 196);
assert.equal(google[0].impressions, 2963);
assert.equal(google[0].conversions, 32);
assert.equal(google[0].spend_brl, 512.35);
assert.equal(sum(data.googleCampaigns, "clicks"), google[0].clicks);
assert.equal(sum(data.googleCampaigns, "impressions"), google[0].impressions);
assert.equal(sum(data.googleCampaigns, "conversions"), google[0].conversions);
assert.equal(sum(data.googleCampaigns, "spend_brl").toFixed(2), "512.35");
assert.equal(data.report.organicRows.filter((row) => row.period === "Dezembro 2026").length, 6);

console.log("December dashboard data and script validated.");
