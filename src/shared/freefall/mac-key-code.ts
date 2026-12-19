import type { FreefallTalkShortcut } from './types'

const CODE_TO_MAC: Record<string, number> = {
  KeyA: 0,
  KeyS: 1,
  KeyD: 2,
  KeyF: 3,
  KeyH: 4,
  KeyG: 5,
  KeyZ: 6,
  KeyX: 7,
  KeyC: 8,
  KeyV: 9,
  KeyB: 11,
  KeyQ: 12,
  KeyW: 13,
  KeyE: 14,
  KeyR: 15,
  KeyY: 16,
  KeyT: 17,
  Digit1: 18,
  Digit2: 19,
  Digit3: 20,
  Digit4: 21,
  Digit6: 22,
  Digit5: 23,
  Equal: 24,
  Digit9: 25,
  Digit7: 26,
  Minus: 27,
  Digit8: 28,
  Digit0: 29,
  BracketRight: 30,
  KeyO: 31,
  KeyU: 32,
  BracketLeft: 33,
  KeyI: 34,
  KeyP: 35,
  Enter: 36,
  KeyL: 37,
  KeyJ: 38,
  Quote: 39,
  KeyK: 40,
  Semicolon: 41,
  Backslash: 42,
  Comma: 43,
  Slash: 44,
  KeyN: 45,
  KeyM: 46,
  Period: 47,
  Tab: 48,
  Space: 49,
  Backquote: 50,
  Backspace: 51,
  Escape: 53,
  ArrowLeft: 123,
  ArrowRight: 124,
  ArrowDown: 125,
  ArrowUp: 126
}

const MAC_TO_TOKEN: Record<number, string> = {
  0: 'A',
  1: 'S',
  2: 'D',
  3: 'F',
  4: 'H',
  5: 'G',
  6: 'Z',
  7: 'X',
  8: 'C',
  9: 'V',
  11: 'B',
  12: 'Q',
  13: 'W',
  14: 'E',
  15: 'R',
  16: 'Y',
  17: 'T',
  18: '1',
  19: '2',
  20: '3',
  21: '4',
  22: '6',
  23: '5',
  24: 'Equal',
  25: '9',
  26: '7',
  27: 'Minus',
  28: '8',
  29: '0',
  30: 'BracketRight',
  31: 'O',
  32: 'U',
  33: 'BracketLeft',
  34: 'I',
  35: 'P',
  36: 'Enter',
  37: 'L',
  38: 'J',
  39: 'Quote',
  40: 'K',
  41: 'Semicolon',
  42: 'Backslash',
  43: 'Comma',
  44: 'Slash',
  45: 'N',
  46: 'M',
  47: 'Period',
  48: 'Tab',
  49: 'Space',
  50: 'Backquote',
  51: 'Backspace',
  53: 'Escape',
  123: 'ArrowLeft',
  124: 'ArrowRight',
  125: 'ArrowDown',
  126: 'ArrowUp'
}

export function macKeyCodeFromInput(input: { code?: string }): number | null {
  if (!input.code) {
    return null
  }
  return CODE_TO_MAC[input.code] ?? null
}

export function freefallShortcutBinding(shortcut: FreefallTalkShortcut): string | null {
  const key = MAC_TO_TOKEN[shortcut.keyCode]
  if (!key) {
    return null
  }
  const parts: string[] = []
  if (shortcut.command && shortcut.control) {
    parts.push('Cmd', 'Ctrl')
  } else if (shortcut.command) {
    parts.push('Mod')
  } else if (shortcut.control) {
    parts.push('Ctrl')
  }
  if (shortcut.option) {
    parts.push('Alt')
  }
  if (shortcut.shift) {
    parts.push('Shift')
  }
  parts.push(key)
  return parts.join('+')
}
