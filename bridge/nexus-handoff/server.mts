import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { registerAgentTools } from './agent-tools.mts'
import { registerAppViewTools } from './app-view-tools.mts'
import { registerGhostTools } from './ghost-tools.mts'
import { registerArtifactTools } from './artifact-tools.mts'
import { registerAutomationTools } from './automation-tools.mts'
import { registerBotGroupTools } from './bot-group-tools.mts'
import { registerBotTools } from './bot-tools.mts'
import { registerProjectArtifactTools } from './project-artifact-tools.mts'
import { nameOutsideCaller } from './outside-caller.mts'
import { registerRawCliTool } from './raw-cli-tool.mts'
import { registerReplyTools } from './reply-tools.mts'
import { registerStatusTool } from './status-tool.mts'
import { registerWorkspaceTools } from './workspace-tools.mts'

const INSTRUCTIONS = [
  'Corner MCP bridges Grok to the Corner desktop on this Mac.',
  'Workspace group: status, list_projects, create_project, add_project, create_workspace, open_workspace, list_workspaces — set up repos and open worktrees before coding.',
  'Agent group: list_installed_agents, list_agents, start_work, read_thread, message_agent, search_sessions — human agent threads in worktrees.',
  'Bot group: list_bots, list_bot_chats, message_bot, read_bot_chat, rename_chat; create_bot, update_bot, delete_bot are owner-only (paired without caller.orca-cli.v1).',
  'App view: open_browser_tab, browser_snapshot, browser_screenshot, open_file — inspect UI and files without stealing focus unless focus is true.',
  'Automations and artifacts: list/create/run/remove automations; share_artifact and list_artifacts for published docs.',
  'Corner way of working (the owner’s rule): document, plan and mock up first; build last. Every new screen, button or feature is shown to the owner as a mockup on the canvas (`.artefactos/<name>/index.html`, opened with open_file) and only built after the owner approves it and the decision is written in `.artefactos/decisiones/`. When briefing an agent or bot, say so.',
  'Project artifacts: project_artifacts (the tree: spec, decision, ticket with status, group, review, mockup, file; tags; open notes), create_artifact, mockup_notes (owner and client notes pinned on a mockup).',
  'Clients: share_mockup_with_client emails personal links where clients only comment; bring_client_notes brings their notes back. Only when the owner asks; plan the changes with the owner before applying them.',
  'Pieces in chat: agents show one piece of a mockup for approval in their reply with a line `::orca-mockup{file=".artefactos/<name>/index.html" select="<css selector>" title="…"}`; it renders the real mockup, never a copy.',
  'Follow every job to its end: whoever you give work to (message_bot, start_work, message_agent) reports back to you when it finishes, stops, fails or needs something. Call wait_for_replies right after sending, and again while it comes back empty. If one says it is stuck, help it or tell the owner what it needs. Never leave a job without reading its reply.',
  'Teams: Arquitecto directs every bot; team leads sit under it and pass work to their members. Send work to Arquitecto or a lead, not straight to a member, unless the owner says so. Bots report back when a request ends. Reaching another project needs the owner’s OK.',
  'Escape hatch: orca_cli for any other `orca` subcommand.',
  'Typical handoff: create_project (or list_projects) → create_workspace or open_workspace → start_work with the idea, OR message_bot to a bot like Builder with message_bot.',
  'Example: create_project {name: my-app} then message_bot {bot: Builder, text: "Start from this spec…"} — Orca runs the agents; Grok plans.',
  'Ghost: ghost_estado says if it is on; ghost_hacer gives it an order. Deleting, sending, paying, buying or publishing waits for Dani on this Mac.',
  'Call status first when unsure whether Orca is reachable. Responses are trimmed to 18k characters.'
].join(' ')

const server = new McpServer({ name: 'nexus', version: '2.1.0' }, { instructions: INSTRUCTIONS })

registerStatusTool(server)
registerWorkspaceTools(server)
registerAgentTools(server)
registerBotTools(server)
registerBotGroupTools(server)
registerAppViewTools(server)
registerGhostTools(server)
registerAutomationTools(server)
registerArtifactTools(server)
registerProjectArtifactTools(server)
registerReplyTools(server)
registerRawCliTool(server)

server.server.oninitialized = () => nameOutsideCaller(server.server.getClientVersion()?.name)

const transport = new StdioServerTransport()
await server.connect(transport)
