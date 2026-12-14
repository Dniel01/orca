import type { GuideRect } from '../../../../shared/guide/guide-contract'

export type GuideBalloonPlacement = 'below' | 'above' | 'right' | 'left' | 'top'

export type GuideBalloonPosition = { left: number; top: number; placement: GuideBalloonPlacement }

const GAP = 14
const MARGIN = 12

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(min, max))
}

/** Where the balloon sits next to the target without covering it: below, above, right, then left. */
export function placeGuideBalloon(
  target: GuideRect | null,
  viewport: { width: number; height: number },
  balloon: { width: number; height: number }
): GuideBalloonPosition {
  if (!target) {
    // Nothing to point at yet: a calm spot near the top, centred.
    return {
      left: clamp(
        (viewport.width - balloon.width) / 2,
        MARGIN,
        viewport.width - balloon.width - MARGIN
      ),
      top: 72,
      placement: 'top'
    }
  }
  const centredLeft = clamp(
    target.x + target.width / 2 - balloon.width / 2,
    MARGIN,
    viewport.width - balloon.width - MARGIN
  )
  const centredTop = clamp(
    target.y + target.height / 2 - balloon.height / 2,
    MARGIN,
    viewport.height - balloon.height - MARGIN
  )
  const below = target.y + target.height + GAP
  if (below + balloon.height + MARGIN <= viewport.height) {
    return { left: centredLeft, top: below, placement: 'below' }
  }
  const above = target.y - GAP - balloon.height
  if (above >= MARGIN) {
    return { left: centredLeft, top: above, placement: 'above' }
  }
  const right = target.x + target.width + GAP
  if (right + balloon.width + MARGIN <= viewport.width) {
    return { left: right, top: centredTop, placement: 'right' }
  }
  const left = target.x - GAP - balloon.width
  if (left >= MARGIN) {
    return { left, top: centredTop, placement: 'left' }
  }
  return {
    left: centredLeft,
    top: clamp(below, MARGIN, viewport.height - balloon.height - MARGIN),
    placement: 'below'
  }
}
