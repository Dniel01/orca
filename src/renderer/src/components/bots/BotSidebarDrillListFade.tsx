import { useLayoutEffect, useRef, useState } from 'react'
import { cn } from '@/lib/class-names'

/** Fades a swapped Bots list body in over 150ms; instant when motion is reduced. */
export function BotSidebarDrillListFade({
  listKey,
  reducedMotion,
  children
}: {
  /** Changes when the section enters or leaves a group drill. */
  listKey: string
  reducedMotion: boolean
  children: React.ReactNode
}): React.JSX.Element {
  const [opacity, setOpacity] = useState(1)
  const priorListKey = useRef<string | null>(null)
  useLayoutEffect(() => {
    if (reducedMotion) {
      priorListKey.current = listKey
      setOpacity(1)
      return
    }
    if (priorListKey.current === null) {
      priorListKey.current = listKey
      setOpacity(1)
      return
    }
    if (priorListKey.current === listKey) {
      return
    }
    priorListKey.current = listKey
    setOpacity(0)
    const frame = requestAnimationFrame(() => setOpacity(1))
    return () => cancelAnimationFrame(frame)
  }, [listKey, reducedMotion])
  return (
    <div
      className={cn('flex min-h-0 flex-col', !reducedMotion && 'transition-opacity duration-150')}
      style={reducedMotion ? undefined : { opacity }}
    >
      {children}
    </div>
  )
}
