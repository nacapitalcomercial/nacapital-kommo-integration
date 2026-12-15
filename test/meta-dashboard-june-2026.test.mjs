import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const html = readFileSync(new URL("../docs/meta-ads-ultimo-mes/index.html", import.meta.url), "utf8");
const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
assert.ok(script);
const code = script.replace(/\nsetupFilters\(\);\s*render\(\);\s*$/, "");
new vm.Script(code);

const elements = new Map();
const controls = { "channel-filter": "Todos", "campaign-filter": "Todos", "period-filter": "Junho 2026" };
const document = {
  getElementById(id) {
    if (!elements.has(id)) elements.set(id, { value: controls[id] || "", innerHTML: "", textContent: "", replaceChildren(...children) { this.children = children; } });
    return elements.get(id);
  },
  createElement() { return { className: "", innerHTML: "" }; },
};
const dashboard = vm.runInNewContext(`${code}\n({ report: REPORT_DATA, campaigns: GOOGLE_JUNE_CAMPAIGNS, filteredData, render })`, { document });
const sum = (rows, key) => rows.reduce((total, row) => total + Number(row[key] || 0), 0);
const google = dashboard.report.googleAdsHistory.find((row) => row.period === "Junho 2026");
assert.ok(google);
assert.deepEqual([google.clicks, google.impressions, google.conversions, google.spend_brl], [97, 1987, 0, 240.95]);
for (const key of ["clicks", "impressions", "conversions", "spend_brl"]) {
  assert.equal(sum(dashboard.campaigns, key).toFixed(2), google[key].toFixed(2));
}
assert.equal(dashboard.filteredData().paid.length, 0);
assert.equal(dashboard.filteredData().organic.length, 0);
assert.equal(dashboard.filteredData().billing.length, 1);
assert.equal(dashboard.filteredData().billing[0].spend_brl, 0);
dashboard.render();
assert.match(elements.get("management-cards").children[2].innerHTML, /R\$\s*0,00/);
assert.match(elements.get("management-cards").children[3].innerHTML, /<strong>0<\/strong>/);
assert.match(elements.get("management-cards").children[1].innerHTML, /indisponível/);
assert.match(elements.get("organic-bars").innerHTML, /não disponível/);
assert.match(elements.get("google-ads-cards").children[0].innerHTML, /97/);
assert.match(elements.get("google-ads-cards").children[2].innerHTML, /<strong>0<\/strong>/);
assert.match(elements.get("google-ads-cards").children[2].innerHTML, /cliques não equivalem a conversões/);
assert.match(elements.get("google-ads-campaigns").innerHTML, /Campanha pesquisa ES/);
assert.match(elements.get("google-ads-campaigns").innerHTML, /<td>0<\/td>/);
assert.doesNotMatch(elements.get("google-ads-campaigns").innerHTML, /∞|NaN/);
assert.match(elements.get("campaign-bars").innerHTML, /24 linhas/);
assert.match(elements.get("campaign-bars").innerHTML, /Cliques no link<\/span><strong>0<\/strong>/);
assert.match(elements.get("campaign-bars").innerHTML, /Conversas atribuídas<\/span><strong>0<\/strong>/);
assert.match(elements.get("paid-count-label").textContent, /0 campanhas com entrega/);
elements.get("campaign-filter").value = "MVP | Search | Coworking Vitória";
dashboard.render();
assert.match(elements.get("google-ads-cards").children[0].innerHTML, /80/);
assert.match(elements.get("google-ads-cards").children[3].innerHTML, /174,98/);
assert.doesNotMatch(elements.get("campaign-bars").innerHTML, /24 linhas/);
console.log("June dashboard data, filters, and zero-value display validated.");
