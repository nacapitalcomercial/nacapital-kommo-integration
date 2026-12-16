const CONVERSATION_STARTED = "onsite_conversion.messaging_conversation_started_7d";

export function attributedConversations(actions = []) {
  return actions.reduce((total, action) => {
    if (action.action_type !== CONVERSATION_STARTED) return total;
    const value = Number(action.value);
    if (!Number.isFinite(value) || value < 0) throw new Error("Contagem de conversas Meta inválida.");
    return total + value;
  }, 0);
}
