/** Rang correspondant à un nombre de messages (le plus haut atteint), ou null. */
export function rankForCount(count, ranks) {
  return [...ranks].sort((a, b) => b.minMessages - a.minMessages).find((r) => count >= r.minMessages) ?? null;
}

/** Compare deux identifiants Discord (snowflakes) sans perte de précision. */
export function snowflakeMax(a, b) {
  if (!a) return b;
  if (!b) return a;
  return BigInt(a) >= BigInt(b) ? a : b;
}

/** Messages comptés : ceux des humains, hors bots, webhooks et messages système. */
export function isCountable(message) {
  return !message.author?.bot && !message.webhook_id && (message.type === 0 || message.type === 19);
}

/** État vide du compteur. */
export const emptyState = () => ({ version: 1, cursors: {}, counts: {}, ranks: {} });

/**
 * Ajoute une page de messages au compteur et avance le curseur du salon.
 * Retourne le nouveau curseur (id du message le plus récent vu).
 */
export function countMessages(state, channelId, messages) {
  let cursor = state.cursors[channelId];
  for (const m of messages) {
    cursor = snowflakeMax(cursor, m.id);
    if (isCountable(m)) state.counts[m.author.id] = (state.counts[m.author.id] || 0) + 1;
  }
  if (cursor) state.cursors[channelId] = cursor;
  return cursor;
}

/** Liste les changements de rang à appliquer (membres dont le rang a changé). */
export function rankUpdates(state, ranks) {
  const updates = [];
  for (const [userId, count] of Object.entries(state.counts)) {
    const target = rankForCount(count, ranks);
    const previous = state.ranks[userId] ?? null;
    if (target && target.key !== previous) updates.push({ userId, count, from: previous, to: target.key });
  }
  return updates;
}
