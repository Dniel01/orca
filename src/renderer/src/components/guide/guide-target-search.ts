import type { GuideMatchKind } from '../../../../shared/guide/guide-contract'

/** What guide mode knows about one visible control; plain data so the matching stays testable. */
export type GuideCandidate = {
  guideId?: string
  ariaLabel?: string
  title?: string
  text?: string
  role: string
  /** Roughly how much the owner can act on it: buttons and tabs beat plain labels on a tie. */
  interactive: boolean
}

export type GuideMatch<T extends GuideCandidate> = {
  candidate: T
  matchedBy: GuideMatchKind
}

/** Lower case, no accents, single spaces: «Navegador», "navegador " and "NAVEGADÓR" all match. */
export function normalizeGuideText(value: string | undefined): string {
  if (!value) {
    return ''
  }
  return value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
}

/** The words the owner would read for this control. */
export function guideCandidateLabel(candidate: GuideCandidate): string {
  const label =
    candidate.ariaLabel?.trim() ||
    candidate.title?.trim() ||
    candidate.text?.trim() ||
    candidate.guideId?.trim() ||
    ''
  return label.length > 60 ? `${label.slice(0, 57)}…` : label
}

function prefer<T extends GuideCandidate>(matches: T[]): T | undefined {
  // Interactive controls first, then the shortest label: the most specific thing that matches.
  return [...matches].sort((left, right) => {
    if (left.interactive !== right.interactive) {
      return left.interactive ? -1 : 1
    }
    return guideCandidateLabel(left).length - guideCandidateLabel(right).length
  })[0]
}

/** The ladder from the guide plan: data-guide-id, aria-label/title, visible text, then "contains". */
export function findGuideTarget<T extends GuideCandidate>(
  candidates: readonly T[],
  target: string
): GuideMatch<T> | null {
  const wanted = normalizeGuideText(target)
  if (!wanted) {
    return null
  }
  const tiers: [GuideMatchKind, (candidate: T) => boolean][] = [
    ['guide-id', (candidate) => normalizeGuideText(candidate.guideId) === wanted],
    [
      'label',
      (candidate) =>
        normalizeGuideText(candidate.ariaLabel) === wanted ||
        normalizeGuideText(candidate.title) === wanted
    ],
    ['text', (candidate) => normalizeGuideText(candidate.text) === wanted],
    [
      'contains',
      (candidate) =>
        [candidate.guideId, candidate.ariaLabel, candidate.title, candidate.text].some((value) =>
          normalizeGuideText(value).includes(wanted)
        )
    ]
  ]
  for (const [matchedBy, test] of tiers) {
    const best = prefer(candidates.filter(test))
    if (best) {
      return { candidate: best, matchedBy }
    }
  }
  return null
}

/** Labels close to what the agent asked for, so it can tell the owner what to open first. */
export function suggestGuideTargets(
  candidates: readonly GuideCandidate[],
  target: string,
  limit = 6
): string[] {
  const words = normalizeGuideText(target)
    .split(' ')
    .filter((word) => word.length >= 3)
  const scored = new Map<string, number>()
  for (const candidate of candidates) {
    const label = guideCandidateLabel(candidate)
    if (!label) {
      continue
    }
    const haystack = normalizeGuideText(
      [candidate.guideId, candidate.ariaLabel, candidate.title, candidate.text].join(' ')
    )
    const score = words.reduce(
      (total, word) =>
        total + (haystack.includes(word) ? 2 : haystack.includes(word.slice(0, 4)) ? 1 : 0),
      0
    )
    if (score > 0) {
      scored.set(label, Math.max(scored.get(label) ?? 0, score + (candidate.guideId ? 0.5 : 0)))
    }
  }
  const ranked = [...scored.entries()].sort((left, right) => right[1] - left[1])
  if (ranked.length > 0) {
    return ranked.slice(0, limit).map(([label]) => label)
  }
  // Nothing alike: the named landmarks are still the best map of the screen.
  return [
    ...new Set(
      candidates.filter((candidate) => candidate.guideId).map((c) => guideCandidateLabel(c))
    )
  ].slice(0, limit)
}

/** What `orca guide list` shows: each visible control once, optionally filtered. */
export function listGuideCandidates<T extends GuideCandidate>(
  candidates: readonly T[],
  filter: string | undefined
): T[] {
  const wanted = normalizeGuideText(filter)
  const seen = new Set<string>()
  const listed: T[] = []
  for (const candidate of candidates) {
    const label = guideCandidateLabel(candidate)
    if (!label) {
      continue
    }
    const key = `${candidate.guideId ?? ''}|${normalizeGuideText(label)}`
    if (seen.has(key)) {
      continue
    }
    if (
      wanted &&
      ![candidate.guideId, candidate.ariaLabel, candidate.title, candidate.text].some((value) =>
        normalizeGuideText(value).includes(wanted)
      )
    ) {
      continue
    }
    seen.add(key)
    listed.push(candidate)
  }
  return listed
}
