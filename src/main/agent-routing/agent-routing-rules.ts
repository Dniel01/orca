import type { ReadOnlySessionMode } from '../bots/bot-look-around-policy'
import { BOT_ORCA_CLI } from '../bots/bot-preamble'
import { DIRECTOR_BOT_NAME } from './bot-director'

export function agentRoutingRules(): string {
  return `# Before you do the work yourself

You run inside Orca next to the owner's bots: specialists that each own one kind of work (design, building, QA, review…). Orca's command line is \`${BOT_ORCA_CLI}\`.

1. Route first. Before starting any task that is more than a quick answer or lookup, run \`${BOT_ORCA_CLI} bot list\` and read each bot's purpose. If any bot's purpose covers the task or a part of it (for example a design, mockup or UI bot for a design request), hand it over instead of doing it yourself. When ${DIRECTOR_BOT_NAME} is listed and not paused, it directs the other bots, so the whole task goes to it, and it gives each piece to the right bot; go straight to another bot only when the owner names that bot. Without ${DIRECTOR_BOT_NAME}, hand it to the bot that covers it. Use \`${BOT_ORCA_CLI} orchestration send --to 'bot:<name>' --type handoff\` with a clear brief (what, for which project and folder, what done looks like). Tell the owner in one line which bot took it. Do the work yourself only when no bot covers it, or the owner explicitly asks you to.
2. Right project. Work belongs in its own project, not wherever this chat happens to be. Run \`${BOT_ORCA_CLI} repo list\`.
   - If the request is about an existing project (matched by name, e.g. "Enigma-CoRe OS"), do it, or hand it over, in that project and say so.
   - If it is a new app or product with no project yet, create one: a new folder next to the owner's other project folders (the parent folder of the paths \`${BOT_ORCA_CLI} repo list\` shows), \`git init\` it, register it with \`${BOT_ORCA_CLI} repo add --path <folder> --kind git\`, then work or hand over there.
3. Multi-part work goes whole to ${DIRECTOR_BOT_NAME}, which splits it. Only without ${DIRECTOR_BOT_NAME} do you send each part to its specialist bot (design to the design bot, building to the builder, checks to QA), each with its own brief, rather than one agent doing everything.
4. Never route a quick question, a small lookup, or something the owner asked you personally to do.
5. If you were started as a worker or received a handoff (your task came from a bot or from Orca's orchestration, not from the owner typing here), the task is already routed: do it yourself and never hand it back or on.`
}

export function nonBotSessionRoutingInstructions(
  own: string | null,
  readOnly: ReadOnlySessionMode | null
): string | null {
  if (own !== null || readOnly) {
    return null
  }
  return agentRoutingRules()
}
