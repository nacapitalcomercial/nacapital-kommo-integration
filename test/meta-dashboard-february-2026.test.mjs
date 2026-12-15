import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const html = readFileSync(new URL("../docs/meta-ads-ultimo-mes/index.html", import.meta.url), "utf8");
const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
assert.ok(script);
const code = script.replace(/\nsetupFilters\(\);\s*render\(\);\s*$/, "");
new vm.Script(code);

const controls = { "channel-filter": "Todos", "campaign-filter": "Todos", "period-filter": "Fevereiro 2026" };
const elements = new Map();
const document = {
  getElementById(id) {
    if (!elements.has(id)) elements.set(id, {
      value: controls[id] || "", innerHTML: "", textContent: "",
      replaceChildren(...children) { this.children = children; },
      insertAdjacentHTML(_position, content) { this.innerHTML += content; },
    });
    return elements.get(id);
  },
  createElement() { return { className: "", innerHTML: "" }; },
};
const dashboard = vm.runInNewContext(`${code}\n({ report: REPORT_DATA, googleCampaigns: GOOGLE_FEBRUARY_CAMPAIGNS, filteredData, getPreviousReachTarget, conversationCount, render })`, { document });
const sum = (rows, key) => rows.reduce((total, row) => total + Number(row[key] || 0), 0);
const filtered = dashboard.filteredData();
assert.equal(filtered.paid.length, 2);
assert.equal(filtered.organic.length, 6);
const profile = Object.fromEntries(filtered.organic.map((row) => [row.metric, row.value]));
assert.deepEqual({ ...profile }, {
  Visualizacoes: 88369,
  Alcance: 15400,
  "Interacoes com o conteudo": 1800,
  "Cliques no link": 78,
  "Visitas ao perfil": 1200,
  Seguidores: 100,
});
assert.ok(filtered.organic.find((row) => row.metric === "Alcance").approximate);
assert.ok(filtered.organic.find((row) => row.metric === "Interacoes com o conteudo").approximate);
assert.ok(filtered.organic.find((row) => row.metric === "Visitas ao perfil").approximate);
assert.equal(filtered.organic.find((row) => row.metric === "Cliques no link").variation, "+66%");
assert.equal(filtered.billing[0].spend_brl, 556.12);
assert.equal(sum(filtered.paid, "spend_brl").toFixed(2), "556.12");
assert.equal(sum(filtered.paid, "impressions"), 15344);
assert.equal(sum(filtered.paid, "reach"), 4551);
assert.equal(sum(filtered.paid, "link_clicks"), 51);
assert.equal(dashboard.conversationCount(filtered.paid), 37);
assert.equal(dashboard.getPreviousReachTarget("Março 2026").value, 19951);
assert.equal(dashboard.getPreviousReachTarget("Fevereiro 2026").value, 9351);
const google = dashboard.report.googleAdsHistory.find((row) => row.period === "Fevereiro 2026");
assert.deepEqual([google.clicks, google.impressions, google.conversions, google.spend_brl], [262, 4307, 28, 921.82]);
for (const key of ["clicks", "impressions", "conversions", "spend_brl"]) {
  assert.equal(sum(dashboard.googleCampaigns, key).toFixed(2), google[key].toFixed(2));
}
dashboard.render();
assert.match(elements.get("management-cards").children[0].innerHTML, /≈ 9\.351/);
assert.match(elements.get("management-cards").children[0].innerHTML, /213%/);
assert.match(elements.get("management-cards").children[1].innerHTML, /≈ 15\.400/);
assert.match(elements.get("management-cards").children[2].innerHTML, /556,12/);
assert.match(elements.get("management-cards").children[3].innerHTML, /<strong>37<\/strong>/);
assert.equal(elements.get("organic-bars").children.length, 6);
assert.match(elements.get("organic-bars").children[0].innerHTML, /88\.369/);
assert.match(elements.get("organic-bars").children[0].innerHTML, /\+116,4%/);
assert.match(elements.get("google-ads-cards").children[0].innerHTML, /262/);
assert.match(elements.get("google-ads-cards").children[2].innerHTML, /28,00/);
assert.match(elements.get("google-ads-campaigns").innerHTML, /Escritório Virtual Estados/);
elements.get("campaign-filter").value = "[Artk] 2026 - Fevereiro - Salas";
dashboard.render();
assert.match(elements.get("management-cards").children[2].innerHTML, /249,05/);
assert.match(elements.get("management-cards").children[3].innerHTML, /<strong>13<\/strong>/);
elements.get("campaign-filter").value = "Campanha pesquisa ES";
dashboard.render();
assert.match(elements.get("google-ads-cards").children[0].innerHTML, /171/);
assert.match(elements.get("google-ads-cards").children[3].innerHTML, /320,05/);
console.log("February Meta Insights, paid data, and filters validated.");
