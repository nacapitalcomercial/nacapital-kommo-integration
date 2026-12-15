import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const html = readFileSync(new URL("../docs/meta-ads-ultimo-mes/index.html", import.meta.url), "utf8");
const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
assert.ok(script);
const code = script.replace(/\nsetupFilters\(\);\s*render\(\);\s*$/, "");
new vm.Script(code);

const controls = { "channel-filter": "Todos", "campaign-filter": "Todos", "period-filter": "Maio 2026" };
const elements = new Map();
const document = {
  getElementById(id) {
    if (!elements.has(id)) elements.set(id, { value: controls[id] || "", innerHTML: "", textContent: "", replaceChildren(...children) { this.children = children; } });
    return elements.get(id);
  },
  createElement() { return { className: "", innerHTML: "" }; },
};
const dashboard = vm.runInNewContext(`${code}\n({ report: REPORT_DATA, getPreviousReachTarget, filteredData, render })`, { document });
const filtered = dashboard.filteredData();
assert.equal(filtered.paid.length, 0);
assert.equal(filtered.organic.length, 6);
assert.equal(filtered.billing.length, 1);
assert.equal(filtered.billing[0].spend_brl, 0);
assert.ok(filtered.billing[0].source.includes("24 linhas"));
const profile = dashboard.report.organicRows.filter((row) => row.period === "Maio 2026");
const values = Object.fromEntries(profile.map((row) => [row.metric, row.value]));
assert.deepEqual({ ...values }, {
  Visualizacoes: 42132,
  Alcance: 8400,
  "Interacoes com o conteudo": 1200,
  "Cliques no link": 10,
  "Visitas ao perfil": 735,
  Seguidores: 82,
});
assert.ok(profile.find((row) => row.metric === "Alcance").approximate);
assert.equal(dashboard.getPreviousReachTarget("Maio 2026").value, 15900);
const google = dashboard.report.googleAdsHistory.find((row) => row.period === "Maio 2026");
assert.deepEqual([google.clicks, google.impressions, google.conversions, google.spend_brl], [0, 0, 0, 0]);
dashboard.render();
assert.match(elements.get("management-cards").children[0].innerHTML, /≈ 15\.900/);
assert.match(elements.get("management-cards").children[0].innerHTML, /53%/);
assert.match(elements.get("management-cards").children[1].innerHTML, /≈ 8\.400/);
assert.match(elements.get("management-cards").children[2].innerHTML, /R\$\s*0,00/);
assert.match(elements.get("management-cards").children[3].innerHTML, /<strong>0<\/strong>/);
assert.equal(elements.get("organic-bars").children.length, 6);
assert.match(elements.get("campaign-bars").innerHTML, /Maio 2026/);
assert.match(elements.get("paid-count-label").textContent, /0 campanhas com entrega/);
assert.match(elements.get("google-ads-cards").children[2].innerHTML, /<strong>0<\/strong>/);
assert.match(elements.get("google-ads-campaigns").innerHTML, /17 linhas/);
elements.get("channel-filter").value = "Organico";
dashboard.render();
assert.doesNotMatch(elements.get("campaign-bars").innerHTML, /24 linhas/);
assert.match(elements.get("google-ads-period").textContent, /Sem dados/);
console.log("May dashboard data, sources, and filters validated.");
