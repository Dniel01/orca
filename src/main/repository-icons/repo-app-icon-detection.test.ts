import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { Repo } from '../../shared/repository/repo-types'
import { backfillRepoAppIcons, wantsRepoAppIcon } from './repo-app-icon-backfill'
import { detectRepoFileIcon } from './repo-icon-file-detection'

// Smallest valid PNG: 1x1 transparent pixel.
const PNG_BYTES = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64'
)
const LOCAL = { kind: 'local' } as Parameters<typeof detectRepoFileIcon>[1]

function writeIcon(root: string, relativePath: string): void {
  const filePath = join(root, relativePath)
  mkdirSync(join(filePath, '..'), { recursive: true })
  writeFileSync(filePath, PNG_BYTES)
}

describe('app icon detection', () => {
  let repoPath: string

  beforeEach(() => {
    repoPath = mkdtempSync(join(tmpdir(), 'repo-app-icon-'))
  })

  afterEach(() => {
    rmSync(repoPath, { recursive: true, force: true })
  })

  it('finds an Electron builder icon', async () => {
    writeIcon(repoPath, 'build/icon.png')
    expect(await detectRepoFileIcon(repoPath, LOCAL)).toMatchObject({
      type: 'image',
      source: 'file',
      label: 'build/icon.png'
    })
  })

  it('finds the icon of an app inside a monorepo', async () => {
    writeIcon(repoPath, 'apps/web/public/favicon.png')
    expect(await detectRepoFileIcon(repoPath, LOCAL)).toMatchObject({
      label: 'apps/web/public/favicon.png'
    })
  })

  it('prefers the root icon over a monorepo app icon', async () => {
    writeIcon(repoPath, 'apps/web/public/favicon.png')
    writeIcon(repoPath, 'public/apple-touch-icon.png')
    expect(await detectRepoFileIcon(repoPath, LOCAL)).toMatchObject({
      label: 'public/apple-touch-icon.png'
    })
  })

  it('prefers the icon the page declares over the one Tauri scaffolds', async () => {
    writeIcon(repoPath, 'src-tauri/icons/icon.png')
    expect(await detectRepoFileIcon(repoPath, LOCAL)).toMatchObject({
      label: 'src-tauri/icons/icon.png'
    })
    writeIcon(repoPath, 'public/pwa-192x192.png')
    writeFileSync(join(repoPath, 'index.html'), '<link rel="icon" href="/pwa-192x192.png">')
    expect(await detectRepoFileIcon(repoPath, LOCAL)).toMatchObject({
      label: 'public/pwa-192x192.png'
    })
  })

  it('skips an ICO when no desktop encoder is available', async () => {
    mkdirSync(join(repoPath, 'app'), { recursive: true })
    writeFileSync(join(repoPath, 'app/favicon.ico'), Buffer.from([0, 0, 1, 0, 0, 0]))
    expect(await detectRepoFileIcon(repoPath, LOCAL)).toBeNull()
  })
})

describe('backfillRepoAppIcons', () => {
  let repoPath: string

  beforeEach(() => {
    repoPath = mkdtempSync(join(tmpdir(), 'repo-app-icon-backfill-'))
    writeIcon(repoPath, 'public/favicon.png')
  })

  afterEach(() => {
    rmSync(repoPath, { recursive: true, force: true })
  })

  function storeWith(repo: Repo) {
    const rows = new Map([[repo.id, repo]])
    return {
      getRepos: () => [...rows.values()],
      getRepo: (id: string) => rows.get(id),
      updateRepo: (target: Repo, updates: Partial<Repo>) => {
        const next = { ...target, ...updates } as Repo
        rows.set(target.id, next)
        return next
      }
    }
  }

  const repoWith = (repoIcon: Repo['repoIcon']): Repo =>
    ({
      id: 'r1',
      path: repoPath,
      displayName: 'demo',
      badgeColor: 'auto',
      addedAt: 1,
      kind: 'git',
      ...(repoIcon !== undefined ? { repoIcon } : {})
    }) as Repo

  it('replaces the owner GitHub avatar with the app icon', async () => {
    const store = storeWith(
      repoWith({ type: 'image', src: 'https://github.com/demo.png?size=64', source: 'github' })
    )
    let notified = 0
    await backfillRepoAppIcons(
      () => store as never,
      () => notified++
    )
    expect(store.getRepo('r1')?.repoIcon).toMatchObject({ source: 'file' })
    expect(notified).toBe(1)
  })

  it('refreshes a stale automatic icon once', async () => {
    const store = storeWith(
      repoWith({ type: 'image', src: 'data:image/png;base64,AAAA', source: 'file' })
    )
    let notified = 0
    const run = () =>
      backfillRepoAppIcons(
        () => store as never,
        () => notified++
      )
    await run()
    await run()
    expect(store.getRepo('r1')?.repoIcon).toMatchObject({ label: 'public/favicon.png' })
    expect(notified).toBe(1)
  })

  it('keeps an icon the user picked or cleared', () => {
    const upload = { type: 'image', src: 'data:image/png;base64,AAAA', source: 'upload' } as const
    expect(wantsRepoAppIcon(repoWith(upload))).toBe(false)
    expect(wantsRepoAppIcon(repoWith({ type: 'emoji', emoji: '🚀' }))).toBe(false)
    expect(wantsRepoAppIcon(repoWith(null))).toBe(false)
    expect(wantsRepoAppIcon(repoWith(undefined))).toBe(true)
  })
})
