import { resolve, sep } from 'node:path'

export const PACKAGED_RENDERER_SCHEME = 'orca-renderer'
const PACKAGED_RENDERER_HOST = 'bundle'

export function packagedRendererPageUrl(page: string): string {
  return `${PACKAGED_RENDERER_SCHEME}://${PACKAGED_RENDERER_HOST}/${page}`
}

export function isPackagedRendererHost(host: string): boolean {
  return host === PACKAGED_RENDERER_HOST
}

/** A renderer file inside `root`, or null when the URL leaves that directory. */
export function resolveRendererAsset(root: string, requestUrl: string): string | null {
  let pathname: string
  try {
    pathname = new URL(requestUrl).pathname
  } catch {
    return null
  }
  let decoded: string
  try {
    decoded = decodeURIComponent(pathname)
  } catch {
    return null
  }
  if (decoded.includes('\0') || decoded.split('/').includes('..')) {
    return null
  }
  const rootResolved = resolve(root)
  const relative = decoded.replace(/^\/+/, '')
  const full = resolve(rootResolved, relative)
  if (full !== rootResolved && !full.startsWith(`${rootResolved}${sep}`)) {
    return null
  }
  return full
}
