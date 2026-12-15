# Chegadas de leads do Kommo em 2026

O quadro usa `kommo-leads-2026.js`, gerado por `scripts/export-kommo-lead-arrivals-2026.mjs`. O arquivo publico contem somente contagens mensais agregadas, sem nomes, telefones, mensagens ou IDs de leads.

## Criterio

- Um registro por ID de lead atualmente disponivel na API Kommo v4, com `created_at` em 2026, agrupado no fuso `America/Sao_Paulo`.
- Origem declarada no lead; se ausente, campo `Como nos conheceu` do contato principal como fallback.
- Rastro tecnico de anuncio ou UTM paga Meta classifica como `Meta`; GCLID ou UTM paga Google classifica como `Google`. Evidencia tecnica conflitante fica em `Nao sabemos`.
- `Instagram`, `Google`, `Indicacao`, `Eventos` e `Base / Retorno` sem rastro pago dependem de origem declarada ou etiqueta explicita. Interesse no produto Eventos nao e origem Evento.
- WhatsApp sozinho nao revela a origem. Falta de origem fica em `Nao sabemos`, nao em organico.
- Campos do Kommo podem ser editados apos a criacao do lead; o quadro e um retrato da classificacao disponivel na data da extracao. Dezembro de 2026 e parcial.
- O filtro `Ano inteiro` soma os 12 meses; qualquer conjunto de meses pode ser marcado, inclusive meses nao consecutivos. Cada lead pertence a um unico mes de criacao, portanto a soma nao duplica IDs.
- A tabela de auditoria no painel expoe as 12 linhas mensais e as sete categorias, com os meses selecionados destacados e totais anuais no rodape. A soma das linhas e colunas deve coincidir com o total de leads. Ela nao e uma conciliacao por ID com o painel comercial antigo, que foi importado de planilhas e usa outra fonte e outras categorias (incluindo `Ligacao`).
- A linha Meta mostra como comparacao separada as conversas iniciadas atribuidas pelo Ads Manager nos meses selecionados em que ha dado documentado. Exemplo: novembro tem 30 leads unicos com origem Meta no Kommo e 41 conversas atribuidas no Ads Manager. Conversas nao sao contatos unicos e nao entram na soma das barras. A planilha `NaCapital Leads Base Semanal` foi modificada em julho de 2026 e nao contem novembro nem IDs para conciliacao.

## Atualizar

Configure `KOMMO_SUBDOMAIN` e `KOMMO_LONG_LIVED_TOKEN` no ambiente local, sem incluir as credenciais no repositorio, e execute:

```sh
node scripts/export-kommo-lead-arrivals-2026.mjs
node --test test/kommo-leads-2026.test.mjs
```

Revise a conciliacao dos totais, publique somente o arquivo agregado gerado e confirme a implantacao do GitHub Pages.
