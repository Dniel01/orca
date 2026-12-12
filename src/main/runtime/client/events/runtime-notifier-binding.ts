import type { RuntimeNotifier } from './runtime-notifier-contract'
import { OrcaRuntimeWithPtyController } from '../../terminal/lifecycle/orca-runtime-pty-controller'

export abstract class RuntimeNotifierBinding extends OrcaRuntimeWithPtyController {
  private repoAppIconBackfillStarted = false

  /** Once per launch: projects without their own app icon pick it up from their files. */
  private startRepoAppIconBackfill(): void {
    if (this.repoAppIconBackfillStarted) {
      return
    }
    this.repoAppIconBackfillStarted = true
    void import('../../../repository-icons/repo-app-icon-backfill')
      .then(({ backfillRepoAppIcons }) =>
        backfillRepoAppIcons(
          () => this.store,
          () => this.notifyReposChanged()
        )
      )
      .catch(() => undefined)
  }

  setNotifier(notifier: RuntimeNotifier | null): void {
    this.notifier = notifier
    if (notifier) {
      this.repositoryForkBackfill.start()
      this.startRepoAppIconBackfill()
      queueMicrotask(() => this.retrySleptMailboxWakes())
    }
  }

  protected countTerminalSideEffectConsumingClientEventListeners(): number {
    return this.clientEvents.countTerminalSideEffectConsumers()
  }
}
