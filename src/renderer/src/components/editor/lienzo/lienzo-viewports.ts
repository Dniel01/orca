import {
  Maximize,
  Monitor,
  Smartphone,
  Tablet,
  TabletSmartphone,
  type LucideIcon
} from 'lucide-react'

export type LienzoViewportId = 'fit' | 'desktop' | 'ipad' | 'ipad-landscape' | 'phone'

export type LienzoViewport = {
  id: LienzoViewportId
  labelKey: string
  label: string
  icon: LucideIcon
  /** Null fills the canvas. */
  size: { width: number; height: number } | null
}

// The owner checks every screen on a computer and on an iPad both ways before seeing it.
export const LIENZO_VIEWPORTS: readonly LienzoViewport[] = [
  { id: 'fit', labelKey: 'lienzo.viewport.fit', label: 'Fit', icon: Maximize, size: null },
  {
    id: 'desktop',
    labelKey: 'lienzo.viewport.desktop',
    label: 'Desktop 1440×900',
    icon: Monitor,
    size: { width: 1440, height: 900 }
  },
  {
    id: 'ipad',
    labelKey: 'lienzo.viewport.ipad',
    label: 'iPad portrait 834×1210',
    icon: Tablet,
    size: { width: 834, height: 1210 }
  },
  {
    id: 'ipad-landscape',
    labelKey: 'lienzo.viewport.ipadLandscape',
    label: 'iPad landscape 1210×834',
    icon: TabletSmartphone,
    size: { width: 1210, height: 834 }
  },
  {
    id: 'phone',
    labelKey: 'lienzo.viewport.phone',
    label: 'Phone 390×844',
    icon: Smartphone,
    size: { width: 390, height: 844 }
  }
]

/** How much a fixed-size screen must shrink to fit the canvas; never enlarged. */
export function lienzoScale(
  size: { width: number; height: number } | null,
  room: { width: number; height: number }
): number {
  if (!size || room.width <= 0 || room.height <= 0) {
    return 1
  }
  return Math.min(1, room.width / size.width, room.height / size.height)
}
