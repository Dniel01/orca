import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import type { BotAgent } from '../../src/shared/bot-types.ts'
import type { BotLaunch } from '../../src/shared/bots/bot-launch.ts'
import { BOT_CHAT_ID_PREFIX } from '../../src/shared/bots/bot-chat-row.ts'
import type { BotRosterEntry } from '../../src/shared/bot-roster.ts'
import { botEffort } from '../../src/shared/bots/bot-effort.ts'
import {
  assertBotEffortSupported,
  editedBotLaunch,
  requireNewChatsOnlyHost
} from './bot-effort-edit.mts'
import { BOT_TEAM_AREA_MAX_LENGTH, directorBot } from '../../src/shared/bots/bot-leads.ts'
import { botTeamUpdates } from './bot-team-edit.mts'
import { orcaCliResult } from './orca-cli-call.mts'
import {
  ownerCreateBot,
  ownerDeleteBot,
  ownerListBots,
  ownerUpdateBot,
  resolveBot,
  resolveBotId
} from './orca-owner-connection.mts'
import { outsideMailbox } from './outside-caller.mts'
import { WAIT_NEXT } from './reply-tools.mts'
import { saveJob } from './sent-jobs.mts'
import { defaultSubject, runTool } from './tool-response.mts'

export function registerBotTools(server: McpServer): void {
  server.registerTool(
    'list_bots',
    {
      description:
        'List the bots that live in Corner, with the agent, model and reasoning effort each one’s new chats start on (null is the agent’s default). ceo marks the CEO, teamLead marks a lead, teamArea what it coordinates, and leadName whom a bot works under.',
      inputSchema: {}
    },
    async () =>
      runTool(async () => {
        const [listing, saved] = await Promise.all([
          orcaCliResult(['bot', 'list']) as Promise<{ bots: BotRosterEntry[] }>,
          ownerListBots()
        ])
        const byId = new Map(saved.map((bot) => [bot.id, bot]))
        return {
          ...listing,
          bots: listing.bots.map((entry) => {
            // A paired server's bot is not in this Mac's list, so its settings stay unstated.
            const bot = entry.server ? undefined : byId.get(entry.id)
            return bot
              ? {
                  ...entry,
                  model: bot.launch?.model ?? null,
                  effort: botEffort(bot),
                  ...(bot.teamLead ? { showInLeads: bot.hiddenInLeads !== true } : {})
                }
              : entry
          })
        }
      })
  )

  server.registerTool(
    'list_bot_chats',
    {
      description: 'List one bot’s chats. The id is what that bot’s own tools use as a chat.',
      inputSchema: {
        bot: z.string().describe('Bot name from list_bots.')
      }
    },
    async ({ bot }) => runTool(async () => orcaCliResult(['bot', 'chats', '--bot', bot]))
  )

  server.registerTool(
    'message_bot',
    {
      description:
        'Send mail to a bot (`orchestration send --to bot:<name>`). Leave bot out to send to the CEO. kind defaults to handoff; chat optional. The bot replies to you when it finishes, stops or needs something: follow with wait_for_replies.',
      inputSchema: {
        bot: z
          .string()
          .min(1)
          .optional()
          .describe('Bot name from list_bots. Omit to send the job to the CEO.'),
        text: z.string().min(1),
        subject: z.string().optional(),
        kind: z
          .enum(['handoff', 'question', 'status'])
          .optional()
          .describe('Orca mail type; default handoff.'),
        chat: z.string().optional().describe('Chat id from list_bot_chats, or new for a new chat.')
      }
    },
    async ({ bot, text, subject, kind, chat }) =>
      runTool(async () => {
        const name = bot ?? (await ceoForUnnamedJob())
        const args = [
          'orchestration',
          'send',
          '--to',
          `bot:${name}`,
          '--type',
          kind ?? 'handoff',
          '--subject',
          defaultSubject(text, subject),
          '--body',
          text
        ]
        if (chat) {
          args.push('--chat', chat)
        }
        const sent = (await orcaCliResult(args)) as { messageId?: string; id?: string }
        const id = sent.messageId ?? sent.id
        if (!outsideMailbox() || kind === 'status' || !id) {
          return sent
        }
        await saveJob({
          id,
          kind: 'bot',
          to: name,
          subject: defaultSubject(text, subject),
          sentAt: Date.now()
        })
        return { ...sent, next: WAIT_NEXT }
      })
  )

  server.registerTool(
    'read_bot_chat',
    {
      description:
        'Read a bot chat transcript via `agent read`. Without chatId, uses that bot’s Home Chat.',
      inputSchema: {
        bot: z.string().min(1),
        chatId: z.string().optional().describe('Chat id from list_bot_chats.'),
        limit: z.number().int().min(1).max(100).optional()
      }
    },
    async ({ bot, chatId, limit }) =>
      runTool(async () => {
        const sessionId = await resolveBotChatSessionId(bot, chatId)
        const args = ['agent', 'read', sessionId]
        if (limit) {
          args.push('--limit', String(limit))
        }
        return orcaCliResult(args)
      })
  )

  server.registerTool(
    'rename_chat',
    {
      description: 'Rename a structured agent chat (`chat rename`).',
      inputSchema: {
        sessionId: z.string().min(1),
        name: z.string().min(1)
      }
    },
    async ({ sessionId, name }) =>
      runTool(async () => orcaCliResult(['chat', 'rename', '--session', sessionId, '--name', name]))
  )

  server.registerTool(
    'create_bot',
    {
      description:
        'Create a bot as the Orca owner (paired device without caller.orca-cli.v1). Not available to the CLI socket alone.',
      inputSchema: {
        name: z.string().min(1),
        purpose: z.string().optional().describe('Seeded into SOUL.md via bots.create seed.'),
        agent: z.string().optional().describe('Bot agent id; default host choice.'),
        model: z.string().optional().describe('Saved on the bot launch options.')
      }
    },
    async ({ name, purpose, agent, model }) =>
      runTool(async () => {
        const launch: BotLaunch | undefined = model ? { model } : undefined
        return ownerCreateBot({
          name,
          ...(agent ? { agent: agent as BotAgent } : {}),
          ...(launch ? { launch } : {}),
          ...(purpose ? { seed: { purpose } } : {})
        })
      })
  )

  server.registerTool(
    'update_bot',
    {
      description: 'Update a bot as the Orca owner. Resolves bot name to id via bots.list.',
      inputSchema: {
        bot: z.string().min(1).describe('Bot name or id.'),
        name: z.string().optional(),
        agent: z.string().optional(),
        model: z
          .string()
          .nullable()
          .optional()
          .describe(
            'Null clears the model and the effort. A new model keeps the saved effort, and is refused if it does not take it: pass effort too.'
          ),
        effort: z
          .string()
          .min(1)
          .nullable()
          .optional()
          .describe(
            'Reasoning effort for new chats; open chats keep theirs. Claude: low, medium, high, xhigh, max, ultracode (Haiku takes none). Grok 4.7: low, medium, high, xhigh. Other agents depend on the model; an unsupported value is refused with the valid ones. Null goes back to the agent’s default.'
          ),
        paused: z.boolean().optional(),
        lead: z
          .boolean()
          .optional()
          .describe(
            'True names the bot a team lead: it joins the Leads group at the top of Corner’s list and coordinates the bots of its area. False ends it.'
          ),
        area: z
          .string()
          .max(BOT_TEAM_AREA_MAX_LENGTH)
          .nullable()
          .optional()
          .describe('The area a lead coordinates, in a word or two, such as “Coding”.'),
        worksUnder: z
          .string()
          .min(1)
          .nullable()
          .optional()
          .describe('Name or id of the lead this bot works under. Null takes it out of the team.'),
        showInLeads: z
          .boolean()
          .optional()
          .describe('False hides a lead from the Leads group; it is still a lead.'),
        ceo: z
          .boolean()
          .optional()
          .describe('True names this bot the CEO (only one). False takes the mark off.')
      }
    },
    async ({ bot, name, agent, model, effort, paused, ceo, ...team }) =>
      runTool(async () => {
        const saved = await resolveBot(bot)
        const updates: Record<string, unknown> = {}
        if (name) {
          updates.name = name
        }
        if (agent) {
          updates.agent = agent
        }
        const newChatsOnly = effort !== undefined
        if (newChatsOnly) {
          await requireNewChatsOnlyHost()
        }
        if (model !== undefined || effort !== undefined) {
          const launch = editedBotLaunch(saved, { agent, model, effort })
          await assertBotEffortSupported(agent ?? saved.agent, launch)
          updates.launch = launch ?? null
        }
        if (paused !== undefined) {
          updates.paused = paused
        }
        if (ceo !== undefined) {
          updates.ceo = ceo
        }
        Object.assign(updates, await botTeamUpdates(saved, team))
        return ownerUpdateBot({
          botId: saved.id,
          ...(newChatsOnly ? { openChats: 'keep' as const } : {}),
          updates: updates as never
        })
      })
  )

  server.registerTool(
    'delete_bot',
    {
      description: 'Delete a bot as the Orca owner. Requires confirm: true.',
      inputSchema: {
        bot: z.string().min(1),
        confirm: z.literal(true),
        deleteFolder: z.boolean().optional().describe('Also delete the bot home folder.')
      }
    },
    async ({ bot, confirm, deleteFolder }) =>
      runTool(async () => {
        if (confirm !== true) {
          throw new Error('confirm must be true')
        }
        const botId = await resolveBotId(bot)
        return ownerDeleteBot({
          botId,
          ...(deleteFolder ? { deleteFolder: true } : {})
        })
      })
  )
}

/** A job that names no bot goes to the CEO. */
async function ceoForUnnamedJob(): Promise<string> {
  const ceo = directorBot(await ownerListBots())
  if (!ceo) {
    throw new Error('No CEO is named. Pass bot, or name one with update_bot.')
  }
  if (ceo.paused) {
    throw new Error(`${ceo.name} is the CEO and is paused. Nothing was sent.`)
  }
  return ceo.name
}

async function resolveBotChatSessionId(bot: string, chatId?: string): Promise<string> {
  let id = chatId?.trim()
  if (!id) {
    const listing = (await orcaCliResult(['bot', 'chats', '--bot', bot])) as {
      chats: { id: string; home: boolean; closed: boolean }[]
    }
    const home = listing.chats.find((chat) => chat.home && !chat.closed)
    if (!home) {
      throw new Error(`${bot} has no Home Chat that accepts mail.`)
    }
    id = home.id
  }
  if (id.startsWith('orca_session_id:')) {
    return id
  }
  if (id.startsWith(BOT_CHAT_ID_PREFIX)) {
    id = id.slice(BOT_CHAT_ID_PREFIX.length)
  }
  return `orca_session_id:${id}`
}
