import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const html = readFileSync(new URL("../docs/meta-ads-ultimo-mes/index.html", import.meta.url), "utf8");
const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
assert.ok(script, "dashboard script should exist");
const withoutDomStartup = script.replace(/\nsetupFilters\(\);\s*render\(\);\s*$/, "");
new vm.Script(withoutDomStartup);

const controls = { "channel-filter": "Todos", "campaign-filter": "Todos", "period-filter": "Julho 2026" };
const elements = new Map();
const document = {
  getElementById(id) {
    if (!elements.has(id)) elements.set(id, { value: controls[id] || "", innerHTML: "", textContent: "", replaceChildren(...children) { this.children = children; } });
    return elements.get(id);
  },
  createElement() { return { className: "", innerHTML: "" }; },
};
const data = vm.runInNewContext(`${withoutDomStartup}\n({ report: REPORT_DATA, googleCampaigns: GOOGLE_JULY_CAMPAIGNS, conversationCount, financialSpend, getPreviousReachTarget, filteredData, render })`, { document });
const meta = data.report.paidRows.filter((row) => row.period === "Julho 2026");
const google = data.report.googleAdsHistory.filter((row) => row.period === "Julho 2026");
const billing = data.report.billingRows.filter((row) => row.period === "Julho 2026");
const profile = data.report.organicRows.filter((row) => row.period === "Julho 2026");
const sum = (rows, key) => rows.reduce((total, row) => total + Number(row[key] || 0), 0);

assert.equal(meta.length, 3);
assert.equal(sum(meta, "spend_brl").toFixed(2), "988.33");
assert.equal(sum(meta, "impressions"), 482875);
assert.equal(sum(meta, "reach"), 288612);
assert.equal(sum(meta, "link_clicks"), 546);
assert.equal(data.conversationCount(meta), 36);
assert.equal(billing.length, 1);
assert.equal(billing[0].spend_brl, 988.33);
assert.equal(data.financialSpend({ channel: "Todos", campaign: "Todos", billing }), 988.33);
assert.equal(google.length, 1);
assert.equal(google[0].clicks, 230);
assert.equal(google[0].impressions, 4012);
assert.equal(google[0].conversions, 16);
assert.equal(google[0].spend_brl, 784.95);
assert.equal(sum(data.googleCampaigns, "clicks"), google[0].clicks);
assert.equal(sum(data.googleCampaigns, "impressions"), google[0].impressions);
assert.equal(sum(data.googleCampaigns, "conversions"), google[0].conversions);
assert.equal(sum(data.googleCampaigns, "spend_brl").toFixed(2), "784.95");
assert.equal(profile.length, 6);
assert.ok(profile.every((row) => row.source.includes("01 a 23/07/2026")));
assert.ok(profile.filter((row) => row.approximate).map((row) => row.metric).includes("Alcance"));
assert.equal(data.getPreviousReachTarget("Julho 2026").available, true);
assert.equal(data.getPreviousReachTarget("Julho 2026").value, 24600);
assert.equal(data.filteredData().paid.length, 3);
assert.equal(data.filteredData().organic.length, 6);
data.render();
assert.match(elements.get("management-cards").children[3].innerHTML, /<strong>36<\/strong>/);
assert.match(elements.get("management-cards").children[2].innerHTML, /988,33/);
assert.doesNotMatch(elements.get("management-cards").children[0].innerHTML, /479\.012/);
assert.match(elements.get("google-ads-cards").children[0].innerHTML, /230/);
assert.match(elements.get("google-ads-campaigns").innerHTML, /Campanha pesquisa ES/);
assert.doesNotMatch(elements.get("google-ads-campaigns").innerHTML, /∞|NaN/);
assert.equal(elements.get("organic-bars").children.length, 6);
elements.get("campaign-filter").value = "Impulsionamento - NaCapital";
assert.equal(data.filteredData().paid.length, 1);
assert.equal(data.filteredData().organic.length, 0);
elements.get("campaign-filter").value = "MVP | Search | Coworking Vitória";
data.render();
assert.match(elements.get("google-ads-cards").children[0].innerHTML, /43/);
assert.doesNotMatch(elements.get("google-ads-campaigns").innerHTML, /∞|NaN/);
assert.equal(elements.get("google-ads-history").innerHTML, "");
assert.equal(data.conversationCount(data.report.paidRows.filter((row) => row.period === "Novembro 2026")), 41);
assert.equal(data.conversationCount(data.report.paidRows.filter((row) => row.period === "Dezembro 2026")), 17);

console.log("July dashboard data and script validated.");
