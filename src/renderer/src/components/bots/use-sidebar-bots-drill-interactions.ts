import { useCallback, useEffect, useLayoutEffect, type RefObject } from 'react'
import type { BotGroup } from '../../../../shared/bots/bot-group'
import type { useBotSidebarGroupDrill } from './use-bot-sidebar-group-drill'
import type { useBotSidebarSearch } from './use-bot-sidebar-search'

type GroupDrill = ReturnType<typeof useBotSidebarGroupDrill>
type BotSidebarSearch = ReturnType<typeof useBotSidebarSearch>

/** Group drill enter/leave, scroll restore after exit, and section-level Escape handling. */
export function useSidebarBotsDrillInteractions({
  drill,
  search,
  groups,
  listRef,
  listEntries,
  sectionRef,
  searchOpen
}: {
  drill: GroupDrill
  search: BotSidebarSearch
  groups: readonly BotGroup[]
  listRef: RefObject<HTMLDivElement | null>
  listEntries: readonly unknown[]
  sectionRef: RefObject<HTMLDivElement | null>
  searchOpen: boolean
}): {
  enterGroup: (group: BotGroup) => void
  leaveGroup: () => void
} {
  const enterGroup = useCallback(
    (group: BotGroup) => {
      if (search.open) {
        search.close()
      }
      drill.enter(group.id)
    },
    [drill, search]
  )

  const leaveGroup = useCallback(() => {
    if (search.open) {
      search.close()
    }
    drill.exit()
  }, [drill, search])

  useLayoutEffect(() => {
    if (drill.openedGroupId && !groups.some((group) => group.id === drill.openedGroupId)) {
      drill.exit()
    }
  }, [drill, groups])

  useLayoutEffect(() => {
    const top = drill.pendingScrollRestore
    if (top === null || drill.isInside) {
      return
    }
    const list = listRef.current
    if (!list) {
      drill.clearScrollRestore()
      return
    }
    let live = true
    let frame1 = 0
    let frame2 = 0
    const apply = (): void => {
      if (live) {
        list.scrollTop = top
      }
    }
    const afterPaint = (): void => {
      apply()
      drill.clearScrollRestore()
    }
    apply()
    frame1 = requestAnimationFrame(() => {
      apply()
      frame2 = requestAnimationFrame(afterPaint)
    })
    return () => {
      live = false
      cancelAnimationFrame(frame1)
      cancelAnimationFrame(frame2)
    }
  }, [drill.pendingScrollRestore, drill.isInside, drill.clearScrollRestore, listEntries, listRef])

  useEffect(() => {
    if (!drill.isInside || searchOpen) {
      return
    }
    const onKeyDown = (event: KeyboardEvent): void => {
      if (
        event.defaultPrevented ||
        event.key !== 'Escape' ||
        event.isComposing ||
        event.keyCode === 229
      ) {
        return
      }
      const focused = document.activeElement
      const section = sectionRef.current
      if (!(focused instanceof Element) || !section?.contains(focused)) {
        return
      }
      if (
        focused.closest('input, textarea, [contenteditable]:not([contenteditable="false"])') &&
        !focused.matches('[data-bot-sidebar-search] input[type="search"]')
      ) {
        return
      }
      event.preventDefault()
      event.stopPropagation()
      leaveGroup()
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [drill.isInside, leaveGroup, searchOpen, sectionRef])

  return { enterGroup, leaveGroup }
}
