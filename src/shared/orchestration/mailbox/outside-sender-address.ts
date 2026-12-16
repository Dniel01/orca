// NeXus: the mailbox of an agent that works outside Corner (Grok over the connector, Claude in its
// own app). It has no pane or chat to wake, so its mail waits here until it checks.

export const OUTSIDE_SENDER_PREFIX = 'outside:'
const OUTSIDE_ADDRESS = /^outside:([a-z0-9][a-z0-9-]{0,39})$/
/** The suffix that tells one Claude conversation's mailbox from another's; it names no one. */
const CONVERSATION_SUFFIX = /-[0-9a-f]{8}$/

/** The connector sets it on the CLI it runs, so its sends and checks share one mailbox. */
export const OUTSIDE_CALLER_ENV = 'ORCA_OUTSIDE_CALLER'

export function isOutsideSenderAddress(address: string): boolean {
  return OUTSIDE_ADDRESS.test(address)
}

/** 'Grok' for `outside:grok`, 'Claude' for `outside:claude-1a2b3c4d`; null for any other address. */
export function outsideSenderName(address: string): string | null {
  const name = OUTSIDE_ADDRESS.exec(address)?.[1]?.replace(CONVERSATION_SUFFIX, '')
  return name ? `${name[0].toUpperCase()}${name.slice(1)}` : null
}

/** Who runs this command from outside Corner: the connector's client, or a Claude conversation. */
export function outsideCallerAddress(
  env: Readonly<Record<string, string | undefined>>
): string | undefined {
  const named = `${OUTSIDE_SENDER_PREFIX}${env[OUTSIDE_CALLER_ENV]?.trim() ?? ''}`
  if (isOutsideSenderAddress(named)) {
    return named
  }
  const conversation = env.CLAUDECODE ? env.CLAUDE_CODE_SESSION_ID?.trim().toLowerCase() : undefined
  const claude = conversation && `${OUTSIDE_SENDER_PREFIX}claude-${conversation.slice(0, 8)}`
  return claude && CONVERSATION_SUFFIX.test(claude) ? claude : undefined
}
