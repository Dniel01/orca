// NeXus: when a project's logo exists (`.artefactos/logo/logo.svg`, .png, .webp or .jpg), it becomes the
// project's icon. A picture the owner uploaded by hand is never replaced.
import { useEffect } from 'react'
import { joinPath } from '@/lib/path'
import { getConnectionId } from '@/lib/workspace/ownership/connection-context'
import { useAppStore } from '@/store/index'
import type { RepoIcon } from '../../../../../shared/repository/appearance/repo-icon'

const LOGO_FILES = ['logo.svg', 'logo.png', 'logo.webp', 'logo.jpg', 'logo.jpeg']
const ICON_SIZE = 128

/** The project's own icon choice wins over a logo. */
export function logoMayReplaceIcon(icon: RepoIcon | null | undefined): boolean {
  return !(icon?.type === 'image' && icon.source === 'upload')
}

/** A square PNG of the logo, centered and fitted, small enough to keep as the icon. */
function toIconPng(dataUrl: string): Promise<string | null> {
  return new Promise((resolve) => {
    const image = new Image()
    image.onload = () => {
      const canvas = document.createElement('canvas')
      canvas.width = ICON_SIZE
      canvas.height = ICON_SIZE
      const context = canvas.getContext('2d')
      const width = image.naturalWidth || ICON_SIZE
      const height = image.naturalHeight || ICON_SIZE
      if (!context) {
        resolve(null)
        return
      }
      const scale = Math.min(ICON_SIZE / width, ICON_SIZE / height)
      const w = width * scale
      const h = height * scale
      context.drawImage(image, (ICON_SIZE - w) / 2, (ICON_SIZE - h) / 2, w, h)
      resolve(canvas.toDataURL('image/png'))
    }
    image.onerror = () => resolve(null)
    image.src = dataUrl
  })
}

async function findLogo(root: string, connectionId?: string): Promise<string | null> {
  const folder = joinPath(joinPath(root, '.artefactos'), 'logo')
  // Loaded on use, so the app's first paint never waits for the canvas code.
  const { lienzoAssetReader } = await import('@/components/editor/lienzo/use-lienzo-frame')
  const read = lienzoAssetReader(joinPath(folder, 'index.html'), connectionId)
  for (const name of LOGO_FILES) {
    const exists = await window.api.fs
      .pathExists({ filePath: joinPath(folder, name), ...(connectionId ? { connectionId } : {}) })
      .catch(() => false)
    if (exists) {
      const data = await read(name).catch(() => null)
      return data ? toIconPng(data) : null
    }
  }
  return null
}

async function syncLogo(): Promise<void> {
  const state = useAppStore.getState()
  const worktreeId = state.activeWorktreeId
  const worktree = worktreeId ? state.getKnownWorktreeById(worktreeId) : undefined
  const repo = worktree ? state.repos.find((entry) => entry.id === worktree.repoId) : undefined
  if (!worktreeId || !worktree?.path || !repo || !logoMayReplaceIcon(repo.repoIcon)) {
    return
  }
  const src = await findLogo(worktree.path, getConnectionId(worktreeId) ?? undefined)
  const current = repo.repoIcon
  if (!src || (current?.type === 'image' && current.src === src)) {
    return
  }
  await state.updateRepo(repo.id, {
    repoIcon: { type: 'image', src, source: 'file', label: 'logo' }
  })
}

export function useProjectLogoIcon(): void {
  const activeWorktreeId = useAppStore((state) => state.activeWorktreeId)
  useEffect(() => {
    void syncLogo()
    const onFocus = (): void => void syncLogo()
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [activeWorktreeId])
}
