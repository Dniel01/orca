import type { Bot } from '../../shared/bot-types'
import { botOfHomeWorkspace } from '../../shared/bots/bot-homes'
import { isOrcaSessionId } from '../../shared/agent-session/identity/orca-session-address'
import { isRepoOnCatalogHost } from '../../shared/execution-host/execution-host'
import { splitWorktreeIdForFilesystem } from '../../shared/worktree/id'
import { folderWorkspaceKey } from '../../shared/workspace/identity/workspace-scope'
import { journalSqlReads } from '../native-chat/agent-session-journal/journal-sql-reads'
import type { OrcaRuntimeService } from '../runtime/orca-runtime'
import { conversationRecordReader } from '../runtime/orchestration/addressing/session-lineage/structured-session-lineage'
import { isBotBackgroundRun } from './bot-background-run-records'
import { mergeBotEffectiveSkillRepoIds } from './bot-project-runtime-env'
import { requireStructuredHost } from './bot-structured-host'

type ProjectFolder = { repoId: string; folder: string }

function isInside(path: string, folder: string): boolean {
  return path.startsWith(folder) && /^(?:$|[\\/])/.test(path.slice(folder.length))
}

/** Each project's folder and those of its worktrees; none that holds the bot's own home, which every
 *  one of its chats names. */
function projectFolders(
  repos: readonly { id: string; path: string }[],
  worktreeIds: readonly string[],
  home: string | undefined
): ProjectFolder[] {
  const known = new Set(repos.map((repo) => repo.id))
  const folders = [
    ...repos.map((repo) => ({ repoId: repo.id, folder: repo.path })),
    ...worktreeIds.flatMap((id) => {
      const parsed = splitWorktreeIdForFilesystem(id)
      return parsed && known.has(parsed.repoId)
        ? [{ repoId: parsed.repoId, folder: parsed.worktreePath }]
        : []
    })
  ]
  return folders.filter(({ folder }) => folder.length > 1 && !(home && isInside(home, folder)))
}

/** The projects a bot works on: its bound project, those holding a workspace it started, and those whose
 *  files its chats opened or changed. */
export async function readBotWorkedRepoIds(
  runtime: OrcaRuntimeService,
  bot: Bot
): Promise<string[]> {
  const store = runtime.requireStore()
  const repos = store.getRepos().filter(isRepoOnCatalogHost)
  const worktrees = Object.entries(store.getAllWorktreeMeta?.() ?? {})
  const worked = new Set(mergeBotEffectiveSkillRepoIds({ projectId: bot.projectId }, store))
  for (const [id, meta] of worktrees) {
    const parsed = splitWorktreeIdForFilesystem(id)
    if (parsed && meta.botOwner?.botId === bot.id && !meta.botOwner.released) {
      worked.add(parsed.repoId)
    }
  }

  const home = store
    .getFolderWorkspaces?.()
    ?.find((folder) => folder.id === bot.folderWorkspaceId)?.folderPath
  let unseen = projectFolders(
    repos,
    worktrees.map(([id]) => id),
    home
  ).filter(({ repoId }) => !worked.has(repoId))

  const host = await requireStructuredHost(runtime)
  const records = conversationRecordReader(host.deps.store)
  const workspace = folderWorkspaceKey(bot.folderWorkspaceId)
  const journal = host.deps.journalDatabase
  // One chat at a time, so a bot with many chats never fills the readers that serve chat history.
  for (const record of records.listRecordsInWorkspace?.(workspace) ?? records.listRecords()) {
    if (unseen.length === 0) {
      break
    }
    const { sessionId } = record
    if (
      !isOrcaSessionId(sessionId) ||
      !botOfHomeWorkspace([bot], record.location.workspaceId) ||
      isBotBackgroundRun(runtime.lookAround, record) ||
      (await journal.sessionEpoch(sessionId)) === null
    ) {
      continue
    }
    const touched = await journalSqlReads(journal.readers, sessionId).touchedFolders(
      unseen.map(({ folder }) => folder)
    )
    for (const index of touched) {
      worked.add(unseen[index].repoId)
    }
    unseen = unseen.filter(({ repoId }) => !worked.has(repoId))
  }
  return [...worked]
}
