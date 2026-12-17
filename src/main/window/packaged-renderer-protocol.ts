import { app, net, protocol, type BrowserWindow } from 'electron'
import { existsSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import {
  PACKAGED_RENDERER_SCHEME,
  isPackagedRendererHost,
  packagedRendererPageUrl,
  resolveRendererAsset
} from './packaged-renderer-asset'

export type RendererPage = 'index.html' | 'space.html' | 'popout.html'

export const PACKAGED_RENDERER_CUSTOM_SCHEME: Electron.CustomScheme = {
  scheme: PACKAGED_RENDERER_SCHEME,
  // Same origin as the canvas iframe, with fetch so the wasm module can load.
  privileges: {
    standard: true,
    secure: true,
    supportFetchAPI: true,
    corsEnabled: true,
    stream: true
  }
}

function rendererRoot(): string {
  const unpacked = join(process.resourcesPath, 'app.asar.unpacked', 'out', 'renderer')
  if (existsSync(join(unpacked, 'index.html'))) {
    return unpacked
  }
  return join(__dirname, '../renderer')
}

function assetFile(requestUrl: string): string | null {
  const resolved = resolveRendererAsset(rendererRoot(), requestUrl)
  if (!resolved || !existsSync(resolved)) {
    return null
  }
  const info = statSync(resolved)
  if (info.isDirectory()) {
    const index = join(resolved, 'index.html')
    return existsSync(index) ? index : null
  }
  return info.isFile() ? resolved : null
}

export function installPackagedRendererProtocol(): void {
  protocol.handle(PACKAGED_RENDERER_SCHEME, (request) => {
    const url = new URL(request.url)
    if (!isPackagedRendererHost(url.host)) {
      return new Response('not found', { status: 404 })
    }
    const filePath = assetFile(request.url)
    if (!filePath) {
      return new Response('not found', { status: 404 })
    }
    return net.fetch(pathToFileURL(filePath).href, { method: request.method })
  })
}

export function rendererPageLocation(page: RendererPage): string {
  const devServer = !app.isPackaged ? process.env.ELECTRON_RENDERER_URL : undefined
  if (devServer) {
    const base = devServer.replace(/\/$/, '')
    return page === 'index.html' ? base : `${base}/${page}`
  }
  if (app.isPackaged) {
    return packagedRendererPageUrl(page)
  }
  return pathToFileURL(join(__dirname, '../renderer', page)).href
}

export function loadRendererPage(window: BrowserWindow, page: RendererPage): Promise<void> {
  if ((!app.isPackaged && process.env.ELECTRON_RENDERER_URL) || app.isPackaged) {
    return window.loadURL(rendererPageLocation(page))
  }
  return window.loadFile(join(__dirname, '../renderer', page))
}
