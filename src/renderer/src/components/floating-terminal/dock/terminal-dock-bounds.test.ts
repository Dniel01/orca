import { describe, expect, it } from 'vitest'
import { resolveDockedPanelBounds } from './terminal-dock-bounds'

const viewport = { width: 1440, height: 900 }

describe('resolveDockedPanelBounds', () => {
  it('lays the bottom panel full width along the bottom edge', () => {
    expect(
      resolveDockedPanelBounds({ dock: 'bottom', bottomHeight: 340, rightWidth: 560 }, viewport)
    ).toEqual({ left: 0, top: 560, width: 1440, height: 340 })
  })

  it('keeps room for the app above a very tall bottom panel', () => {
    const bounds = resolveDockedPanelBounds(
      { dock: 'bottom', bottomHeight: 5000, rightWidth: 560 },
      viewport
    )
    expect(bounds && bounds.top).toBeGreaterThanOrEqual(160)
  })

  it('lays the side panel full height on the right, and none for floating', () => {
    expect(
      resolveDockedPanelBounds({ dock: 'right', bottomHeight: 340, rightWidth: 560 }, viewport)
    ).toEqual({ left: 880, top: 0, width: 560, height: 900 })
    expect(
      resolveDockedPanelBounds({ dock: 'floating', bottomHeight: 340, rightWidth: 560 }, viewport)
    ).toBeNull()
  })
})
