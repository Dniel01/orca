import { describe, expect, it } from 'vitest'
import {
  isNativeChatVisualFileName,
  isPendingNativeChatVisualDirectiveTail,
  parseNativeChatMockupDirectiveLine
} from './native-chat-visual-directive'

describe('native chat visual file names', () => {
  it('accepts Unicode letters and marks but not full-width separators or format chars', () => {
    expect(isNativeChatVisualFileName('行程地图.html')).toBe(true)
    expect(isNativeChatVisualFileName('नक्शा.html')).toBe(true)
    expect(isNativeChatVisualFileName('行程\uff0f地图.html')).toBe(false)
    expect(isNativeChatVisualFileName('行程\u202e地图.html')).toBe(false)
  })
})

describe('NeXus mockup directive', () => {
  it('reads a project mockup, its element and width', () => {
    expect(
      parseNativeChatMockupDirectiveLine(
        '::orca-mockup{file=".artefactos/landing/index.html" select=".hero a.cta" title="Botón" width="1440"}'
      )
    ).toEqual({
      file: '.artefactos/landing/index.html',
      select: '.hero a.cta',
      title: 'Botón',
      width: 1440
    })
  })

  it('refuses paths outside the artifacts folder and bad widths', () => {
    for (const line of [
      '::orca-mockup{file=".artefactos/../secret.html"}',
      '::orca-mockup{file="/etc/index.html"}',
      '::orca-mockup{file="src/index.html"}',
      '::orca-mockup{file=".artefactos/a/index.js"}',
      '::orca-mockup{file=".artefactos/a/index.html" width="99999"}'
    ]) {
      expect(parseNativeChatMockupDirectiveLine(line)).toBeNull()
    }
  })

  it('keeps mockup lines out of the plain text', () => {
    expect(isPendingNativeChatVisualDirectiveTail('::orca-mock')).toBe(true)
  })
})
