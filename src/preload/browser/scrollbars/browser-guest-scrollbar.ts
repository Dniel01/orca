import type { WebFrame } from 'electron'
import { browserColorProbe } from '../../../shared/color/browser-color-probe'

// User origin, so a page's own scrollbar design wins. Mid gray reads on light and dark pages alike.
function scrollbarCss(viewportTrack: string): string {
  return `@media (forced-colors: none) {
  ::-webkit-scrollbar { width: 8px; height: 8px; background: transparent }
  ::-webkit-scrollbar-track, ::-webkit-scrollbar-corner { background: transparent }
  ::-webkit-scrollbar-thumb {
    background: rgb(128 128 128 / 40%);
    border: 2px solid transparent;
    background-clip: padding-box;
    border-radius: 8px;
    min-height: 28px;
  }
  ::-webkit-scrollbar-thumb:hover { background-color: rgb(128 128 128 / 65%) }
  html::-webkit-scrollbar-track { background: ${viewportTrack} }
}`
}

/** Whether the system reserves room for scrollbars; overlay bars are already discreet and stay native. */
function hasClassicScrollbars(root: HTMLElement): boolean | undefined {
  const host = document.createElement('span')
  host.style.cssText =
    'all: initial !important; position: fixed !important; inset: 0 auto auto 0 !important; visibility: hidden !important; contain: strict !important; pointer-events: none !important'
  host.setAttribute('aria-hidden', 'true')
  const probe = document.createElement('div')
  // A set scrollbar-color makes Chromium ignore ::-webkit-scrollbar, ours included.
  probe.style.cssText = 'width: 64px; height: 64px; overflow: scroll; scrollbar-color: gray white'
  host.attachShadow({ mode: 'closed' }).append(probe)
  root.append(host)
  try {
    return probe.offsetWidth ? probe.offsetWidth > probe.clientWidth : undefined
  } finally {
    host.remove()
  }
}

/** The colour beside the viewport's bar, so a dark page over a white canvas shows no white strip. */
function colorAtRightEdge(root: HTMLElement): string {
  let element = document.elementFromPoint(root.clientWidth - 1, innerHeight / 2)
  for (; element; element = element.parentElement) {
    const { backgroundColor, backgroundImage } = getComputedStyle(element)
    if (backgroundImage !== 'none') {
      break
    }
    if (browserColorProbe(backgroundColor)?.[3] === 1) {
      return backgroundColor
    }
  }
  return 'transparent'
}

/** Thin, muted scrollbars for pages that would otherwise draw the system's wide light ones. */
export function installBrowserGuestScrollbar(
  frame: Pick<WebFrame, 'insertCSS' | 'removeInsertedCSS'>,
  subscribeNativeTheme?: (listener: () => void) => void
): void {
  let applied: { key: string; css: string } | undefined
  let scheduled = false
  const update = (): void => {
    scheduled = false
    const root = document.documentElement
    if (!(root instanceof HTMLHtmlElement) || !innerWidth || !innerHeight) {
      return
    }
    const classic = hasClassicScrollbars(root)
    if (classic === undefined) {
      return
    }
    const css = classic ? scrollbarCss(colorAtRightEdge(root)) : undefined
    if (css === applied?.css) {
      return
    }
    const previous = applied
    applied = css ? { key: frame.insertCSS(css, { cssOrigin: 'user' }), css } : undefined
    if (previous) {
      frame.removeInsertedCSS(previous.key)
    }
  }
  const schedule = (): void => {
    if (!scheduled) {
      scheduled = true
      requestAnimationFrame(update)
    }
  }
  const start = (): void => {
    schedule()
    // Content that arrives or restyles after load usually resizes the body.
    if (document.body) {
      new ResizeObserver(schedule).observe(document.body)
    }
  }
  window.addEventListener('load', schedule)
  window.addEventListener('resize', schedule)
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', schedule)
  subscribeNativeTheme?.(schedule)
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true })
  } else {
    start()
  }
}
