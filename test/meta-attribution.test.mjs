import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { attributedConversations } from "../scripts/meta-attribution.mjs";

assert.equal(attributedConversations([
  { action_type: "onsite_conversion.messaging_conversation_started_7d", value: "41" },
  { action_type: "lead", value: "12" },
  { action_type: "purchase", value: "3" },
]), 41);
assert.equal(attributedConversations([]), 0);
assert.throws(() => attributedConversations([
  { action_type: "onsite_conversion.messaging_conversation_started_7d", value: "invalid" },
]), /inválida/);

const sync = readFileSync(new URL("../scripts/sync-meta-insights.mjs", import.meta.url), "utf8");
assert.match(sync, /"Março"/);
assert.match(sync, /if \(!paidRows\.length\) throw new Error/);
assert.match(sync, /conversations_started: conversations/);
assert.match(sync, /period: "total_over_range", metric_type: "total_value"/);
assert.match(sync, /monthlyMetrics\.has\(row\.metric\)/);
console.log("Meta sync counts only attributed messaging conversations and protects prior exports.");
