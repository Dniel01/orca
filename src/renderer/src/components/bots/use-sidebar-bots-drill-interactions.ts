import { useCallback, useLayoutEffect, type RefObject } from 'react'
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
  handleSectionEscape: (event: React.KeyboardEvent<HTMLDivElement>) => void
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
      return
    }
    const apply = (): void => {
      list.scrollTop = top
    }
    apply()
    const frame = requestAnimationFrame(apply)
    drill.clearScrollRestore()
    return () => cancelAnimationFrame(frame)
  }, [drill, listEntries, listRef])

  const handleSectionEscape = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      if (
        !drill.isInside ||
        event.defaultPrevented ||
        event.key !== 'Escape' ||
        event.nativeEvent.isComposing ||
        event.keyCode === 229 ||
        searchOpen
      ) {
        return
      }
      const focused = document.activeElement
      if (!(focused instanceof Element) || !sectionRef.current?.contains(focused)) {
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
    },
    [drill.isInside, leaveGroup, searchOpen, sectionRef]
  )

  return { enterGroup, leaveGroup, handleSectionEscape }
}
