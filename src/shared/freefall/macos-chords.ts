import type { FreefallTalkShortcut } from './types'

type MacChord = {
  keyCode: number
  control?: boolean
  option?: boolean
  shift?: boolean
  command?: boolean
}

/** Same list as ShortcutRules.known. Exact modifiers: Control+Shift+Space is not Control+Space. */
const MACOS_CHORDS: readonly MacChord[] = [
  { keyCode: 49, command: true },
  { keyCode: 49, option: true, command: true },
  { keyCode: 49, control: true, command: true },
  { keyCode: 48, command: true },
  { keyCode: 48, shift: true, command: true },
  { keyCode: 50, command: true },
  { keyCode: 12, command: true },
  { keyCode: 12, shift: true, command: true },
  { keyCode: 12, control: true, command: true },
  { keyCode: 53, option: true, command: true },
  { keyCode: 13, command: true },
  { keyCode: 4, command: true },
  { keyCode: 4, option: true, command: true },
  { keyCode: 46, command: true },
  { keyCode: 43, command: true },
  { keyCode: 3, control: true, command: true },
  { keyCode: 8, command: true },
  { keyCode: 9, command: true },
  { keyCode: 7, command: true },
  { keyCode: 6, command: true },
  { keyCode: 6, shift: true, command: true },
  { keyCode: 0, command: true },
  { keyCode: 1, command: true },
  { keyCode: 35, command: true },
  { keyCode: 45, command: true },
  { keyCode: 31, command: true },
  { keyCode: 3, command: true },
  { keyCode: 17, command: true },
  { keyCode: 20, shift: true, command: true },
  { keyCode: 21, shift: true, command: true },
  { keyCode: 23, shift: true, command: true },
  { keyCode: 44, shift: true, command: true },
  { keyCode: 126, control: true },
  { keyCode: 125, control: true },
  { keyCode: 123, control: true },
  { keyCode: 124, control: true },
  { keyCode: 49, control: true },
  { keyCode: 49, control: true, option: true }
]

function matchesMacChord(shortcut: FreefallTalkShortcut, chord: MacChord): boolean {
  return (
    shortcut.keyCode === chord.keyCode &&
    shortcut.control === (chord.control === true) &&
    shortcut.option === (chord.option === true) &&
    shortcut.shift === (chord.shift === true) &&
    shortcut.command === (chord.command === true)
  )
}

/** True when macOS already uses this combination, including Control+Space and Command+Space. */
export function macosUsesFreefallShortcut(shortcut: FreefallTalkShortcut | null): boolean {
  if (!shortcut) {
    return false
  }
  return MACOS_CHORDS.some((chord) => matchesMacChord(shortcut, chord))
}
