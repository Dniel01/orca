import {
  outsideCallerAddress,
  OUTSIDE_CALLER_ENV
} from '../../src/shared/orchestration/mailbox/outside-sender-address.ts'

/** Any of these means a chat or terminal inside Corner runs the connector, and Corner knows it. */
const CORNER_IDENTITY = [
  'ORCA_AGENT_SESSION_ID',
  'ORCA_TERMINAL_HANDLE',
  'ORCA_BOT_TOOLS_TOKEN',
  'ORCA_MCP_TOKEN'
]

const slug = (name: string): string =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 40)
    .replace(/^-+|-+$/g, '')

/** Names this connector's client for every CLI call it makes, so replies come back to it and never
 *  to whichever terminal the owner has open. The HTTP bridge names its client; a local one names itself. */
export function nameOutsideCaller(clientName: string | undefined): void {
  if (CORNER_IDENTITY.some((key) => process.env[key])) {
    return
  }
  const bridged = process.env.NEXUS_MCP_CLIENT
  if (!bridged && outsideCallerAddress(process.env)) {
    return
  }
  const name = slug(bridged || clientName || '')
  const known = ['grok', 'claude'].find((agent) => name.includes(agent)) ?? name
  if (known) {
    process.env[OUTSIDE_CALLER_ENV] = known
  }
}

/** This client's own mailbox; null inside Corner, where replies reach the chat by themselves. */
export function outsideMailbox(): string | null {
  return CORNER_IDENTITY.some((key) => process.env[key])
    ? null
    : (outsideCallerAddress(process.env) ?? null)
}
