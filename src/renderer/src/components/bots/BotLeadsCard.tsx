import React, { useLayoutEffect, useRef, useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'

/** The list keeps at least a row's room under the card, or the card scrolls with it. */
const MIN_LIST_ROOM = 48

/** The card above the Bots list, which stays as the list scrolls: a band of leads over a band of pinned bots. */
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
        className="flex flex-col divide-y divide-worktree-sidebar-border overflow-hidden rounded-lg border border-worktree-sidebar-border"
      >
        {leads ? (
          <div className="flex flex-col gap-1 bg-worktree-sidebar-accent p-1">{leads}</div>
        ) : null}
        {pinned ? <div className="p-1">{pinned}</div> : null}
      </section>
    </div>
  )
}
