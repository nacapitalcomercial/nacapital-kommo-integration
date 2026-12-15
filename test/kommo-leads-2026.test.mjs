import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const dataFile = readFileSync(new URL("../docs/meta-ads-ultimo-mes/kommo-leads-2026.js", import.meta.url), "utf8");
const data = vm.runInNewContext(`${dataFile}\nKOMMO_LEADS_2026`);
assert.equal(data.year, 2026);
assert.equal(data.total, 997);
assert.equal(Object.keys(data.months).length, 12);
assert.equal(data.categories.length, 7);
assert.equal(Object.values(data.totals).reduce((sum, value) => sum + value, 0), data.total);
assert.equal(Object.values(data.months).reduce((sum, row) => sum + Object.values(row).reduce((part, value) => part + value, 0), 0), data.total);
assert.equal(data.months["2026-01"].Eventos, 0);
assert.equal(Object.values(data.months["2026-12"]).reduce((sum, value) => sum + value, 0), 90);
assert.doesNotMatch(dataFile, /"(?:leadId|contactId|phone|email|name)"\s*:/i);

const html = readFileSync(new URL("../docs/meta-ads-ultimo-mes/index.html", import.meta.url), "utf8");
assert.match(html, /<script src="kommo-leads-2026\.js"><\/script>/);
const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
assert.ok(script);
const code = script.replace(/\nsetupFilters\(\);\s*render\(\);\s*$/, "");
const elements = new Map();
const document = {
  getElementById(id) {
    if (!elements.has(id)) elements.set(id, {
      value: "", innerHTML: "", textContent: "", children: [],
      replaceChildren(...children) { this.children = children; this.value = children[0]?.value || ""; },
      addEventListener() {},
    });
    return elements.get(id);
  },
  createElement() { return { value: "", textContent: "" }; },
};
const dashboard = vm.runInNewContext(`${dataFile}\n${code}\n({ setupKommoFilters, renderKommoChart })`, { document });
document.getElementById("period-filter").value = "Dezembro 2026";
dashboard.setupKommoFilters();
assert.equal(elements.get("kommo-month-filter").children.length, 12);
assert.equal(elements.get("kommo-category-filter").children.length, 8);
dashboard.renderKommoChart();
assert.match(elements.get("kommo-summary").innerHTML, /90/);
assert.equal((elements.get("kommo-bars").innerHTML.match(/class="kommo-row category-/g) || []).length, 7);
elements.get("kommo-month-filter").value = "2026-04";
elements.get("kommo-category-filter").value = "Eventos";
dashboard.renderKommoChart();
assert.match(elements.get("kommo-summary").innerHTML, />0<\/strong>/);
assert.equal((elements.get("kommo-bars").innerHTML.match(/class="kommo-row category-/g) || []).length, 1);
assert.match(elements.get("kommo-source").textContent, /Não sabemos|sem origem suficiente/);

console.log("Kommo lead arrivals: monthly totals, category filters, and public data minimization validated.");
