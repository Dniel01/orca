/** Who may give Ghost an order from outside the Mac. */
export type GhostCallerName = 'claude' | 'grok'

export const GHOST_NO_KEY = 'Sin la llave del puente no se hace nada.'

export function ghostCaller(name: string | undefined): GhostCallerName | null {
  const folded = name?.trim().toLowerCase() ?? ''
  if (folded === 'claude' || folded.startsWith('claude-')) {
    return 'claude'
  }
  if (folded === 'grok' || folded.startsWith('grok-')) {
    return 'grok'
  }
  return null
}

/** The connector names its client. Without that name there is no bridge key, so nothing runs. */
export function bridgeHasKey(env: Readonly<Record<string, string | undefined>>): boolean {
  return ghostCaller(env.ORCA_OUTSIDE_CALLER) !== null
}
