import { publishTaskAdvanceList } from '../../../titlebar/task-advance/task-advance-live'
import type { Member, ProjectionInput } from './structured-agent-session-status-membership'

/** Copy each chat's step list into the title pill after its status write commits. */
export function syncTaskAdvance(
  removed: readonly Member[],
  dirty: readonly ProjectionInput[],
  members: { has(paneKey: string): boolean },
  current: (input: ProjectionInput) => boolean,
  clean: () => void
): void {
  for (const old of removed) {
    if (!members.has(old.paneKey)) {
      publishTaskAdvanceList(old.paneKey, null)
    }
  }
  for (const input of dirty) {
    if (current(input)) {
      publishTaskAdvanceList(input.member.paneKey, input.summary?.taskSteps ?? null)
    }
  }
  clean()
}
