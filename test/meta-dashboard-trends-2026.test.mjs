import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const html = readFileSync(new URL("../docs/meta-ads-ultimo-mes/index.html", import.meta.url), "utf8");
const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
assert.ok(script);
const code = script.replace(/\nsetupFilters\(\);\s*render\(\);\s*$/, "");
const elements = new Map();
const document = {
  getElementById(id) {
    if (!elements.has(id)) elements.set(id, { value: "", innerHTML: "" });
    return elements.get(id);
  },
};
const dashboard = vm.runInNewContext(`${code}\n({ monthlyMetaMetrics, monthlyGoogleMetrics, renderTrendChart, trendSelection })`, { document });

assert.equal(dashboard.monthlyMetaMetrics("Janeiro 2026").spend, 142.59);
assert.equal(dashboard.monthlyMetaMetrics("Março 2026").conversations, 16);
assert.equal(dashboard.monthlyMetaMetrics("Abril 2026").spend, 0);
assert.equal(dashboard.monthlyMetaMetrics("Abril 2026").impressions, 0);
assert.equal(dashboard.monthlyMetaMetrics("Julho 2026").approximate, true);
assert.equal(dashboard.monthlyGoogleMetrics("Junho 2026").clicks, 97);
assert.equal(dashboard.monthlyGoogleMetrics("Junho 2026").conversions, 0);
assert.equal(dashboard.monthlyGoogleMetrics("Dezembro 2026").clicks, 196);

for (const kind of ["meta", "google"]) {
  dashboard.renderTrendChart(kind, "Dezembro 2026");
  const plot = elements.get(`${kind}-trend-plot`).innerHTML;
  assert.match(plot, /<svg class="trend-line"/);
  assert.match(plot, /<path class="trend-line-path series-0"/);
  assert.match(plot, /<path class="trend-line-path series-1"/);
  assert.match(plot, /<path class="trend-line-path series-2"/);
  assert.match(plot, /<path class="trend-line-path series-3"/);
  assert.match(plot, / C\d/);
  assert.doesNotMatch(plot, /trend-bars|trend-fill/);
  assert.equal((plot.match(/data-period="/g) || []).length, 12);
  assert.equal((elements.get(`${kind}-trend-controls`).innerHTML.match(/data-metric="/g) || []).length, 4);
  assert.equal((elements.get(`${kind}-trend-controls`).innerHTML.match(/aria-pressed="true"/g) || []).length, 4);
  assert.match(elements.get(`${kind}-trend-axes`).textContent, /tendências relativas/);
  assert.match(plot, />100%<|>100%<\/text>/);
  assert.match(plot, /data-period="Janeiro 2026"/);
  assert.match(plot, /data-period="Dezembro 2026"/);
  assert.match(elements.get(`${kind}-trend-current`).innerHTML, /recorte parcial/);
  assert.doesNotMatch(plot, /NaN|undefined/);
}

document.getElementById("period-filter").value = "Março 2026";
elements.get("meta-trend-controls").onclick({ target: { closest: () => ({ dataset: { metric: "impressions" } }) } });
assert.deepEqual([...dashboard.trendSelection.meta], ["reach", "spend", "conversations"]);
assert.equal((elements.get("meta-trend-controls").innerHTML.match(/aria-pressed="true"/g) || []).length, 3);
assert.doesNotMatch(elements.get("meta-trend-plot").innerHTML, /<path class="trend-line-path series-2"/);
elements.get("meta-trend-controls").onclick({ target: { closest: () => ({ dataset: { metric: "impressions" } }) } });
assert.deepEqual([...dashboard.trendSelection.meta], ["reach", "spend", "impressions", "conversations"]);
assert.match(elements.get("meta-trend-plot").innerHTML, /<path class="trend-line-path series-2"/);

dashboard.trendSelection.meta = ["conversations"];
dashboard.renderTrendChart("meta", "Março 2026");
assert.match(elements.get("meta-trend-current").innerHTML, /16/);
dashboard.trendSelection.google = ["spend"];
dashboard.renderTrendChart("google", "Junho 2026");
assert.match(elements.get("google-trend-current").innerHTML, /R\$\s240,95/);

console.log("2026 Meta and Google monthly charts validated.");
