// NeXus: team leads, the area each one coordinates, and the Leads group on top of the Bots list.
import type { BotFolder } from './bot-folder'

export const BOT_TEAM_AREA_MAX_LENGTH = 40

/** Names that directed every bot before one could be marked CEO. */
const LEGACY_DIRECTOR_NAMES = new Set(['arch', 'devsr'])

type DirectorBot = {
  id?: string
  name: string
  ceo?: boolean
  paused?: boolean
  hostId?: string
}

const nameKey = (name: string): string => name.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')

/** The one CEO: the bot marked `ceo`, else the first active bot still named Arch or Dev.sr. */
export function directorBot<B extends DirectorBot>(bots: readonly B[]): B | undefined {
  const marked = bots.find((bot) => bot.ceo === true)
  if (marked) {
    return marked
  }
  return bots.find(
    (bot) =>
      bot.paused !== true && bot.ceo !== false && LEGACY_DIRECTOR_NAMES.has(nameKey(bot.name))
  )
}

/** True when `bot` is the CEO among `bots`. One bot alone still counts if it is the old name. */
export function isDirectorBot(bot: DirectorBot, bots: readonly DirectorBot[] = [bot]): boolean {
  const director = directorBot(bots)
  if (!director) {
    return false
  }
  if (director === bot) {
    return true
  }
  if (director.id !== undefined && bot.id !== undefined) {
    return director.id === bot.id
  }
  return nameKey(director.name) === nameKey(bot.name)
}

/** Naming one CEO clears the others. Taking the mark off writes only that bot. */
export function ceoAssignments(
  bots: readonly { id: string; ceo?: boolean }[],
  botId: string,
  ceo: boolean
): { id: string; ceo: boolean }[] {
  if (!ceo) {
    return [{ id: botId, ceo: false }]
  }
  return [
    { id: botId, ceo: true },
    ...bots
      .filter((bot) => bot.id !== botId && bot.ceo === true)
      .map((bot) => ({ id: bot.id, ceo: false }))
  ]
}

type LeadFields = { teamLead?: boolean; hiddenInLeads?: boolean; ceo?: boolean }
type TeamBot = LeadFields & {
  id: string
  name: string
  teamLeadId?: string | null
  paused?: boolean
  hostId?: string
}

/** In the Leads group: the CEO, and every lead its owner hasn't taken out of it. */
export function isListedLead(bot: LeadFields): boolean {
  return bot.ceo === true || (bot.teamLead === true && bot.hiddenInLeads !== true)
}

/** Puts each computer's CEO first; the rest stay in the order they were listed. */
export function directorFirst<E extends { kind: string; bot?: DirectorBot }>(
  entries: readonly E[],
  bots: readonly DirectorBot[]
): E[] {
  const first: E[] = []
  const rest: E[] = []
  for (const entry of entries) {
    const bot = entry.kind === 'bot' ? entry.bot : undefined
    const pool =
      bot?.hostId === undefined ? bots : bots.filter((other) => other.hostId === bot.hostId)
    if (bot && isDirectorBot(bot, pool.length > 0 ? pool : bots)) {
      first.push(entry)
      continue
    }
    rest.push(entry)
  }
  return [...first, ...rest]
}

/** Leads leave the list for their own group above it, in the order they were listed. */
export function splitListedLeads<E>(
  entries: readonly E[],
  isLead: (entry: E) => boolean
): { leads: E[]; others: E[] } {
  const leads: E[] = []
  const others: E[] = []
  for (const entry of entries) {
    ;(isLead(entry) ? leads : others).push(entry)
  }
  return { leads, others }
}

/** The bots that work under `leadId`; a lead is never in another's team. */
export function botTeamMembers<B extends TeamBot>(bots: readonly B[], leadId: string): B[] {
  return bots.filter((bot) => bot.teamLeadId === leadId && bot.id !== leadId && !bot.teamLead)
}

/** Who can join a lead's team: not the lead, another lead, or the bot that directs everyone. */
export function botTeamCandidates<B extends TeamBot>(bots: readonly B[], leadId: string): B[] {
  return bots.filter((bot) => bot.id !== leadId && !bot.teamLead && !isDirectorBot(bot, bots))
}

/** What the naming dialog starts with: the lead's own area and team, else its folder's. */
export function botLeadDraft<B extends TeamBot>(
  bot: B,
  bots: readonly B[],
  folder: Pick<BotFolder, 'name' | 'botIds'> | undefined,
  entryKey: (bot: B) => string,
  area: string | null | undefined
): { area: string; memberIds: string[] } {
  if (bot.teamLead) {
    return { area: area ?? '', memberIds: botTeamMembers(bots, bot.id).map((entry) => entry.id) }
  }
  const inFolder = new Set(folder?.botIds)
  const own = botTeamCandidates(bots, bot.id).filter(
    (entry) => entry.teamLeadId === bot.id || (!entry.teamLeadId && inFolder.has(entryKey(entry)))
  )
  return {
    area: area || (folder?.name ?? '').slice(0, BOT_TEAM_AREA_MAX_LENGTH),
    memberIds: own.map((entry) => entry.id)
  }
}

/** The team changes that leave exactly `memberIds` under the lead. */
export function botTeamChanges<B extends TeamBot>(
  bots: readonly B[],
  leadId: string,
  memberIds: readonly string[]
): { bot: B; teamLeadId: string | null }[] {
  const wanted = new Set(memberIds)
  return botTeamCandidates(bots, leadId).flatMap((bot): { bot: B; teamLeadId: string | null }[] => {
    if (wanted.has(bot.id)) {
      return bot.teamLeadId === leadId ? [] : [{ bot, teamLeadId: leadId }]
    }
    return bot.teamLeadId === leadId ? [{ bot, teamLeadId: null }] : []
  })
}

/** A folder edit carried to its team: with one lead in it, bots added join the lead and bots taken out leave. */
export function botFolderTeamChanges<B extends TeamBot>(
  before: readonly B[],
  after: readonly B[]
): { bot: B; teamLeadId: string | null }[] {
  const leads = after.filter((bot) => bot.teamLead)
  const lead = leads[0]
  if (!lead || leads.length > 1) {
    return []
  }
  const was = new Set(before.map((bot) => bot.id))
  const is = new Set(after.map((bot) => bot.id))
  return [
    ...botTeamCandidates(after, lead.id)
      .filter((bot) => !was.has(bot.id) && !bot.teamLeadId)
      .map((bot) => ({ bot, teamLeadId: lead.id })),
    ...botTeamMembers(before, lead.id)
      .filter((bot) => !is.has(bot.id))
      .map((bot) => ({ bot, teamLeadId: null }))
  ]
}
