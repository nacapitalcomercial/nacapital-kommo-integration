import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const html = readFileSync(new URL("../docs/meta-ads-ultimo-mes/index.html", import.meta.url), "utf8");
assert.match(html, /<h1>Painel de mídia<\/h1>/);
assert.match(html, /<details class="hero-methodology">\s*<summary>Fontes e critérios<\/summary>/);
assert.match(html, /Instagram Insights<\/a>.*Meta Ads Manager<\/a>.*Google Ads<\/a>/s);
const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
assert.ok(script);
const code = script.replace(/\nsetupFilters\(\);\s*render\(\);\s*$/, "");
new vm.Script(code);

const elements = new Map();
const document = {
  getElementById(id) {
    if (!elements.has(id)) elements.set(id, {
      value: "", children: [], innerHTML: "", textContent: "",
      replaceChildren(...children) { this.children = children; this.value = children[0]?.value || ""; },
      addEventListener() {},
      querySelectorAll() { return []; },
    });
    return elements.get(id);
  },
  createElement() { return { value: "", textContent: "" }; },
};
const dashboard = vm.runInNewContext(`${code}\n({ setupFilters, filteredData, report: REPORT_DATA })`, { document });
dashboard.setupFilters();
const periodFilter = elements.get("period-filter");
const periods = periodFilter.children.map((item) => item.value);
assert.deepEqual(periods, [
  "Dezembro 2026", "Novembro 2026", "Outubro 2026", "Setembro 2026",
  "Agosto 2026", "Julho 2026", "Junho 2026", "Maio 2026",
  "Abril 2026", "Março 2026", "Fevereiro 2026", "Janeiro 2026",
]);
assert.equal(periodFilter.value, "Dezembro 2026");
periodFilter.value = "Janeiro 2026";
assert.equal(dashboard.filteredData().organic.length, 6);
assert.equal(dashboard.filteredData().paid.length, 1);
console.log("Period filter exposes only the 12 months of 2026.");
