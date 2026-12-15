import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const html = readFileSync(new URL("../docs/meta-ads-ultimo-mes/index.html", import.meta.url), "utf8");
const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
assert.ok(script);
const code = script.replace(/\nsetupFilters\(\);\s*render\(\);\s*$/, "");
new vm.Script(code);

const controls = { "channel-filter": "Todos", "campaign-filter": "Todos", "period-filter": "Janeiro 2026" };
const elements = new Map();
const document = {
  getElementById(id) {
    if (!elements.has(id)) elements.set(id, { value: controls[id] || "", innerHTML: "", textContent: "", replaceChildren(...children) { this.children = children; } });
    return elements.get(id);
  },
  createElement() { return { className: "", innerHTML: "" }; },
};
const dashboard = vm.runInNewContext(`${code}\n({ report: REPORT_DATA, googleCampaigns: GOOGLE_JANUARY_CAMPAIGNS, filteredData, getPreviousReachTarget, conversationCount, render })`, { document });
const sum = (rows, key) => rows.reduce((total, row) => total + Number(row[key] || 0), 0);
const filtered = dashboard.filteredData();
assert.equal(filtered.paid.length, 1);
assert.equal(filtered.paid[0].campaign, "[Artk] 2026 - Janeiro - Escritório Virtual");
assert.equal(filtered.billing.length, 1);
assert.equal(filtered.billing[0].spend_brl, 142.59);
assert.equal(sum(filtered.paid, "impressions"), 4363);
assert.equal(sum(filtered.paid, "reach"), 1951);
assert.equal(sum(filtered.paid, "link_clicks"), 19);
assert.equal(dashboard.conversationCount(filtered.paid), 10);
assert.equal(filtered.organic.length, 6);
const profile = Object.fromEntries(filtered.organic.map((row) => [row.metric, row.value]));
assert.deepEqual({ ...profile }, {
  Visualizacoes: 41322,
  Alcance: 7400,
  "Interacoes com o conteudo": 556,
  "Cliques no link": 47,
  "Visitas ao perfil": 810,
  Seguidores: 96,
});
assert.ok(filtered.organic.find((row) => row.metric === "Alcance").approximate);
assert.equal(filtered.organic.find((row) => row.metric === "Visualizacoes").variation, "-45,4%");
assert.equal(filtered.organic.find((row) => row.metric === "Cliques no link").variation, "+2,3 mil%");
const google = dashboard.report.googleAdsHistory.find((row) => row.period === "Janeiro 2026");
assert.deepEqual([google.clicks, google.impressions, google.conversions, google.spend_brl], [111, 3175, 27.99, 308.04]);
for (const key of ["clicks", "impressions", "conversions", "spend_brl"]) {
  assert.equal(sum(dashboard.googleCampaigns, key).toFixed(2), google[key].toFixed(2));
}
assert.equal(dashboard.getPreviousReachTarget("Janeiro 2026").available, false);
assert.equal(dashboard.getPreviousReachTarget("Fevereiro 2026").value, 9351);
dashboard.render();
assert.match(elements.get("management-cards").children[0].innerHTML, /Comparação mensal indisponível/);
assert.match(elements.get("management-cards").children[1].innerHTML, /≈ 7\.400/);
assert.match(elements.get("management-cards").children[2].innerHTML, /142,59/);
assert.match(elements.get("management-cards").children[3].innerHTML, /<strong>10<\/strong>/);
assert.equal(elements.get("organic-bars").children.length, 6);
assert.match(elements.get("organic-bars").children[0].innerHTML, /41\.322/);
assert.match(elements.get("google-ads-cards").children[0].innerHTML, /111/);
assert.match(elements.get("google-ads-cards").children[2].innerHTML, /27,99/);
assert.match(elements.get("google-ads-campaigns").innerHTML, /Captação Leads/);
elements.get("campaign-filter").value = "Captação Leads  P-Max - Escritorio Virtual";
dashboard.render();
assert.match(elements.get("google-ads-cards").children[0].innerHTML, /49/);
assert.match(elements.get("google-ads-cards").children[3].innerHTML, /34,71/);
console.log("January Meta Insights, paid campaigns, and Google filters validated.");
