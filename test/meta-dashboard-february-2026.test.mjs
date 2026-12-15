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
assert.equal(filtered.organic.length, 1);
assert.equal(filtered.organic[0].metric, "Alcance");
assert.equal(filtered.organic[0].value, 15400);
assert.ok(filtered.organic[0].approximate);
assert.equal(filtered.billing[0].spend_brl, 556.12);
assert.equal(sum(filtered.paid, "spend_brl").toFixed(2), "556.12");
assert.equal(sum(filtered.paid, "impressions"), 15344);
assert.equal(sum(filtered.paid, "reach"), 4551);
assert.equal(sum(filtered.paid, "link_clicks"), 51);
assert.equal(dashboard.conversationCount(filtered.paid), 37);
assert.equal(dashboard.getPreviousReachTarget("Março 2026").value, 19951);
const google = dashboard.report.googleAdsHistory.find((row) => row.period === "Fevereiro 2026");
assert.deepEqual([google.clicks, google.impressions, google.conversions, google.spend_brl], [262, 4307, 28, 921.82]);
for (const key of ["clicks", "impressions", "conversions", "spend_brl"]) {
  assert.equal(sum(dashboard.googleCampaigns, key).toFixed(2), google[key].toFixed(2));
}
dashboard.render();
assert.match(elements.get("management-cards").children[0].innerHTML, /Comparação mensal indisponível/);
assert.match(elements.get("management-cards").children[1].innerHTML, /≈ 15\.400/);
assert.match(elements.get("management-cards").children[2].innerHTML, /556,12/);
assert.match(elements.get("management-cards").children[3].innerHTML, /<strong>37<\/strong>/);
assert.equal(elements.get("organic-bars").children.length, 1);
assert.match(elements.get("organic-bars").innerHTML, /não estão documentados/);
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
console.log("February paid data, partial profile source, and filters validated.");
