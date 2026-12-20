import { Notification } from 'electron'
import { mainProcessState } from '../startup/main-process-state'
import type { GhostCaller } from './ghost-bridge'

/** Puts Ghost's news in the caller's reply mailbox. A missing mailbox does not fail the order. */
export function tellGhostCaller(caller: GhostCaller, text: string): void {
  try {
    mainProcessState.core.runtime?.getExistingOrchestrationDbForReceipts()?.insertMessage({
      from: 'ghost',
      to: `outside:${caller}`,
      subject: 'Ghost',
      body: text,
      type: 'status'
    })
  } catch {
    // The order itself already has the answer.
  }
}

/** Only when an order is waiting for Dani, on this Mac. */
export function notifyDaniWaiting(text: string): void {
  try {
    if (!Notification.isSupported()) {
      return
    }
    new Notification({ title: 'Ghost', body: text }).show()
  } catch {
    // No permission is not a failed order.
  }
}
