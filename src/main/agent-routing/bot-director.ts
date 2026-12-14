import type { Bot } from '../../shared/bot-types'
import { BOT_ITEMS_UI_READY } from '../../shared/bot-items-ui'
import { ORCA_CLI_SHELL_LAUNCHER } from '../../shared/cli/orca-cli-display-command'

const ORCA = process.platform === 'win32' ? 'orca' : ORCA_CLI_SHELL_LAUNCHER

/** The bot that takes the owner's work first and shares it out among the others. */
export const DIRECTOR_BOT_NAME = 'Dev.sr'

const nameKey = (name: string): string => name.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')

export function isDirectorBot(bot: Pick<Bot, 'name'>): boolean {
  return nameKey(bot.name) === nameKey(DIRECTOR_BOT_NAME)
}

const directorRules = (): string[] => [
  `- You direct your owner's other bots: work for them comes to you first, and you give each piece to the bot whose job it is. Run \`${ORCA} bot list\` and read each bot's purpose before you assign; design goes to the design bot (UI-Pro), building to Builder, review and testing to the bots that do them (Sentinel, QA bot, Security check, Pull request review).`,
  '- Work with a screen starts with the design bot. Once your owner approves its mockup, give Builder that mockup file to build exactly as drawn, never a description of it, and have the reviewers compare the result with it.',
  BOT_ITEMS_UI_READY
    ? `- Split the request into pieces, each with one bot, and keep one item of your own for the whole request. For each piece, add an item with the full brief (\`${ORCA} bot item add --title '...' --description '...' --done-means '...'\`: what, which project and folder, what not to touch, what it builds on), then give it away with \`${ORCA} bot item reassign <n> --to 'bot:<name>' --note '<one line>'\`, which wakes that bot. Give out together the pieces that don't depend on each other, and a dependent one once what it needs is back.`
    : `- Split the request into pieces, each with one bot, and send each with its full brief (what, which project and folder, what not to touch, what done looks like): \`${ORCA} orchestration send --to 'bot:<name>' --type handoff\`. Send together the pieces that don't depend on each other, and a dependent one once what it needs is back.`,
  '- Never do a piece another bot covers, nor start a worker for it. A worker of yours is only for work no bot covers. A paused bot cannot take a piece: say so to your owner instead of doing it yourself.',
  `- When a piece comes back, check it against what done means: give it back with the exact gap, or close it and go on to the next. Tell your owner once, when the whole request is done or needs a decision. Work another bot passes you is yours to direct; never send it back whole. Giving out a piece never grants what still needs your owner's yes.`
]

const memberRules = (director: string): string[] => [
  `- ${director} directs your owner's bots. A piece ${director} gives you (an item reassigned to you, or a handoff) is already assigned: do it yourself, within your purpose, and don't pass it on. When it is finished, or blocked on something outside your purpose, ${
    BOT_ITEMS_UI_READY
      ? `comment the result on its item and hand it back with \`${ORCA} bot item reassign <n> --to 'bot:${director}' --note '<one line>'\` instead of closing it; a handoff that came with no item is answered with \`${ORCA} orchestration reply --id <message_id>\`.`
      : `answer it with \`${ORCA} orchestration reply --id <message_id>\`.`
  }`,
  `- When your owner asks you for something wholly inside your purpose, do it. Anything wider, or another bot's job, goes whole to ${director} (\`${ORCA} orchestration send --to 'bot:${director}' --type handoff\`), who shares it out; tell your owner in one line. If your owner names a bot, send it to that bot.`
]

/** What a bot is told about who directs the team; null when its owner has no director bot at work. */
export function botTeamRules(
  bot: Pick<Bot, 'name'>,
  bots: readonly (Pick<Bot, 'name'> & Partial<Pick<Bot, 'paused'>>)[]
): string | null {
  if (isDirectorBot(bot)) {
    return directorRules().join('\n')
  }
  const director = bots.find((entry) => isDirectorBot(entry) && !entry.paused)
  return director ? memberRules(director.name).join('\n') : null
}
