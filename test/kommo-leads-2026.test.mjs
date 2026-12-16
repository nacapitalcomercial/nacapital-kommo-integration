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
assert.match(html, /Origens dos leads e resultados de mídia/);
assert.ok(html.indexOf('id="crm-origin-bars"') < html.indexOf('class="media-overview"'));
assert.doesNotMatch(html, /id="kommo-bars"/);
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
assert.equal(elements.get("kommo-category-filter").children.length, 3);
dashboard.renderKommoChart();
assert.equal((elements.get("kommo-summary").innerHTML.match(/class="platform-summary-card"/g) || []).length, 2);
assert.equal((elements.get("crm-origin-bars").innerHTML.match(/class="kommo-row category-/g) || []).length, 7);
assert.match(elements.get("crm-origin-bars").innerHTML, /Base \/ Retorno/);
assert.match(elements.get("crm-origin-bars").innerHTML, /Indicação/);
assert.match(elements.get("crm-origin-bars").innerHTML, /Eventos/);
const audit = elements.get("kommo-audit-table").innerHTML;
assert.equal((audit.match(/<tr class="(?:is-selected)?">/g) || []).length, 12);
assert.match(audit, /<th scope="row">Abril 2026<\/th><td>0<\/td>/);
dashboard.setKommoMonths(["2026-01", "2026-03"]);
assert.match(elements.get("kommo-month-summary").textContent, /2 meses selecionados/);
assert.equal((elements.get("kommo-audit-table").innerHTML.match(/<tr class="is-selected">/g) || []).length, 2);
dashboard.setKommoMonths(["2026-11"]);
assert.equal(data.months["2026-11"].Meta, 30);
assert.match(elements.get("kommo-summary").innerHTML, /Meta Ads · Conversas atribuídas<\/span><strong>41<\/strong>/);
assert.match(elements.get("kommo-summary").innerHTML, /Google Ads · Conversões atribuídas<\/span><strong>100,00<\/strong>/);
assert.match(elements.get("kommo-audit-table").innerHTML, /<th scope="row">Novembro 2026<\/th><td>41<\/td><td>100,00<\/td>/);
assert.match(elements.get("kommo-leads-audit-table").innerHTML, /<th scope="row">Novembro 2026<\/th>[\s\S]*?<td>30<\/td>/);
assert.match(elements.get("crm-origin-bars").innerHTML, /Meta<small>Rastro pago Meta no CRM; não é o total de conversas<\/small>/);
dashboard.setKommoMonths(Object.keys(data.months));
assert.match(elements.get("kommo-month-summary").textContent, /Ano inteiro/);
assert.equal(elements.get("kommo-all-months").checked, true);
assert.doesNotMatch(elements.get("kommo-summary").innerHTML, /997/);
assert.match(elements.get("kommo-leads-audit-table").innerHTML, /<th scope="row">Meses selecionados<\/th>[\s\S]*?<td>997<\/td>/);
assert.match(elements.get("crm-total").innerHTML, /997/);
assert.match(elements.get("kommo-leads-audit-table").innerHTML, /Base \/ Retorno/);
assert.match(elements.get("kommo-leads-audit-table").innerHTML, /Indicação/);
assert.match(elements.get("kommo-leads-audit-table").innerHTML, /Eventos/);
elements.get("kommo-category-filter").value = "Meta";
dashboard.renderKommoChart();
assert.equal((elements.get("kommo-summary").innerHTML.match(/class="platform-summary-card"/g) || []).length, 1);
assert.equal((elements.get("crm-origin-bars").innerHTML.match(/class="kommo-row category-/g) || []).length, 7);
dashboard.setKommoMonths([]);
assert.match(elements.get("kommo-summary").innerHTML, /Selecione um ou mais meses/);
assert.match(elements.get("crm-origin-bars").innerHTML, /Selecione um ou mais meses/);
assert.match(elements.get("kommo-source").textContent, /não são contatos únicos/);

console.log("Platform attribution chart: separate Meta conversations and Google conversions validated.");
