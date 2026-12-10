import { readdir, readFile, stat } from 'node:fs/promises'
import { buildImageDataUri } from '../../shared/file-preview/image-data-uri'
import {
  MAX_REPO_ICON_UPLOAD_BYTES,
  type RepoIcon
} from '../../shared/repository/appearance/repo-icon'
import type { ExecutionHostFilesystemRoute } from '../providers/execution-host-provider-dispatch'
import { detectImageFileSignature } from '../../shared/file-content/image-file-signature'
import { extractIconHref } from './repo-icon-source-href'
import { iconHrefCandidates } from './repo-icon-href-candidates'
import { joinWorktreeRelativePath } from '../runtime/files/paths/runtime-relative-paths'
import { getRuntimeDesktopSurface } from '../runtime/construction/runtime-desktop-surface'

// Keep add-repo probes limited to conventional paths.
const REPO_ICON_FILE_STEMS = [
  'favicon',
  'public/favicon',
  'app/favicon',
  'app/icon',
  'src/favicon',
  'src/app/icon',
  'assets/favicon',
  'assets/icon',
  'static/favicon',
  'logo',
  'public/logo',
  'public/icon',
  'app-icon',
  'icon',
  // Next.js app router, PWA and Apple touch icons.
  'src/app/favicon',
  'app/apple-icon',
  'src/app/apple-icon',
  'public/apple-touch-icon',
  'apple-touch-icon',
  // Electron builder and Expo/React Native app icons.
  'build/icon',
  'resources/icon',
  'assets/images/icon',
  'assets/logo',
  'src/assets/logo',
  // Flutter web.
  'web/favicon'
] as const

// ICO and JPEG need the desktop encoder; without it (orcad) they are skipped.
const REPO_ICON_FILE_EXTENSIONS = ['.png', '.webp', '.ico', '.jpg'] as const
const REPO_ICON_FILE_PROBE_CONCURRENCY = 6

const withIconExtensions = (stems: readonly string[]): string[] =>
  stems.flatMap((stem) => REPO_ICON_FILE_EXTENSIONS.map((extension) => `${stem}${extension}`))

const REPO_ICON_FILE_CANDIDATES = withIconExtensions(REPO_ICON_FILE_STEMS)
// Tauri scaffolds its own logo here, so anything the app declares itself wins.
const SCAFFOLDED_ICON_FILE_CANDIDATES = withIconExtensions(['src-tauri/icons/icon'])

const REPO_ICON_SOURCE_FILE_CANDIDATES = [
  'index.html',
  'public/index.html',
  'app/routes/__root.tsx',
  'src/routes/__root.tsx',
  'app/root.tsx',
  'src/root.tsx',
  'src/index.html'
]

// Avoid reading large entrypoints just to find a favicon href.
const MAX_REPO_ICON_SOURCE_BYTES = 256 * 1024
// App icons (Electron, Expo) are often 1024px PNGs; read them and shrink instead of skipping.
const MAX_REPO_ICON_IMAGE_READ_BYTES = 4 * 1024 * 1024
const ENCODED_REPO_ICON_EDGE_PX = 128
// Monorepos keep each app under apps/<name>; probe a few so the project still gets its icon.
const MONOREPO_APP_DIRECTORY = 'apps'
const MAX_MONOREPO_APPS_PROBED = 6

type DetectedImageFormat = {
  mimeType: 'image/png' | 'image/webp'
}

function detectImageFormat(buffer: Buffer): DetectedImageFormat | null {
  const signature = detectImageFileSignature(buffer)
  if (signature?.mimeType === 'image/png' || signature?.mimeType === 'image/webp') {
    return { mimeType: signature.mimeType }
  }
  return null
}

function repoIconFromImageBuffer(buffer: Buffer, relativePath: string): RepoIcon | null {
  const format = detectImageFormat(buffer)
  if (!format) {
    return null
  }
  const src = buildImageDataUri(format.mimeType, buffer.toString('base64'))
  if (!src) {
    return null
  }
  return {
    type: 'image',
    src,
    source: 'file',
    label: relativePath
  }
}

function encodedImageIcon(buffer: Buffer, relativePath: string): RepoIcon | null {
  const encode = getRuntimeDesktopSurface().encodeRepoIconPng
  if (!encode) {
    return null
  }
  try {
    const png = encode(buffer, ENCODED_REPO_ICON_EDGE_PX)
    return png ? repoIconFromImageBuffer(Buffer.from(png), relativePath) : null
  } catch {
    return null
  }
}

async function readLocalImageIcon(
  repoPath: string,
  relativePath: string
): Promise<RepoIcon | null> {
  const filePath = joinWorktreeRelativePath(repoPath, relativePath)
  const info = await stat(filePath)
  if (!info.isFile() || info.size > MAX_REPO_ICON_IMAGE_READ_BYTES) {
    return null
  }
  const buffer = await readFile(filePath)
  const direct =
    info.size <= MAX_REPO_ICON_UPLOAD_BYTES ? repoIconFromImageBuffer(buffer, relativePath) : null
  return direct ?? encodedImageIcon(buffer, relativePath)
}

async function detectConventionalImageIcon(
  candidates: readonly string[],
  readIcon: (relativePath: string) => Promise<RepoIcon | null>
): Promise<RepoIcon | null> {
  // Probe slow WSL/network mounts concurrently without flooding the filesystem.
  for (let offset = 0; offset < candidates.length; offset += REPO_ICON_FILE_PROBE_CONCURRENCY) {
    const batch = candidates.slice(offset, offset + REPO_ICON_FILE_PROBE_CONCURRENCY)
    const icons = await Promise.all(
      batch.map(async (relativePath) => {
        try {
          return await readIcon(relativePath)
        } catch {
          return null
        }
      })
    )
    const icon = icons.find((candidate): candidate is RepoIcon => candidate !== null)
    if (icon) {
      return icon
    }
  }
  return null
}

async function detectLocalImageIconIn(repoPath: string, prefix: string): Promise<RepoIcon | null> {
  const withPrefix = (relativePath: string): string =>
    prefix ? `${prefix}/${relativePath}` : relativePath
  const readIcon = (relativePath: string): Promise<RepoIcon | null> =>
    readLocalImageIcon(repoPath, withPrefix(relativePath))
  const conventionalIcon = await detectConventionalImageIcon(REPO_ICON_FILE_CANDIDATES, readIcon)
  if (conventionalIcon) {
    return conventionalIcon
  }
  for (const sourceFile of REPO_ICON_SOURCE_FILE_CANDIDATES) {
    try {
      const sourcePath = joinWorktreeRelativePath(repoPath, withPrefix(sourceFile))
      const sourceInfo = await stat(sourcePath)
      if (!sourceInfo.isFile() || sourceInfo.size > MAX_REPO_ICON_SOURCE_BYTES) {
        continue
      }
      const source = await readFile(sourcePath, 'utf8')
      const href = extractIconHref(source)
      if (!href) {
        continue
      }
      for (const relativePath of iconHrefCandidates(href, sourceFile)) {
        try {
          const icon = await readIcon(relativePath)
          if (icon) {
            return icon
          }
        } catch {
          // Missing or unreadable icon; try the next href.
        }
      }
    } catch {
      // Missing or unreadable source; try the next file.
    }
  }
  return detectConventionalImageIcon(SCAFFOLDED_ICON_FILE_CANDIDATES, readIcon)
}

async function monorepoAppPrefixes(repoPath: string): Promise<string[]> {
  try {
    const entries = await readdir(joinWorktreeRelativePath(repoPath, MONOREPO_APP_DIRECTORY), {
      withFileTypes: true
    })
    return entries
      .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
      .map((entry) => entry.name)
      .sort((a, b) => a.localeCompare(b))
      .slice(0, MAX_MONOREPO_APPS_PROBED)
      .map((name) => `${MONOREPO_APP_DIRECTORY}/${name}`)
  } catch {
    return []
  }
}

async function detectLocalImageIcon(repoPath: string): Promise<RepoIcon | null> {
  const rootIcon = await detectLocalImageIconIn(repoPath, '')
  if (rootIcon) {
    return rootIcon
  }
  for (const prefix of await monorepoAppPrefixes(repoPath)) {
    const appIcon = await detectLocalImageIconIn(repoPath, prefix)
    if (appIcon) {
      return appIcon
    }
  }
  return null
}

export function detectRepoFileIcon(
  repoPath: string,
  route: ExecutionHostFilesystemRoute
): Promise<RepoIcon | null> {
  switch (route.kind) {
    case 'local':
      return detectLocalImageIcon(repoPath)
    case 'ssh':
    case 'runtime':
      // Remote paths must never resolve to this machine's files.
      return Promise.resolve(null)
  }
}
