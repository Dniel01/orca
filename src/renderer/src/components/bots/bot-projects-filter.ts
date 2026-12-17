// The Projects list follows the selected bot: it lists only the projects that bot works on.
import { useEffect, useMemo } from 'react'
import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'
import { botRefKey } from '@/lib/bot-hosts'
import { useAppStore } from '@/store'
import type { Bot } from '../../../../shared/bot-types'
import { BOT_WORK_KINDS } from '../../../../shared/bots/bot-change-scope'
import { getRepoIdFromWorktreeId } from '../../../../shared/worktree/id'
import { useBotForWorkspace } from './bot-workspace'
import { createBotHostRead, useBotHostRead } from './use-bot-host-read'

/** The host reads the bot's whole saved chats for this, so a working bot asks at most this often. */
const PROJECTS_MIN_READ_GAP_MS = 10_000

/** Keeps a bot's filter in force when it leaves no project: an empty filter means every project. */
const NO_PROJECT = 'bot-projects:none'

const projectsRead = createBotHostRead<readonly string[]>(
  'bots.projects',
  (result: { repoIds: string[] }) => result.repoIds,
  'Failed to read bot projects:',
  BOT_WORK_KINDS,
  PROJECTS_MIN_READ_GAP_MS,
  true
)

const botProjectsStore = createStore<{
  bot: Bot | null
  /** The bot whose filter the person lifted; choosing another bot filters again. */
  liftedFor: string | null
}>(() => ({ bot: null, liftedFor: null }))

const setLifted = (lifted: boolean): void =>
  botProjectsStore.setState(({ bot }) => ({ liftedFor: lifted && bot ? botRefKey(bot) : null }))

/** Follows the bot in front. Opening a branch of one of its projects keeps it; anything else lets go. */
export function useFollowSelectedBot(): void {
  const workspaceKey = useAppStore((s) => s.activeWorkspaceKey)
  const worktreeId = useAppStore((s) => s.activeWorktreeId)
  const selected = useBotForWorkspace(workspaceKey ?? worktreeId)
  useEffect(() => {
    const { bot, liftedFor } = botProjectsStore.getState()
    if (selected) {
      botProjectsStore.setState({
        bot: selected,
        liftedFor: liftedFor === botRefKey(selected) ? liftedFor : null
      })
      return
    }
    const repoIds = bot && projectsRead.snapshot(botRefKey(bot))
    if (worktreeId && !repoIds?.includes(getRepoIdFromWorktreeId(worktreeId))) {
      botProjectsStore.setState({ bot: null, liftedFor: null })
    }
  }, [selected, worktreeId])
}

export type BotProjectsFilter = {
  bot: Bot
  /** The person asked for every project while this bot is in front. */
  lifted: boolean
  setLifted: (lifted: boolean) => void
}

/** The bot the Projects list follows; null with none in front, or while its host hasn't said its projects. */
export function useBotProjectsFilter(): BotProjectsFilter | null {
  const bot = useStore(botProjectsStore, (s) => s.bot)
  const liftedFor = useStore(botProjectsStore, (s) => s.liftedFor)
  const known = useBotHostRead(projectsRead, bot) !== null
  return useMemo(
    () => (bot && known ? { bot, lifted: liftedFor === botRefKey(bot), setLifted } : null),
    [bot, known, liftedFor]
  )
}

/** `filterRepoIds` narrowed to the followed bot's projects; as given with no bot or its filter lifted. */
export function useBotProjectRepoIds(filterRepoIds: readonly string[]): readonly string[] {
  const filter = useBotProjectsFilter()
  const repoIds = useBotHostRead(projectsRead, filter && !filter.lifted ? filter.bot : null)
  return useMemo(() => {
    if (!repoIds) {
      return filterRepoIds
    }
    const own =
      filterRepoIds.length > 0 ? repoIds.filter((id) => filterRepoIds.includes(id)) : repoIds
    return [...own, NO_PROJECT]
  }, [filterRepoIds, repoIds])
}

/** Lifts the bot's filter when it would hide a project the app is about to show. */
export function showProjectOutsideBotFilter(repoId: string): void {
  const { bot } = botProjectsStore.getState()
  const repoIds = bot && projectsRead.snapshot(botRefKey(bot))
  if (repoIds && !repoIds.includes(repoId)) {
    setLifted(true)
  }
}
