import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { registerAgentTools } from './agent-tools.mts'
import { registerAppViewTools } from './app-view-tools.mts'
import { registerArtifactTools } from './artifact-tools.mts'
import { registerAutomationTools } from './automation-tools.mts'
import { registerBotTools } from './bot-tools.mts'
import { registerRawCliTool } from './raw-cli-tool.mts'
import { registerStatusTool } from './status-tool.mts'
import { registerWorkspaceTools } from './workspace-tools.mts'

const INSTRUCTIONS = [
  'NeXus Orca MCP bridges Grok to the NeXus Orca desktop on this Mac.',
  'Workspace group: status, list_projects, create_project, add_project, create_workspace, open_workspace, list_workspaces — set up repos and open worktrees before coding.',
  'Agent group: list_installed_agents, list_agents, start_work, read_thread, message_agent, search_sessions — human agent threads in worktrees.',
  'Bot group: list_bots, list_bot_chats, message_bot, read_bot_chat, rename_chat; create_bot, update_bot, delete_bot are owner-only (paired without caller.orca-cli.v1).',
  'App view: open_browser_tab, browser_snapshot, browser_screenshot, open_file — inspect UI and files without stealing focus unless focus is true.',
  'Automations and artifacts: list/create/run/remove automations; share_artifact and list_artifacts for published docs.',
  'Escape hatch: orca_cli for any other `orca` subcommand.',
  'Typical handoff: create_project (or list_projects) → create_workspace or open_workspace → start_work with the idea, OR message_bot to a bot like Builder with message_bot.',
  'Example: create_project {name: my-app} then message_bot {bot: Builder, text: "Start from this spec…"} — Orca runs the agents; Grok plans.',
  'Call status first when unsure whether Orca is reachable. Responses are trimmed to 18k characters.'
].join(' ')

const server = new McpServer({ name: 'nexus', version: '2.0.0' }, { instructions: INSTRUCTIONS })

registerStatusTool(server)
registerWorkspaceTools(server)
registerAgentTools(server)
registerBotTools(server)
registerAppViewTools(server)
registerAutomationTools(server)
registerArtifactTools(server)
registerRawCliTool(server)

const transport = new StdioServerTransport()
await server.connect(transport)
