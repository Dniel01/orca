import type { GuideCandidate } from './guide-target-search'

export type GuideDomCandidate = GuideCandidate & { element: HTMLElement }

/** Marks guide mode's own layer so it never points at itself. */
export const GUIDE_OVERLAY_ATTRIBUTE = 'data-guide-overlay'

const CANDIDATE_SELECTOR = [
  '[data-guide-id]',
  'button',
  'a[href]',
  'input:not([type="hidden"])',
  'textarea',
  'select',
  '[contenteditable="true"]',
  '[role="button"]',
  '[role="tab"]',
  '[role="menuitem"]',
  '[role="menuitemcheckbox"]',
  '[role="menuitemradio"]',
  '[role="link"]',
  '[role="option"]',
  '[role="switch"]',
  '[role="checkbox"]',
  '[role="treeitem"]',
  '[aria-label]',
  '[title]'
].join(',')

const INTERACTIVE_TAGS = new Set(['BUTTON', 'A', 'INPUT', 'TEXTAREA', 'SELECT'])

function roleOf(element: HTMLElement): string {
  const explicit = element.getAttribute('role')
  if (explicit) {
    return explicit
  }
  switch (element.tagName) {
    case 'BUTTON':
      return 'button'
    case 'A':
      return 'link'
    case 'INPUT':
    case 'TEXTAREA':
      return 'textbox'
    case 'SELECT':
      return 'combobox'
    default:
      return element.isContentEditable ? 'textbox' : 'element'
  }
}

function visibleText(element: HTMLElement): string | undefined {
  if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
    return element.placeholder || undefined
  }
  // Long containers are panels, not controls: their text would match everything.
  const text = element.innerText?.replace(/\s+/g, ' ').trim()
  return text && text.length <= 80 ? text : undefined
}

/** Shown now: has size, sits in the window, is not hidden, and is the thing under its own centre. */
export function isGuideElementVisible(element: HTMLElement): boolean {
  const rect = element.getBoundingClientRect()
  if (rect.width < 2 || rect.height < 2) {
    return false
  }
  if (
    rect.right <= 0 ||
    rect.bottom <= 0 ||
    rect.left >= window.innerWidth ||
    rect.top >= window.innerHeight
  ) {
    return false
  }
  const style = window.getComputedStyle(element)
  if (style.visibility === 'hidden' || style.display === 'none' || Number(style.opacity) === 0) {
    return false
  }
  const x = Math.min(Math.max(rect.left + rect.width / 2, 0), window.innerWidth - 1)
  const y = Math.min(Math.max(rect.top + rect.height / 2, 0), window.innerHeight - 1)
  const hit = document.elementFromPoint(x, y)
  if (!hit) {
    return false
  }
  // Covered by a dialog or another pane: not something the owner can press right now.
  return hit === element || element.contains(hit) || hit.contains(element)
}

/** Every control the owner can see right now, top to bottom, left to right. */
export function collectGuideCandidates(): GuideDomCandidate[] {
  const found: { candidate: GuideDomCandidate; top: number; left: number }[] = []
  for (const node of document.querySelectorAll<HTMLElement>(CANDIDATE_SELECTOR)) {
    if (node.closest(`[${GUIDE_OVERLAY_ATTRIBUTE}]`)) {
      continue
    }
    if (!isGuideElementVisible(node)) {
      continue
    }
    const role = roleOf(node)
    const rect = node.getBoundingClientRect()
    found.push({
      candidate: {
        element: node,
        guideId: node.dataset.guideId || undefined,
        ariaLabel: node.getAttribute('aria-label') || undefined,
        title: node.getAttribute('title') || undefined,
        text: visibleText(node),
        role,
        interactive: INTERACTIVE_TAGS.has(node.tagName) || role !== 'element'
      },
      top: Math.round(rect.top),
      left: Math.round(rect.left)
    })
  }
  return found.sort((a, b) => a.top - b.top || a.left - b.left).map((entry) => entry.candidate)
}
