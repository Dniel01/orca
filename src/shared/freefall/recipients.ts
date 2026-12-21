export function normalizeRecipients(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return []
  }
  const names: string[] = []
  const seen = new Set<string>()
  for (const item of value) {
    if (typeof item !== 'string') {
      continue
    }
    const trimmed = item.trim()
    if (!trimmed || seen.has(trimmed)) {
      continue
    }
    seen.add(trimmed)
    names.push(trimmed)
  }
  return names
}

function sameSet(left: readonly string[], right: readonly string[]): boolean {
  if (left.length !== right.length) {
    return false
  }
  const seen = new Set(left)
  return right.every((name) => seen.has(name))
}

/** Null when the list the user saw is no longer the list on screen. */
export function acceptShownRecipients(
  accepted: readonly string[],
  required: readonly string[],
  shown: readonly string[]
): string[] | null {
  const current = normalizeRecipients(accepted)
  const needed = normalizeRecipients(required)
  const seen = normalizeRecipients(shown)
  if (!sameSet(needed, seen)) {
    return null
  }
  const have = new Set(current)
  const next = [...current]
  for (const name of needed) {
    if (!have.has(name)) {
      have.add(name)
      next.push(name)
    }
  }
  return next
}

const PLANNER_COMPANY: Record<string, string> = {
  'claude-cli': 'Anthropic',
  'cursor-cli': 'Cursor',
  chatgpt: 'OpenAI'
}

/**
 * Companies Ghost uses with these settings.
 * The dictation check talks to Anthropic. TypeSafe only when Jev is on and a key is saved.
 * A local decider adds nobody.
 */
export function captureRecipients(
  prefs: { provider: string; reviewDictation?: boolean; useJev?: boolean },
  jevKeySaved: boolean
): string[] {
  const names: string[] = []
  const planner = PLANNER_COMPANY[prefs.provider]
  if (planner) {
    names.push(planner)
  }
  if (prefs.reviewDictation !== false && !names.includes('Anthropic')) {
    names.push('Anthropic')
  }
  if (prefs.useJev !== false && jevKeySaved && !names.includes('TypeSafe')) {
    names.push('TypeSafe')
  }
  return names
}

/** The list on the accept button: settings, plus any company the helper has since named. */
export function consentRecipients(
  prefs: { provider: string; reviewDictation?: boolean; useJev?: boolean },
  jevKeySaved: boolean,
  reported: readonly string[]
): string[] {
  const names = captureRecipients(prefs, jevKeySaved)
  for (const name of normalizeRecipients(reported)) {
    if (!names.includes(name)) {
      names.push(name)
    }
  }
  return names
}

export function joinRecipients(names: readonly string[], locale: string): string {
  const clean = normalizeRecipients(names)
  if (clean.length === 0) {
    return ''
  }
  if (clean.length === 1) {
    return clean[0] ?? ''
  }
  const conjunction = locale.toLowerCase().startsWith('es') ? 'y' : 'and'
  if (clean.length === 2) {
    return `${clean[0]} ${conjunction} ${clean[1]}`
  }
  return `${clean.slice(0, -1).join(', ')} ${conjunction} ${clean.at(-1)}`
}
