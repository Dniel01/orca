/** How many bots this computer can keep above the rest of the list. */
const PINNED_BOT_LIMIT = 200

/** Saved pin keys, newest first. A key is `hostId/botId`. Unknown or repeated entries drop. */
export function normalizePinnedBotIds(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return []
  }
  const seen = new Set<string>()
  const ids: string[] = []
  for (const id of value) {
    if (typeof id !== 'string' || !id.includes('/') || seen.has(id)) {
      continue
    }
    seen.add(id)
    ids.push(id)
    if (ids.length >= PINNED_BOT_LIMIT) {
      break
    }
  }
  return ids
}

/** Pinned bots stay above every other row, newest pin first. The rest keep their order. */
export function liftPinnedBots<E extends { kind: string; id: string }>(
  entries: readonly E[],
  pinnedIds: readonly string[]
): E[] {
  if (pinnedIds.length === 0) {
    return [...entries]
  }
  const rank = new Map(pinnedIds.map((id, index) => [id, index]))
  const pinned: E[] = []
  const rest: E[] = []
  for (const entry of entries) {
    if (entry.kind === 'bot' && rank.has(entry.id)) {
      pinned.push(entry)
    } else {
      rest.push(entry)
    }
  }
  if (pinned.length === 0) {
    return [...entries]
  }
  pinned.sort((left, right) => (rank.get(left.id) ?? 0) - (rank.get(right.id) ?? 0))
  return [...pinned, ...rest]
}
