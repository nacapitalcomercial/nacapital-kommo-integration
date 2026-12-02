# Automacao do painel de midia

## Estado

O codigo consulta Meta Marketing API, Instagram Insights, Google Ads API e Kommo Talks API. O GitHub Actions esta programado para 09:17 e 21:17 UTC (06:17 e 18:17 em Brasilia). Agendamentos podem atrasar. O site GitHub Pages recebe somente metricas agregadas no HTML; nunca recebe tokens, mensagens, nomes ou telefones.

Publicar o codigo nao ativa as APIs: as credenciais abaixo precisam estar validas em **Settings > Secrets and variables > Actions** do repositorio. Em 02/12/2026 o token Meta existente falhou com `Invalid OAuth access token`. Google Ads e Kommo ainda nao foram validados nessa rotina. Nunca colar credenciais em issues, chats, commits ou no HTML publico.

## Secrets e variables

| Nome | Origem | Uso |
| --- | --- | --- |
| `META_ACCESS_TOKEN` | Meta for Developers, token com acesso de leitura a conta de anuncios e Insights do Instagram | Campanhas e perfil |
| `GOOGLE_ADS_CLIENT_ID` | Projeto Google Cloud com Google Ads API ativa | OAuth |
| `GOOGLE_ADS_CLIENT_SECRET` | Mesmo projeto | OAuth |
| `GOOGLE_ADS_REFRESH_TOKEN` | Consentimento OAuth da conta com acesso ao Google Ads | OAuth |
| `GOOGLE_ADS_DEVELOPER_TOKEN` | API Center do Google Ads | Relatorios |
| `GOOGLE_ADS_LOGIN_CUSTOMER_ID` | ID da conta administradora, se houver | Opcional |
| `KOMMO_LONG_LIVED_TOKEN` | Integracao Kommo com leitura de conversas e escopo `External chat history` | Conversas WhatsApp |

IDs de conta e subdominio ja estao definidos no workflow. Configure `KOMMO_WHATSAPP_ORIGINS` (por exemplo, `whatsapp`) e/ou `KOMMO_WHATSAPP_SOURCE_IDS` como variables se a origem retornada pela API for diferente. Antes da primeira publicacao do numero, confira uma amostra de conversas da API com a interface do Kommo. Nao usar o total de leads como substituto de conversas.

## Regras de medicao

- Meta Ads: linhas por campanha e mes; gasto e resultados da Marketing API. Clique no link e conversa atribuida sao metricas distintas. Acoes equivalentes nao sao somadas duas vezes.
- Instagram Insights: metricas do perfil no intervalo completo, inclusive alcance `total_over_range`. O perfil nao isola alcance organico. Metrica indisponivel preserva a ultima leitura, sem inventar zero.
- Google Ads: campanha, cliques, impressoes, conversoes e `cost_micros` por intervalo mensal; total e a soma das campanhas retornadas. Conversoes do Google nao sao conversas WhatsApp.
- Kommo: uma conversa do WhatsApp conta quando foi criada no mes e possui ao menos uma mensagem de autor externo nesse mes. Uma conversa conta uma vez, independentemente da quantidade de mensagens. Conversas reabertas de meses anteriores nao entram nessa definicao.
- Datas: calendario `America/Sao_Paulo`. A rotina revisita o mes corrente e o anterior para absorver ajustes posteriores.
- Falhas: uma fonte que falha nao substitui dados anteriores por zero. O painel indica o horario da ultima sincronizacao bem-sucedida por fonte e mes. Se nenhuma fonte atualizar, o job falha e nada e publicado.
- Conciliacao: uma alteracao superior a 20% no gasto de um mes fechado e documentado bloqueia somente essa fonte/mes ate revisao humana do export e do escopo da API.

## Ativacao e validacao

1. Gerar ou renovar as credenciais com acesso minimo de leitura nas tres contas oficiais. Essa etapa exige autorizacao administrativa e nao e feita pelo codigo.
2. Salvar os secrets no GitHub Actions e conferir os IDs das contas antes de executar `workflow_dispatch` em `Sincronizar painel de midia`.
3. Comparar um mes fechado nas tres interfaces com os valores publicados: campanha por campanha na Meta; campanhas e total no Google; contagem manual de uma amostra de conversas WhatsApp no Kommo.
4. Conferir se o job publicou um commit e se o deploy do GitHub Pages terminou. O dashboard deve mostrar horario de atualizacao de cada fonte. Repetir com o mes corrente.
5. Manter alerta operacional para falhas do GitHub Actions e renovacao de credenciais. A rotina nao se autocorrige quando um token expira.

Referencias: [Meta Insights](https://developers.facebook.com/docs/graph-api/reference/shadow-ig-user/insights), [Meta Ads Insights](https://developers.facebook.com/docs/marketing-api/reference/ad-campaign-group/insights/), [Google Ads OAuth](https://developers.google.com/google-ads/api/rest/auth), [Google Ads reporting](https://developers.google.com/google-ads/api/docs/reporting/segmentation), [Kommo conversas](https://developers.kommo.com/reference/get-talks) e [mensagens](https://developers.kommo.com/reference/get-conversation-messages).
