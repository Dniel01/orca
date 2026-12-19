import { BOTS_TEAM_AREAS_RUNTIME_CAPABILITY } from '../../src/shared/bot-runtime-capabilities.ts'
import type { Bot } from '../../src/shared/bot-types.ts'
import { isDirectorBot } from '../../src/shared/bots/bot-leads.ts'
import type { BotUpdateParams } from '../../src/shared/rpc-contract/bots-params.ts'
import { ownerListBots, ownerRpcResult, resolveBot } from './orca-owner-connection.mts'

export type BotTeamEdit = {
  lead?: boolean
  area?: string | null
  worksUnder?: string | null
  showInLeads?: boolean
}

/** What a team edit saves; refused whole when it contradicts itself or the app is too old to keep it. */
export async function botTeamUpdates(
  bot: Bot,
  { lead, area, worksUnder, showInLeads }: BotTeamEdit
): Promise<BotUpdateParams['updates']> {
  if ([lead, area, worksUnder, showInLeads].every((value) => value === undefined)) {
    return {}
  }
  const leads = lead ?? bot.teamLead === true
  if ((area || showInLeads !== undefined) && !leads) {
    throw new Error(`${bot.name} is not a lead. Pass lead: true too. Nothing was changed.`)
  }
  if (worksUnder && leads) {
    throw new Error(`${bot.name} is a lead, so it can’t work under another. Nothing was changed.`)
  }
  if (worksUnder) {
    const bots = await ownerListBots()
    const listed = bots.find((entry) => entry.id === bot.id) ?? bot
    if (isDirectorBot(listed, bots)) {
      throw new Error(`${bot.name} directs every bot, so it has no lead. Nothing was changed.`)
    }
  }
  const boss = worksUnder ? await resolveBot(worksUnder) : null
  if (boss && (!boss.teamLead || boss.id === bot.id)) {
    throw new Error(`${boss.name} is not a lead. Name it one first. Nothing was changed.`)
  }
  const status = await ownerRpcResult<{ capabilities?: string[] }>('status.get', undefined)
  if (!status.capabilities?.includes(BOTS_TEAM_AREAS_RUNTIME_CAPABILITY)) {
    throw new Error(
      'The installed Corner doesn’t have leads by area yet. Install the Corner update and try again. Nothing was changed.'
    )
  }
  return {
    ...(lead === undefined ? {} : { teamLead: lead }),
    // Newly named, it shows on top and leaves the team it was in.
    ...(lead && !bot.teamLead ? { teamLeadId: null, hiddenInLeads: false } : {}),
    ...(area === undefined ? {} : { teamArea: area?.trim() || null }),
    ...(worksUnder === undefined ? {} : { teamLeadId: boss?.id ?? null }),
    ...(showInLeads === undefined ? {} : { hiddenInLeads: !showInLeads })
  }
}
