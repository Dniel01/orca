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
 * Why: icon detection only ran when a project was added, so older projects show letters or the
 * owner's GitHub avatar (the same face on every repo). Their own app icon tells them apart.
 * A null icon is an explicit choice and every other picked icon is kept.
 */
export function wantsRepoAppIcon(repo: Repo): boolean {
  if (getRepoSshConnectionId(repo) || wslDistroForPath(repo.path)) {
    return false
  }
  const icon = repo.repoIcon
  return icon === undefined || (icon?.type === 'image' && icon.source === 'github')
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
