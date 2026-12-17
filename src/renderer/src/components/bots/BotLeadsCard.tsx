import React, { useLayoutEffect, useRef, useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'

/** The list keeps at least a row's room under the card, or the card scrolls with it. */
const MIN_LIST_ROOM = 48

/** Leads and then pinned bots above the Bots list, with a line under both; it stays as the list scrolls. */
export function BotLeadsCard({
  leads,
  pinned
}: {
  leads: React.ReactNode
  pinned: React.ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  const ref = useRef<HTMLDivElement>(null)
  const [sticky, setSticky] = useState(true)
  useLayoutEffect(() => {
    const card = ref.current
    const list = card?.parentElement
    if (!card || !list) {
      return
    }
    const observer = new ResizeObserver(() => {
      // Hidden under search results, the list has no height to judge by.
      if (list.clientHeight > 0) {
        setSticky(card.offsetHeight + MIN_LIST_ROOM <= list.clientHeight)
      }
    })
    observer.observe(card)
    observer.observe(list)
    return () => observer.disconnect()
  }, [])
  return (
    <div
      ref={ref}
      // Reveals scroll a row clear of it.
      data-worktree-sticky-header-active={sticky ? '' : undefined}
      className={cn('shrink-0 bg-worktree-sidebar pb-2', sticky && 'sticky top-0 z-20')}
    >
      <section
        data-bot-leads=""
        aria-label={t('bots.leads.title', 'Leads')}
        className="flex flex-col gap-1 border-b border-worktree-sidebar-border pb-2"
      >
        {leads}
        {pinned}
      </section>
    </div>
  )
}
