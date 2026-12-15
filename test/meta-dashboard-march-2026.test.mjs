import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const html = readFileSync(new URL("../docs/meta-ads-ultimo-mes/index.html", import.meta.url), "utf8");
const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
assert.ok(script);
const code = script.replace(/\nsetupFilters\(\);\s*render\(\);\s*$/, "");
new vm.Script(code);

const controls = { "channel-filter": "Todos", "campaign-filter": "Todos", "period-filter": "Março 2026" };
const elements = new Map();
const document = {
  getElementById(id) {
    if (!elements.has(id)) elements.set(id, { value: controls[id] || "", innerHTML: "", textContent: "", replaceChildren(...children) { this.children = children; } });
    return elements.get(id);
  },
  createElement() { return { className: "", innerHTML: "" }; },
};
const dashboard = vm.runInNewContext(`${code}\n({ report: REPORT_DATA, googleCampaigns: GOOGLE_MARCH_CAMPAIGNS, filteredData, getPreviousReachTarget, conversationCount, render })`, { document });
const sum = (rows, key) => rows.reduce((total, row) => total + Number(row[key] || 0), 0);
const filtered = dashboard.filteredData();
assert.equal(filtered.paid.length, 4);
assert.equal(filtered.organic.length, 6);
assert.equal(filtered.billing.length, 1);
assert.equal(filtered.billing[0].spend_brl, 243.98);
assert.equal(sum(filtered.paid, "spend_brl").toFixed(2), "243.98");
assert.equal(sum(filtered.paid, "impressions"), 6981);
assert.equal(sum(filtered.paid, "reach"), 2388);
assert.equal(sum(filtered.paid, "link_clicks"), 24);
assert.equal(dashboard.conversationCount(filtered.paid), 16);
assert.equal(dashboard.report.paidRows.filter((row) => row.period === "Abril 2026").length, 0);
const profile = Object.fromEntries(filtered.organic.map((row) => [row.metric, row.value]));
assert.deepEqual({ ...profile }, {
  Visualizacoes: 96592,
  Alcance: 20600,
  "Interacoes com o conteudo": 2500,
  "Cliques no link": 40,
  "Visitas ao perfil": 1600,
  Seguidores: 151,
});
assert.ok(filtered.organic.find((row) => row.metric === "Alcance").approximate);
const google = dashboard.report.googleAdsHistory.find((row) => row.period === "Março 2026");
assert.deepEqual([google.clicks, google.impressions, google.conversions, google.spend_brl], [106, 1456, 16, 282.65]);
for (const key of ["clicks", "impressions", "conversions", "spend_brl"]) {
  assert.equal(sum(dashboard.googleCampaigns, key).toFixed(2), google[key].toFixed(2));
}
assert.equal(dashboard.getPreviousReachTarget("Março 2026").value, 19951);
assert.equal(dashboard.getPreviousReachTarget("Abril 2026").value, 22988);
dashboard.render();
assert.match(elements.get("management-cards").children[0].innerHTML, /≈ 19\.951/);
assert.match(elements.get("management-cards").children[0].innerHTML, /115%/);
assert.match(elements.get("management-cards").children[1].innerHTML, /≈ 20\.600/);
assert.match(elements.get("management-cards").children[2].innerHTML, /243,98/);
assert.match(elements.get("management-cards").children[3].innerHTML, /<strong>16<\/strong>/);
assert.equal(elements.get("organic-bars").children.length, 6);
assert.match(elements.get("paid-count-label").textContent, /4 campanhas/);
assert.match(elements.get("google-ads-cards").children[0].innerHTML, /106/);
assert.match(elements.get("google-ads-campaigns").innerHTML, /Campanha pesquisa ES/);
assert.doesNotMatch(elements.get("google-ads-campaigns").innerHTML, /∞|NaN/);
elements.get("campaign-filter").value = "[Artk] 2026 - Março - Salas";
dashboard.render();
assert.match(elements.get("management-cards").children[2].innerHTML, /95,17/);
assert.match(elements.get("management-cards").children[3].innerHTML, /<strong>7<\/strong>/);
elements.get("campaign-filter").value = "Escritório Virtual Estados";
dashboard.render();
assert.match(elements.get("google-ads-cards").children[0].innerHTML, /39/);
assert.match(elements.get("google-ads-cards").children[3].innerHTML, /184,82/);
console.log("March dashboard data, source reconciliation, and filters validated.");
