export const MONTH_NAMES = [
  "Janeiro", "Fevereiro", "Marco", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
];

export function monthsToSync(now = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(now).filter((part) => part.type !== "literal").map((part) => [part.type, Number(part.value)]));
  const month = new Date(Date.UTC(parts.year, parts.month - 1, 1));
  const previous = new Date(Date.UTC(parts.year, parts.month - 2, 1));
  return [month, previous].map((date, index) => {
    const year = date.getUTCFullYear();
    const number = date.getUTCMonth() + 1;
    const lastDay = new Date(Date.UTC(year, number, 0)).getUTCDate();
    const since = `${year}-${String(number).padStart(2, "0")}-01`;
    const until = `${year}-${String(number).padStart(2, "0")}-${String(index ? lastDay : parts.day).padStart(2, "0")}`;
    const next = new Date(Date.UTC(year, number, 1));
    return {
      period: `${MONTH_NAMES[number - 1]} ${year}`,
      since,
      until,
      nextMonth: `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, "0")}-01`,
    };
  });
}

export function readDashboard(html) {
  const marker = "const REPORT_DATA = ";
  const start = html.indexOf(marker);
  const nextStatement = html.indexOf("const currency", start);
  const end = html.lastIndexOf(";", nextStatement);
  if (start < 0 || nextStatement < 0 || end < start || !/^\s*$/.test(html.slice(end + 1, nextStatement))) {
    throw new Error("REPORT_DATA marker not found");
  }
  return { data: JSON.parse(html.slice(start + marker.length, end)), start, end, marker };
}

export function writeDashboard(html, data) {
  const { start, end, marker } = readDashboard(html);
  return html.slice(0, start) + marker + JSON.stringify(data) + html.slice(end);
}

export function upsertPeriod(rows, period, replacements) {
  return [...rows.filter((row) => row.period !== period), ...replacements];
}

export function conversationActions(actions = []) {
  const types = [
    "onsite_conversion.messaging_conversation_started_7d",
    "messaging_conversation_started_7d",
    "onsite_conversion.messaging_conversation_started",
    "messaging_conversation_started",
  ];
  for (const type of types) {
    const value = actions.find((action) => action.action_type === type)?.value;
    if (value != null) return Number(value);
  }
  return 0;
}

export function linkClickActions(actions = []) {
  return Number(actions.find((action) => action.action_type === "link_click")?.value || 0);
}

export function guardClosedMonthSpend(previous, next, label) {
  if (previous <= 0) return;
  if (!Number.isFinite(next) || Math.abs(next - previous) / previous > 0.2) {
    throw new Error(`${label} differs by more than 20% from documented closed month`);
  }
}

export function applyMetaPaid(data, period, rows, checkedAt) {
  const source = `Meta Marketing API, ${period}, consultada em ${checkedAt}`;
  const mapped = rows.map((row) => {
    const conversations = conversationActions(row.actions);
    const clicks = linkClickActions(row.actions);
    const resultType = conversations > 0 ? "Conversas por mensagem iniciadas" : clicks > 0 ? "Cliques no link" : "Sem resultado identificado";
    const results = conversations > 0 ? conversations : clicks;
    const spend = Number(row.spend || 0);
    return {
      channel: "Pago", period, campaign_id: String(row.campaign_id || ""),
      campaign: row.campaign_name || "Campanha sem nome", status: "API",
      objective: conversations > 0 ? "Conversas" : clicks > 0 ? "Cliques" : "Outros",
      result_type: resultType, results, attributed_conversations: conversations,
      link_clicks: clicks, cost_per_result_brl: results ? spend / results : 0,
      budget_brl: 0, budget_type: "Nao informado", spend_brl: spend,
      impressions: Number(row.impressions || 0), reach: Number(row.reach || 0),
      end_date: "Recorte mensal", attribution: "Meta Marketing API", source,
    };
  });
  data.paidRows = upsertPeriod(data.paidRows, period, mapped);
  data.billingRows = upsertPeriod(data.billingRows, period, [{
    period, spend_brl: mapped.reduce((total, row) => total + row.spend_brl, 0),
    source, note: "Soma por campanha; nao somar ao Ad Center.",
  }]);
}

export function applyMetaProfile(data, period, metrics, checkedAt, scope = null) {
  const source = `Meta Instagram Insights, ${period}, consultado em ${checkedAt}; alcance do perfil nao isola organico`;
  data.organicRows = data.organicRows.filter((row) => row.period !== period || (row.scope || null) !== scope || !(row.metric in metrics));
  for (const [metric, value] of Object.entries(metrics)) {
    data.organicRows.push({ channel: "Organico", period, campaign: "Perfil Instagram", metric, value, source,
      ...(scope ? { scope } : {}), });
  }
}

export function applyGoogle(data, period, campaigns, checkedAt) {
  const totals = campaigns.reduce((sum, row) => ({
    clicks: sum.clicks + Number(row.metrics?.clicks || 0),
    impressions: sum.impressions + Number(row.metrics?.impressions || 0),
    conversions: sum.conversions + Number(row.metrics?.conversions || 0),
    spend_brl: sum.spend_brl + Number(row.metrics?.costMicros || 0) / 1e6,
  }), { clicks: 0, impressions: 0, conversions: 0, spend_brl: 0 });
  totals.spend_brl = Math.round(totals.spend_brl * 100) / 100;
  data.googleAdsHistory = upsertPeriod(data.googleAdsHistory || [], period, [{
    period, ...totals, source: `Google Ads API, ${period}, consultada em ${checkedAt}`,
    campaigns: campaigns.map((row) => ({ id: row.campaign?.id, name: row.campaign?.name,
      clicks: Number(row.metrics?.clicks || 0), impressions: Number(row.metrics?.impressions || 0),
      conversions: Number(row.metrics?.conversions || 0),
      spend_brl: Number(row.metrics?.costMicros || 0) / 1e6,
    })),
  }]);
}

export function applyKommo(data, period, count, checkedAt) {
  data.whatsappHistory = upsertPeriod(data.whatsappHistory || [], period, [{
    period, received_conversations: count,
    source: `Kommo API: conversas WhatsApp criadas no mes com mensagem externa; consultada em ${checkedAt}`,
  }]);
}
