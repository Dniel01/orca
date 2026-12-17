import { splitListedLeads } from './bot-leads'
import type { BotSidebarSortBy, BotSidebarView } from './bot-sidebar-view'

/** How the Bots section lists what is not pinned. */
export type BotSidebarListBy = 'bots' | 'folders' | 'conversations'

/** A folder that classifies bots, and can hold group conversations. */
export type BotFolder = {
  id: string
  name: string
  /** `hostId/botId`. A bot sits in one folder. */
  botIds: string[]
  /** `hostId/groupId`. A conversation sits in one folder, or in none. */
  conversationIds: string[]
  /** Its owner dragged its bots into place, so a lead no longer goes first on its own. */
  arranged?: boolean
}

const FOLDER_LIMIT = 40
const NAME_LIMIT = 40
const MEMBER_LIMIT = 80

export function botSidebarListBy(view: Pick<BotSidebarView, 'listBy'>): BotSidebarListBy {
  return view.listBy === 'folders' || view.listBy === 'conversations' ? view.listBy : 'bots'
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function keyedIds(value: unknown): string[] {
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
    if (ids.length >= MEMBER_LIMIT) {
      break
    }
  }
  return ids
}

/** Saved folders, in order. A row without a name or an id is dropped. */
export function normalizeBotFolders(value: unknown): BotFolder[] {
  if (!Array.isArray(value)) {
    return []
  }
  const folders: BotFolder[] = []
  const seen = new Set<string>()
  for (const row of value) {
    if (!isRecord(row)) {
      continue
    }
    const idValue = row.id
    const nameValue = row.name
    const botIdValue = row.botIds
    const conversationIdValue = row.conversationIds
    const id = typeof idValue === 'string' ? idValue.trim() : ''
    const name = typeof nameValue === 'string' ? nameValue.trim().slice(0, NAME_LIMIT) : ''
    if (!id || !name || seen.has(id)) {
      continue
    }
    seen.add(id)
    folders.push({
      id,
      name,
      botIds: keyedIds(botIdValue),
      conversationIds: keyedIds(conversationIdValue),
      ...(row.arranged === true ? { arranged: true } : {})
    })
    if (folders.length >= FOLDER_LIMIT) {
      break
    }
  }
  return claimExclusiveMembers(folders)
}

/** The later folder keeps a bot or a conversation that was saved in two. */
function claimExclusiveMembers(folders: readonly BotFolder[]): BotFolder[] {
  const botOwner = new Map<string, string>()
  const conversationOwner = new Map<string, string>()
  for (const folder of folders) {
    for (const id of folder.botIds) {
      botOwner.set(id, folder.id)
    }
    for (const id of folder.conversationIds) {
      conversationOwner.set(id, folder.id)
    }
  }
  return folders.map((folder) => ({
    ...folder,
    botIds: folder.botIds.filter((id) => botOwner.get(id) === folder.id),
    conversationIds: folder.conversationIds.filter((id) => conversationOwner.get(id) === folder.id)
  }))
}

/** Inserts or replaces a folder and takes its bots and conversations out of the others. */
export function withSavedBotFolder(folders: readonly BotFolder[], folder: BotFolder): BotFolder[] {
  const botIds = new Set(folder.botIds)
  const conversationIds = new Set(folder.conversationIds)
  const next = folders.map((item) =>
    item.id === folder.id
      ? folder
      : {
          ...item,
          botIds: item.botIds.filter((id) => !botIds.has(id)),
          conversationIds: item.conversationIds.filter((id) => !conversationIds.has(id))
        }
  )
  return normalizeBotFolders(next.some((item) => item.id === folder.id) ? next : [...next, folder])
}

export function withoutBotFolder(folders: readonly BotFolder[], id: string): BotFolder[] {
  return folders.filter((folder) => folder.id !== id)
}

/** Puts bots in one folder, after those it has, or in none (`null`); null when it has no room for them. */
export function withBotsPlaced(
  folders: readonly BotFolder[],
  botIds: readonly string[],
  folderId: string | null
): BotFolder[] | null {
  const placed = new Set(botIds)
  const next = folders.map((folder) => ({
    ...folder,
    botIds:
      folder.id === folderId
        ? [...new Set([...folder.botIds, ...placed])]
        : folder.botIds.filter((id) => !placed.has(id))
  }))
  return next.some((folder) => folder.botIds.length > MEMBER_LIMIT) ? null : next
}

/** `ids` in the given order, then what `ids` leaves out (a bot whose computer is off) as it was. */
function inOrder(current: readonly string[], ids: readonly string[]): string[] {
  const known = new Set(current)
  const placed = new Set(ids)
  return [...ids.filter((id) => known.has(id)), ...current.filter((id) => !placed.has(id))]
}

/** The folders as their owner dragged them. */
export function withBotFolderOrder(
  folders: readonly BotFolder[],
  ids: readonly string[]
): BotFolder[] {
  const byId = new Map(folders.map((folder) => [folder.id, folder]))
  return inOrder([...byId.keys()], ids).flatMap((id) => byId.get(id) ?? [])
}

/** One folder's bots as their owner dragged them. */
export function withBotFolderBotOrder(
  folders: readonly BotFolder[],
  folderId: string,
  botIds: readonly string[]
): BotFolder[] {
  return folders.map((folder) =>
    folder.id === folderId
      ? { ...folder, botIds: inOrder(folder.botIds, botIds), arranged: true }
      : folder
  )
}

/** A folder's bots as Sort lists them: the owner's own order, else `ranked` (every bot, sorted) with its
 *  lead first. A bot the filters leave out of `ranked` goes last. */
export function botFolderListedBots<E extends { id: string; bot: { teamLead?: boolean } }>(
  folder: Pick<BotFolder, 'botIds' | 'arranged'>,
  byId: ReadonlyMap<string, E>,
  sortBy: BotSidebarSortBy,
  ranked: readonly string[]
): E[] {
  const saved = folder.botIds.flatMap((id) => byId.get(id) ?? [])
  if (sortBy === 'manual' && folder.arranged) {
    return saved
  }
  const rank = new Map(sortBy === 'manual' ? [] : ranked.map((id, index) => [id, index]))
  const sorted = [...saved].sort(
    (left, right) => (rank.get(left.id) ?? rank.size) - (rank.get(right.id) ?? rank.size)
  )
  const { leads, others } = splitListedLeads(sorted, (entry) => entry.bot.teamLead === true)
  return [...leads, ...others]
}

/** Puts a group conversation in one folder, or in none. */
export function withConversationPlacement(
  folders: readonly BotFolder[],
  conversationId: string,
  folderId: string | null
): BotFolder[] {
  return folders.map((folder) => {
    const without = folder.conversationIds.filter((id) => id !== conversationId)
    return {
      ...folder,
      conversationIds:
        folder.id === folderId && folderId !== null ? [...without, conversationId] : without
    }
  })
}

type SidebarEntry = { kind: string; id: string }

/** Pinned bots leave the list and stay above it. The list is bots, conversations, or neither. */
export function splitPinnedSidebarEntries<E extends SidebarEntry>(
  entries: readonly E[],
  pinnedIds: readonly string[],
  listBy: BotSidebarListBy
): { pinned: E[]; rest: E[] } {
  const rank = new Map(pinnedIds.map((id, index) => [id, index]))
  const pinned: E[] = []
  const unpinned: E[] = []
  for (const entry of entries) {
    if (entry.kind === 'bot' && rank.has(entry.id)) {
      pinned.push(entry)
    } else {
      unpinned.push(entry)
    }
  }
  pinned.sort((left, right) => (rank.get(left.id) ?? 0) - (rank.get(right.id) ?? 0))
  const rest =
    listBy === 'conversations'
      ? unpinned.filter((entry) => entry.kind === 'group')
      : listBy === 'folders'
        ? []
        : unpinned.filter((entry) => entry.kind === 'bot')
  return { pinned, rest }
}
