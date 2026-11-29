import type { BotSidebarEntry } from './bot-sidebar-entries'

/** Members of a group as listed inside it: same order as the full list, only bot rows. */
export function filterBotSidebarEntriesForGroupDrill<
  B extends { id: string },
  G,
  W,
  E extends BotSidebarEntry<B, G, W>
>(entries: readonly E[], memberBotIds: readonly string[]): E[] {
  const members = new Set(memberBotIds)
  return entries.filter(
    (entry): entry is Extract<E, { kind: 'bot' }> =>
      entry.kind === 'bot' && members.has(entry.bot.id)
  )
}

/** Roundtable shows when the saved room lists two or more members, even if a bot has not loaded. */
export function botGroupShowsRoundtable(memberCount: number): boolean {
  return memberCount >= 2
}

/** Which empty line the drilled list shows when no member rows are painted. */
export function botGroupDrillEmptyKind(
  memberBotIds: readonly string[],
  visibleCount: number,
  hidePaused: boolean,
  arranged: readonly BotSidebarEntry<{ id: string; paused: boolean }, unknown, unknown>[]
): 'empty' | 'pausedHidden' | null {
  if (visibleCount > 0) {
    return null
  }
  if (memberBotIds.length === 0) {
    return 'empty'
  }
  if (!hidePaused) {
    return 'empty'
  }
  const everyMemberPausedOrMissing = memberBotIds.every((id) => {
    const row = arranged.find((entry) => entry.kind === 'bot' && entry.bot.id === id)
    return row === undefined || row.bot.paused
  })
  return everyMemberPausedOrMissing ? 'pausedHidden' : 'empty'
}
