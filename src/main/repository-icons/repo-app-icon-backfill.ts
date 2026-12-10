import {
  getRepoExecutionHostId,
  getRepoSshConnectionId
} from '../../shared/execution-host/execution-host'
import type { Repo } from '../../shared/repository/repo-types'
import type { RuntimeStore } from '../runtime/construction/runtime-store-contract'
import { resolveFilesystemRouteForHost } from '../providers/execution-host-provider-dispatch'
import { wslDistroForPath } from '../wsl/filesystem/wsl-unc-access-gate'
import { detectRepoFileIcon } from './repo-icon-file-detection'

const APP_ICON_BACKFILL_CONCURRENCY = 2

/**
 * Why: an icon found when the project was added goes stale once the app gets its real one.
 * `file` and `github` icons are only ever automatic; a picked or cleared icon is kept.
 */
export function wantsRepoAppIcon(repo: Repo): boolean {
  if (getRepoSshConnectionId(repo) || wslDistroForPath(repo.path)) {
    return false
  }
  const icon = repo.repoIcon
  return (
    icon === undefined ||
    (icon?.type === 'image' && (icon.source === 'github' || icon.source === 'file'))
  )
}

async function backfillOne(
  getStore: () => RuntimeStore | null,
  store: RuntimeStore,
  snapshot: Repo
): Promise<boolean> {
  const route = resolveFilesystemRouteForHost(getRepoExecutionHostId(snapshot))
  if (route.kind !== 'local') {
    return false
  }
  const icon = await detectRepoFileIcon(snapshot.path, route)
  if (!icon || getStore() !== store) {
    return false
  }
  const current = store.getRepo(snapshot.id)
  if (!current || current.path !== snapshot.path || !wantsRepoAppIcon(current)) {
    return false
  }
  if (
    current.repoIcon?.type === 'image' &&
    icon.type === 'image' &&
    current.repoIcon.src === icon.src
  ) {
    return false
  }
  return !!store.updateRepo(current, { repoIcon: icon })
}

export async function backfillRepoAppIcons(
  getStore: () => RuntimeStore | null,
  notifyChanged: () => void
): Promise<void> {
  const store = getStore()
  if (!store) {
    return
  }
  const pending = store.getRepos().filter(wantsRepoAppIcon)
  let changed = false
  const worker = async (): Promise<void> => {
    for (let repo = pending.shift(); repo; repo = pending.shift()) {
      try {
        changed = (await backfillOne(getStore, store, repo)) || changed
      } catch {
        // An unreadable project keeps its current mark.
      }
    }
  }
  await Promise.all(Array.from({ length: APP_ICON_BACKFILL_CONCURRENCY }, worker))
  if (changed) {
    notifyChanged()
  }
}
