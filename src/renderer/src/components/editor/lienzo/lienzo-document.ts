// NeXus canvas (Lienzo): turns a mockup's HTML into the page the canvas shows, and writes the
// owner's hand edits back into the same HTML. Every element of the source gets a stable number in
// document order, so an edit made on the live page lands on the same element of the file.
import { LIENZO_BRIDGE_SCRIPT } from './lienzo-bridge-script'

export const LIENZO_ID_ATTRIBUTE = 'data-nx-id'

/** A mockup lives in a project's artifacts folder; any `*.lienzo.html` opens on the canvas too. */
export function isLienzoPath(filePath: string): boolean {
  const path = filePath.replace(/\\/g, '/').toLowerCase()
  return (
    path.endsWith('.lienzo.html') ||
    (/\.html?$/.test(path) && path.includes('/.artefactos/') && !/\/v\d+\.html?$/.test(path))
  )
}

export type LienzoEdit = {
  /** Inline style values by property; null removes the property from the element's style. */
  styles: Record<string, string | null>
  /** The element's new text, for an element that holds only text. */
  text?: string
}

export type LienzoEdits = ReadonlyMap<number, LienzoEdit>

function parse(source: string): Document {
  return new DOMParser().parseFromString(source, 'text/html')
}

/** Elements in document order: the numbering the canvas and the save share. */
function numberedElements(doc: Document): Element[] {
  return Array.from(doc.querySelectorAll('html, html *')).filter(
    (element) => element.tagName !== 'SCRIPT' || !element.hasAttribute('data-nx-bridge')
  )
}

function serialize(doc: Document, source: string): string {
  const doctype = /^\s*<!doctype[^>]*>/i.exec(source)?.[0]?.trim() ?? '<!DOCTYPE html>'
  return `${doctype}\n${doc.documentElement.outerHTML}\n`
}

// Placed before the mockup's own styles, so a scrollbar the mockup designs wins.
const THIN_SCROLLBAR_CSS = `::-webkit-scrollbar{width:8px;height:8px;background:transparent}
::-webkit-scrollbar-track,::-webkit-scrollbar-corner{background:transparent}
::-webkit-scrollbar-thumb{background:rgb(128 128 128 / 40%);border:2px solid transparent;background-clip:padding-box;border-radius:8px;min-height:28px}
::-webkit-scrollbar-thumb:hover{background-color:rgb(128 128 128 / 65%)}
html::-webkit-scrollbar{background:var(--nx-scroll-track,transparent)}`

function addThinScrollbars(doc: Document): void {
  const style = doc.createElement('style')
  style.setAttribute('data-nx-bridge', '')
  style.textContent = THIN_SCROLLBAR_CSS
  doc.head.prepend(style)
}

const ASSET_ATTRIBUTES = ['src', 'poster'] as const

function isRelativeAsset(url: string): boolean {
  const value = url.trim()
  return (
    value.length > 0 &&
    !value.startsWith('#') &&
    !/^[a-z][a-z0-9+.-]*:/i.test(value) &&
    !value.startsWith('//')
  )
}

export type LienzoAssetReader = (relativePath: string) => Promise<string | null>

/** Relative images, videos, stylesheets and CSS urls become data URLs, so the canvas shows them. */
async function inlineAssets(doc: Document, readAsset: LienzoAssetReader): Promise<void> {
  const cache = new Map<string, Promise<string | null>>()
  const read = (path: string): Promise<string | null> => {
    const clean = path.split(/[?#]/)[0] ?? path
    let pending = cache.get(clean)
    if (!pending) {
      pending = readAsset(clean).catch(() => null)
      cache.set(clean, pending)
    }
    return pending
  }
  const jobs: Promise<void>[] = []
  for (const element of Array.from(doc.querySelectorAll('[src], [poster]'))) {
    for (const attribute of ASSET_ATTRIBUTES) {
      const value = element.getAttribute(attribute)
      if (value && isRelativeAsset(value)) {
        jobs.push(
          read(value).then((data) => {
            if (data) {
              element.setAttribute(attribute, data)
            }
          })
        )
      }
    }
  }
  for (const link of Array.from(doc.querySelectorAll('link[rel~="stylesheet"][href]'))) {
    const href = link.getAttribute('href') ?? ''
    if (isRelativeAsset(href)) {
      jobs.push(
        read(href).then((data) => {
          if (!data) {
            return
          }
          const style = doc.createElement('style')
          style.textContent = decodeDataText(data)
          link.replaceWith(style)
        })
      )
    }
  }
  await Promise.all(jobs)
  const urlPattern = /url\(\s*(['"]?)([^'")]+)\1\s*\)/g
  for (const holder of Array.from(doc.querySelectorAll('style, [style]'))) {
    const isStyleTag = holder.tagName === 'STYLE'
    const css = isStyleTag ? (holder.textContent ?? '') : (holder.getAttribute('style') ?? '')
    const urls = [...css.matchAll(urlPattern)]
      .map((match) => match[2] ?? '')
      .filter(isRelativeAsset)
    if (urls.length === 0) {
      continue
    }
    const resolved = new Map<string, string | null>()
    await Promise.all(urls.map(async (url) => resolved.set(url, await read(url))))
    const next = css.replace(urlPattern, (whole, _quote: string, url: string) => {
      const data = resolved.get(url)
      return data ? `url("${data.replace(/"/g, '%22')}")` : whole
    })
    if (isStyleTag) {
      holder.textContent = next
    } else {
      holder.setAttribute('style', next)
    }
  }
}

function decodeDataText(dataUrl: string): string {
  const comma = dataUrl.indexOf(',')
  const body = dataUrl.slice(comma + 1)
  if (!dataUrl.slice(0, comma).includes(';base64')) {
    return decodeURIComponent(body)
  }
  const bytes = Uint8Array.from(atob(body), (char) => char.charCodeAt(0))
  return new TextDecoder().decode(bytes)
}

/** The page the canvas shows: the mockup with its elements numbered, its relative assets inlined
 *  and the canvas bridge added. Unsaved edits are applied, so a reload keeps them. */
export async function lienzoPage(
  source: string,
  edits: LienzoEdits,
  readAsset: LienzoAssetReader
): Promise<string> {
  const doc = parse(source)
  numberedElements(doc).forEach((element, index) => {
    element.setAttribute(LIENZO_ID_ATTRIBUTE, String(index))
    applyEdit(element, edits.get(index))
  })
  await inlineAssets(doc, readAsset)
  addThinScrollbars(doc)
  const bridge = doc.createElement('script')
  bridge.setAttribute('data-nx-bridge', '')
  bridge.textContent = LIENZO_BRIDGE_SCRIPT
  ;(doc.body ?? doc.documentElement).appendChild(bridge)
  return serialize(doc, source)
}

function applyEdit(element: Element, edit: LienzoEdit | undefined): void {
  if (!edit || !(element instanceof HTMLElement || element instanceof SVGElement)) {
    return
  }
  for (const [property, value] of Object.entries(edit.styles)) {
    if (value === null) {
      element.style.removeProperty(property)
    } else {
      element.style.setProperty(property, value)
    }
  }
  if (element.getAttribute('style') === '') {
    element.removeAttribute('style')
  }
  if (edit.text !== undefined && element.children.length === 0) {
    element.textContent = edit.text
  }
}

/** The mockup's HTML with the owner's edits written into the elements they were made on. */
export function applyLienzoEdits(source: string, edits: LienzoEdits): string {
  if (edits.size === 0) {
    return source
  }
  const doc = parse(source)
  numberedElements(doc).forEach((element, index) => applyEdit(element, edits.get(index)))
  return serialize(doc, source)
}

/** The next free `v<n>.html` beside a mockup, from the names already in its folder. */
export function nextVersionName(names: readonly string[]): string {
  const taken = names
    .map((name) => /^v(\d+)\.html?$/i.exec(name)?.[1])
    .filter((value): value is string => value !== undefined)
    .map(Number)
  return `v${(taken.length > 0 ? Math.max(...taken) : 0) + 1}.html`
}

/** The mockup as it is, its relative assets inlined and one helper script added, for read-only
 *  previews such as a piece of it shown in a chat reply. */
export async function lienzoPreviewPage(
  source: string,
  readAsset: LienzoAssetReader,
  script: string
): Promise<string> {
  const doc = parse(source)
  await inlineAssets(doc, readAsset)
  addThinScrollbars(doc)
  const helper = doc.createElement('script')
  helper.setAttribute('data-nx-bridge', '')
  helper.textContent = script
  ;(doc.body ?? doc.documentElement).appendChild(helper)
  return serialize(doc, source)
}
