# Chegadas de leads do Kommo em 2026

O quadro do painel de midia tem dois blocos visuais separados: o primeiro mostra as sete origens de leads unicos do Kommo em barras; o segundo mostra conversas atribuidas pelo Meta Ads e conversoes atribuidas pelo Google Ads em cartoes, sem barras comparativas nem total conjunto. O mesmo filtro de meses atualiza ambos, mas o filtro de plataforma altera apenas os cartoes de midia. A tabela expandida permite conferir cada fonte mes a mes. So o bloco CRM usa `kommo-leads-2026.js`; o agregado nao contem nomes, telefones, mensagens ou IDs de leads.

## Criterio da extracao arquivada

- Um registro por ID de lead atualmente disponivel na API Kommo v4, com `created_at` em 2026, agrupado no fuso `America/Sao_Paulo`.
- Origem declarada no lead; se ausente, campo `Como nos conheceu` do contato principal como fallback.
- Rastro tecnico de anuncio ou UTM paga Meta classifica como `Meta`; GCLID ou UTM paga Google classifica como `Google`. Evidencia tecnica conflitante fica em `Nao sabemos`.
- `Instagram`, `Google`, `Indicacao`, `Eventos` e `Base / Retorno` sem rastro pago dependem de origem declarada ou etiqueta explicita. Interesse no produto Eventos nao e origem Evento.
- WhatsApp sozinho nao revela a origem. Falta de origem fica em `Nao sabemos`, nao em organico.
- Campos do Kommo podem ser editados apos a criacao do lead; o arquivo e um retrato da classificacao disponivel na data da extracao. Dezembro de 2026 era parcial.

## Atualizar

Configure `KOMMO_SUBDOMAIN` e `KOMMO_LONG_LIVED_TOKEN` no ambiente local, sem incluir as credenciais no repositorio, e execute:

```sh
node scripts/export-kommo-lead-arrivals-2026.mjs
node --test test/kommo-leads-2026.test.mjs
```

Revise a conciliacao dos totais, publique somente o arquivo agregado gerado e confirme a implantacao do GitHub Pages.
