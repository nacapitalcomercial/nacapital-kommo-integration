import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const html = readFileSync(new URL("../docs/meta-ads-ultimo-mes/index.html", import.meta.url), "utf8");
const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
assert.ok(script);
const code = script.replace(/\nsetupFilters\(\);\s*render\(\);\s*$/, "");
new vm.Script(code);

const controls = { "channel-filter": "Todos", "campaign-filter": "Todos", "period-filter": "Abril 2026" };
const elements = new Map();
const document = {
  getElementById(id) {
    if (!elements.has(id)) elements.set(id, { value: controls[id] || "", innerHTML: "", textContent: "", replaceChildren(...children) { this.children = children; } });
    return elements.get(id);
  },
  createElement() { return { className: "", innerHTML: "" }; },
};
const dashboard = vm.runInNewContext(`${code}\n({ report: REPORT_DATA, filteredData, getPreviousReachTarget, render })`, { document });
assert.equal(dashboard.report.paidRows.filter((row) => row.period === "Abril 2026").length, 0, "campaigns ending in April were reconciled to March delivery");
assert.equal(dashboard.report.paidRows.filter((row) => row.period === "Março 2026").length, 4);
const filtered = dashboard.filteredData();
assert.equal(filtered.paid.length, 0, "campaigns grouped by end date must not count as April spend");
assert.equal(filtered.billing.length, 1);
assert.equal(filtered.billing[0].spend_brl, 0);
assert.equal(filtered.organic.length, 6);
const profile = Object.fromEntries(filtered.organic.map((row) => [row.metric, row.value]));
assert.deepEqual({ ...profile }, {
  Visualizacoes: 47024,
  Alcance: 15900,
  "Interacoes com o conteudo": 1600,
  "Cliques no link": 0,
  "Visitas ao perfil": 775,
  Seguidores: 88,
});
assert.ok(filtered.organic.find((row) => row.metric === "Alcance").approximate);
assert.equal(dashboard.getPreviousReachTarget("Abril 2026").value, 22988);
const google = dashboard.report.googleAdsHistory.find((row) => row.period === "Abril 2026");
assert.deepEqual([google.clicks, google.impressions, google.conversions, google.spend_brl], [0, 0, 0, 0]);
dashboard.render();
assert.match(elements.get("management-cards").children[0].innerHTML, /≈ 22\.988/);
assert.match(elements.get("management-cards").children[0].innerHTML, /69%/);
assert.match(elements.get("management-cards").children[1].innerHTML, /≈ 15\.900/);
assert.match(elements.get("management-cards").children[2].innerHTML, /R\$\s*0,00/);
assert.match(elements.get("management-cards").children[3].innerHTML, /<strong>0<\/strong>/);
assert.equal(elements.get("organic-bars").children.length, 6);
assert.match(elements.get("campaign-bars").innerHTML, /Abril 2026/);
assert.match(elements.get("paid-count-label").textContent, /0 campanhas com entrega/);
assert.match(elements.get("google-ads-cards").children[2].innerHTML, /<strong>0<\/strong>/);
assert.match(elements.get("google-ads-campaigns").innerHTML, /17 linhas/);
elements.get("channel-filter").value = "Organico";
dashboard.render();
assert.doesNotMatch(elements.get("campaign-bars").innerHTML, /24 linhas/);
console.log("April dashboard data, source scope, and filters validated.");
