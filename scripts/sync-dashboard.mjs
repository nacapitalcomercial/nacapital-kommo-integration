import fs from "node:fs/promises";
import {
  monthsToSync, readDashboard, writeDashboard, applyMetaPaid,
  applyMetaProfile, applyGoogle, applyKommo, guardClosedMonthSpend,
} from "./dashboard-sync-lib.mjs";

const reportPath = process.env.DASHBOARD_REPORT_PATH || new URL("../docs/meta-ads-ultimo-mes/index.html", import.meta.url);
const periods = monthsToSync(process.env.DASHBOARD_NOW ? new Date(process.env.DASHBOARD_NOW) : new Date());
const checkedAt = new Date().toISOString();
const data = readDashboard(await fs.readFile(reportPath, "utf8")).data;
const status = {};
const failures = [];

async function jsonRequest(url, options = {}) {
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(30000) });
  if (response.status === 204) return null;
  if (!response.ok) throw new Error(`${new URL(url).host}: HTTP ${response.status}`);
  return response.json();
}

function dateAfter(date) {
  const next = new Date(`${date}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return next.toISOString().slice(0, 10);
}

async function metaGet(path, params) {
  const version = process.env.META_GRAPH_VERSION || "v27.0";
  const url = new URL(`https://graph.facebook.com/${version}/${path}`);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, String(value));
  return jsonRequest(url, { headers: { Authorization: `Bearer ${process.env.META_ACCESS_TOKEN}` } });
}

async function metaPages(path, params) {
  const rows = [];
  let after;
  for (let page = 0; page < 100; page++) {
    const body = await metaGet(path, { ...params, ...(after ? { after } : {}) });
    rows.push(...(body.data || []));
    const next = body.paging?.cursors?.after;
    if (!body.paging?.next || !next) return rows;
    if (next === after) throw new Error("Meta pagination did not advance");
    after = next;
  }
  throw new Error("Meta pagination limit reached");
}

async function metaPaid(period) {
  return metaPages(`act_${process.env.META_AD_ACCOUNT_ID}/insights`, {
    level: "campaign", fields: "campaign_id,campaign_name,objective,spend,impressions,reach,actions",
    time_range: JSON.stringify({ since: period.since, until: period.until }), limit: 500,
  });
}

async function metaProfile(period) {
  const metrics = {
    Visualizacoes: "views", Alcance: "reach",
    "Interacoes com o conteudo": "total_interactions",
    "Cliques no link": "website_clicks", "Visitas ao perfil": "profile_views",
  };
  const found = {};
  for (const [label, metric] of Object.entries(metrics)) {
    try {
      const body = await metaGet(`${process.env.META_IG_USER_ID}/insights`, {
        metric, period: "total_over_range", since: period.since, until: dateAfter(period.until),
      });
      const row = body.data?.[0];
      const value = row?.total_value?.value ?? row?.values?.[0]?.value;
      if (typeof value !== "number" || !Number.isFinite(value)) throw new Error("No numeric value");
      found[label] = Math.round(value);
    } catch {
      console.warn(`Meta profile metric unavailable: ${metric}`);
    }
  }
  if (!Object.keys(found).length) throw new Error("No Meta profile metrics available");
  return found;
}

async function googleAccessToken() {
  const body = new URLSearchParams({
    client_id: process.env.GOOGLE_ADS_CLIENT_ID,
    client_secret: process.env.GOOGLE_ADS_CLIENT_SECRET,
    refresh_token: process.env.GOOGLE_ADS_REFRESH_TOKEN,
    grant_type: "refresh_token",
  });
  const result = await jsonRequest("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body,
  });
  if (!result.access_token) throw new Error("Google OAuth returned no access token");
  return result.access_token;
}

async function googleCampaigns(period, accessToken) {
  const customerId = process.env.GOOGLE_ADS_CUSTOMER_ID.replace(/\D/g, "");
  const query = `SELECT campaign.id, campaign.name, metrics.clicks, metrics.impressions, metrics.conversions, metrics.cost_micros FROM campaign WHERE segments.date BETWEEN '${period.since}' AND '${period.until}'`;
  const version = process.env.GOOGLE_ADS_API_VERSION || "v26";
  const url = `https://googleads.googleapis.com/${version}/customers/${customerId}/googleAds:searchStream`;
  const chunks = await jsonRequest(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "developer-token": process.env.GOOGLE_ADS_DEVELOPER_TOKEN,
      ...(process.env.GOOGLE_ADS_LOGIN_CUSTOMER_ID ? { "login-customer-id": process.env.GOOGLE_ADS_LOGIN_CUSTOMER_ID.replace(/\D/g, "") } : {}),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ query }),
  });
  if (!Array.isArray(chunks)) throw new Error("Unexpected Google Ads response");
  return chunks.flatMap((chunk) => chunk.results || []);
}

async function kommoGet(path, params = {}) {
  const subdomain = process.env.KOMMO_SUBDOMAIN;
  if (!/^[a-z0-9-]+$/i.test(subdomain)) throw new Error("Invalid Kommo subdomain");
  const url = new URL(`https://${subdomain}.kommo.com/api/v4/${path}`);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, String(value));
  return jsonRequest(url, {
    headers: { Authorization: `Bearer ${process.env.KOMMO_LONG_LIVED_TOKEN}`, Accept: "application/hal+json" },
  });
}

async function kommoTalks() {
  const talks = [];
  for (let page = 1; page <= 100; page++) {
    const body = await kommoGet("talks", { page, limit: 250 });
    const batch = body?._embedded?.talks || [];
    talks.push(...batch);
    if (!body?._links?.next?.href || !batch.length) return talks;
  }
  throw new Error("Kommo talks pagination limit reached");
}

function inMonth(talk, period) {
  const created = Number(talk.created_at) * 1000;
  const start = Date.parse(`${period.since}T00:00:00-03:00`);
  const end = Date.parse(`${period.nextMonth}T00:00:00-03:00`);
  return Number.isFinite(created) && created >= start && created < end;
}

function isWhatsApp(talk) {
  const origins = (process.env.KOMMO_WHATSAPP_ORIGINS || "whatsapp")
    .split(",").map((value) => value.trim().toLowerCase()).filter(Boolean);
  const ids = (process.env.KOMMO_WHATSAPP_SOURCE_IDS || "").split(",").map((value) => value.trim()).filter(Boolean);
  return origins.some((value) => String(talk.origin || "").toLowerCase().includes(value)) ||
    ids.includes(String(talk.source_id || ""));
}

async function hasIncomingMessage(talkId, period) {
  for (let page = 1; page <= 20; page++) {
    const body = await kommoGet(`talks/${talkId}/messages`, {
      page, limit: 250,
      "filter[created_at][from]": Math.floor(Date.parse(`${period.since}T00:00:00-03:00`) / 1000),
      "filter[created_at][to]": Math.floor(Date.parse(`${period.nextMonth}T00:00:00-03:00`) / 1000) - 1,
    });
    const messages = body?._embedded?.messages || [];
    if (messages.some((message) => message.type === "incoming" && message.author?.type === "external")) return true;
    if (!body?._links?.next?.href || !messages.length) return false;
  }
  throw new Error("Kommo messages pagination limit reached");
}

async function syncSource(name, period, fn) {
  try {
    await fn();
    status[`${name}:${period.period}`] = "ok";
    console.log(`${name}: ${period.period} synchronized`);
  } catch (error) {
    failures.push(`${name} ${period.period}: ${error.message}`);
    console.warn(`${name}: ${period.period} unavailable (${error.message})`);
  }
}

const hasMeta = Boolean(process.env.META_ACCESS_TOKEN && process.env.META_IG_USER_ID && process.env.META_AD_ACCOUNT_ID);
const hasGoogle = Boolean(process.env.GOOGLE_ADS_CLIENT_ID && process.env.GOOGLE_ADS_CLIENT_SECRET && process.env.GOOGLE_ADS_REFRESH_TOKEN && process.env.GOOGLE_ADS_DEVELOPER_TOKEN && process.env.GOOGLE_ADS_CUSTOMER_ID);
const hasKommo = Boolean(process.env.KOMMO_SUBDOMAIN && process.env.KOMMO_LONG_LIVED_TOKEN);
if (!hasMeta) failures.push("Meta: credentials not configured");
if (!hasGoogle) failures.push("Google Ads: credentials not configured");
if (!hasKommo) failures.push("Kommo: credentials not configured");

let googleToken;
if (hasGoogle) {
  try { googleToken = await googleAccessToken(); }
  catch (error) { failures.push(`Google OAuth: ${error.message}`); }
}
let talks;
if (hasKommo) {
  try { talks = await kommoTalks(); }
  catch (error) { failures.push(`Kommo talks: ${error.message}`); }
}

for (const period of periods) {
  if (hasMeta) {
    await syncSource("Meta Ads", period, async () => {
      const rows = await metaPaid(period);
      if (!rows.length && data.paidRows.some((row) => row.period === period.period && row.spend_brl > 0)) {
        throw new Error("Empty API response would erase existing campaigns");
      }
      if (period === periods[1]) {
        const previous = data.billingRows.find((row) => row.period === period.period)?.spend_brl || 0;
        const next = rows.reduce((total, row) => total + Number(row.spend || 0), 0);
        guardClosedMonthSpend(previous, next, "Meta spend");
      }
      applyMetaPaid(data, period.period, rows, checkedAt);
    });
    await syncSource("Meta Insights", period, async () => applyMetaProfile(data, period.period, await metaProfile(period), checkedAt));
  }
  if (googleToken) {
    await syncSource("Google Ads", period, async () => {
      const rows = await googleCampaigns(period, googleToken);
      if (!rows.length && data.googleAdsHistory?.some((row) => row.period === period.period && row.clicks > 0)) {
        throw new Error("Empty API response would erase existing Google metrics");
      }
      if (period === periods[1]) {
        const previous = data.googleAdsHistory?.find((row) => row.period === period.period)?.spend_brl || 0;
        const next = rows.reduce((total, row) => total + Number(row.metrics?.costMicros || 0) / 1e6, 0);
        guardClosedMonthSpend(previous, next, "Google spend");
      }
      applyGoogle(data, period.period, rows, checkedAt);
    });
  }
  if (talks) {
    await syncSource("Kommo", period, async () => {
      const monthly = talks.filter((talk) => inMonth(talk, period));
      const whatsapp = monthly.filter(isWhatsApp);
      if (monthly.length && !whatsapp.length) throw new Error("No WhatsApp origin matched; configure source IDs");
      let count = 0;
      for (const talk of whatsapp) if (await hasIncomingMessage(talk.talk_id, period)) count++;
      applyKommo(data, period.period, count, checkedAt);
    });
  }
}

if (hasMeta) {
  const current = periods[0];
  await syncSource("Meta Insights YTD", current, async () => {
    const year = current.since.slice(0, 4);
    const metrics = await metaProfile({ ...current, since: `${year}-01-01` });
    applyMetaProfile(data, `Ano ${year}`, metrics, checkedAt, "ytd");
  });
}

const successful = Object.values(status).filter((value) => value === "ok").length;
if (!successful) throw new Error(`No source synchronized. ${failures.join("; ")}`);
data.syncStatus = { ...(data.syncStatus || {}), ...Object.fromEntries(Object.keys(status).map((key) => [key, checkedAt])) };
if (["Meta Ads", "Meta Insights", "Google Ads", "Kommo"].every((source) => status[`${source}:${periods[0].period}`] === "ok")) {
  data.defaultPeriod = periods[0].period;
}
data.updatedAt = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo" }).format(new Date());
const html = await fs.readFile(reportPath, "utf8");
await fs.writeFile(reportPath, writeDashboard(html, data), "utf8");
if (failures.length) console.warn(`${failures.length} source check(s) did not update; previous values retained.`);
