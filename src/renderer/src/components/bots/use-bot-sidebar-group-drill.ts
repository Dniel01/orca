import { useCallback, useSyncExternalStore, type RefObject } from 'react'

type DrillState = {
  groupId: string | null
  savedScrollTop: number
  pendingScrollRestore: number | null
}

let drillState: DrillState = {
  groupId: null,
  savedScrollTop: 0,
  pendingScrollRestore: null
}
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of listeners) {
    listener()
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function getSnapshot(): DrillState {
  return drillState
}

/** For tests: reset session drill state. */
export function resetBotSidebarGroupDrillForTests(): void {
  drillState = { groupId: null, savedScrollTop: 0, pendingScrollRestore: null }
  emit()
}

/** The Bots section's opened group: one id and the full list scroll to restore, not saved to disk. */
export function useBotSidebarGroupDrill(listRef: RefObject<HTMLDivElement | null>): {
  openedGroupId: string | null
  isInside: boolean
  pendingScrollRestore: number | null
  enter: (groupId: string) => void
  exit: () => void
  clearScrollRestore: () => void
} {
  const state = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)

  const enter = useCallback(
    (groupId: string) => {
      const list = listRef.current
      drillState = {
        groupId,
        savedScrollTop: list?.scrollTop ?? 0,
        pendingScrollRestore: null
      }
      emit()
    },
    [listRef]
  )

  const exit = useCallback(() => {
    drillState = {
      groupId: null,
      savedScrollTop: 0,
      pendingScrollRestore: drillState.savedScrollTop
    }
    emit()
  }, [])

  const clearScrollRestore = useCallback(() => {
    if (drillState.pendingScrollRestore === null) {
      return
    }
    drillState = { ...drillState, pendingScrollRestore: null }
    emit()
  }, [])

  return {
    openedGroupId: state.groupId,
    isInside: state.groupId !== null,
    pendingScrollRestore: state.pendingScrollRestore,
    enter,
    exit,
    clearScrollRestore
  }
}
