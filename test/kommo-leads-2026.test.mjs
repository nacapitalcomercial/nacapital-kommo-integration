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
      querySelectorAll() { return []; },
    });
    return elements.get(id);
  },
  createElement() { return { value: "", textContent: "" }; },
};
const dashboard = vm.runInNewContext(`${dataFile}\n${code}\n({ setupKommoFilters, renderKommoChart, setKommoMonths })`, { document });
document.getElementById("period-filter").value = "Dezembro 2026";
dashboard.setupKommoFilters();
assert.equal((elements.get("kommo-month-options").innerHTML.match(/data-kommo-month=/g) || []).length, 12);
assert.equal(elements.get("kommo-category-filter").children.length, 8);
dashboard.renderKommoChart();
assert.match(elements.get("kommo-summary").innerHTML, /90/);
assert.equal((elements.get("kommo-bars").innerHTML.match(/class="kommo-row category-/g) || []).length, 7);
const audit = elements.get("kommo-audit-table").innerHTML;
assert.equal((audit.match(/<tr class="(?:is-selected)?">/g) || []).length, 12);
assert.match(audit, /<th scope="row">Ano inteiro<\/th>[\s\S]*<td>997<\/td>/);
assert.match(audit, /<th scope="row">Abril 2026<\/th>[\s\S]*?<td><strong>0<\/strong><\/td>/);
dashboard.setKommoMonths(["2026-01", "2026-03"]);
assert.match(elements.get("kommo-month-summary").textContent, /2 meses selecionados/);
assert.match(elements.get("kommo-summary").innerHTML, /151/);
assert.equal((elements.get("kommo-audit-table").innerHTML.match(/<tr class="is-selected">/g) || []).length, 2);
dashboard.setKommoMonths(["2026-11"]);
assert.equal(data.months["2026-11"].Meta, 30);
assert.match(elements.get("kommo-bars").innerHTML, /Ads Manager: 41 conversas atribuídas/);
assert.match(elements.get("kommo-bars").innerHTML, /não são leads únicos/);
assert.match(elements.get("kommo-audit-table").innerHTML, /<th scope="row">Novembro 2026<\/th>[\s\S]*?<td>41<\/td><\/tr>/);
dashboard.setKommoMonths(Object.keys(data.months));
assert.match(elements.get("kommo-month-summary").textContent, /Ano inteiro/);
assert.equal(elements.get("kommo-all-months").checked, true);
assert.match(elements.get("kommo-summary").innerHTML, /997/);
elements.get("kommo-category-filter").value = "Não sabemos";
dashboard.renderKommoChart();
assert.match(elements.get("kommo-summary").innerHTML, /865/);
dashboard.setKommoMonths(["2026-04"]);
elements.get("kommo-category-filter").value = "Eventos";
dashboard.renderKommoChart();
assert.match(elements.get("kommo-summary").innerHTML, />0<\/strong>/);
assert.equal((elements.get("kommo-bars").innerHTML.match(/class="kommo-row category-/g) || []).length, 1);
dashboard.setKommoMonths([]);
assert.match(elements.get("kommo-summary").innerHTML, /Selecione um ou mais meses/);
assert.match(elements.get("kommo-source").textContent, /Não sabemos|sem origem suficiente/);

console.log("Kommo lead arrivals: monthly totals, category filters, and public data minimization validated.");
