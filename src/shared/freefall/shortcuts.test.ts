import { describe, expect, it } from 'vitest'
import {
  defaultFreefallPreferences,
  defaultFreefallShortcut,
  freefallSettingsPayload,
  macosUsesFreefallShortcut,
  resolveFreefallPreferences
} from './defaults'
import { applyFreefallSettingsPatch } from '../../main/freefall/settings-patch'
import type { FreefallTalkShortcut } from './types'

const commandK: FreefallTalkShortcut = {
  keyCode: 40,
  control: false,
  option: false,
  shift: false,
  command: true
}

const optionCommandE: FreefallTalkShortcut = {
  keyCode: 14,
  control: false,
  option: true,
  shift: false,
  command: true
}

describe('freefall shortcuts', () => {
  it('starts with no talk shortcut', () => {
    const prefs = defaultFreefallPreferences()
    expect(prefs.pinShortcut).toBeNull()
    expect(prefs.pointShortcut).toBeNull()
    expect(prefs.talkShortcut).toBeNull()
    expect(prefs.talkShortcutChosen).toBe(false)
    const settings = freefallSettingsPayload(prefs, 'es').settings
    expect(settings.talkShortcut).toBeNull()
    expect(settings.talkShortcutChosen).toBe(false)
    expect(settings.pinShortcut).toBeNull()
    expect(settings.pointShortcut).toBeNull()
  })

  it('removes the old Control+Space default and keeps a later choice', () => {
    const stripped = resolveFreefallPreferences({
      talkShortcut: defaultFreefallShortcut(),
      talkShortcutChosen: false
    })
    expect(stripped.talkShortcut).toBeNull()
    expect(stripped.talkShortcutChosen).toBe(false)

    const chosen = resolveFreefallPreferences({
      talkShortcut: defaultFreefallShortcut(),
      talkShortcutChosen: true
    })
    expect(chosen.talkShortcut).toEqual(defaultFreefallShortcut())
    expect(chosen.talkShortcutChosen).toBe(true)

    const other = resolveFreefallPreferences({ talkShortcut: commandK })
    expect(other.talkShortcut).toEqual(commandK)
    expect(other.talkShortcutChosen).toBe(true)
  })

  it('keeps an explicit Control+Space when another setting changes', () => {
    const picked = applyFreefallSettingsPatch(defaultFreefallPreferences(), {
      talkShortcut: defaultFreefallShortcut()
    })
    expect(picked.talkShortcut).toEqual(defaultFreefallShortcut())
    expect(picked.talkShortcutChosen).toBe(true)
    const still = applyFreefallSettingsPatch(picked, { speakReplies: true })
    expect(still.talkShortcut).toEqual(defaultFreefallShortcut())
    expect(still.talkShortcutChosen).toBe(true)
    expect(still.speakReplies).toBe(true)
  })

  it('can clear talk without putting the old default back', () => {
    const current = applyFreefallSettingsPatch(defaultFreefallPreferences(), {
      talkShortcut: commandK
    })
    const cleared = applyFreefallSettingsPatch(current, { talkShortcut: null })
    expect(cleared.talkShortcut).toBeNull()
    expect(cleared.talkShortcutChosen).toBe(true)
  })

  it('does not save a shortcut another Freefall shortcut already uses', () => {
    const current = applyFreefallSettingsPatch(defaultFreefallPreferences(), {
      talkShortcut: optionCommandE,
      pinShortcut: commandK
    })
    const pinCopiedTalk = applyFreefallSettingsPatch(current, {
      pinShortcut: optionCommandE
    })
    expect(pinCopiedTalk.pinShortcut).toEqual(commandK)
    expect(pinCopiedTalk.talkShortcut).toEqual(optionCommandE)

    const pointCopiedPin = applyFreefallSettingsPatch(current, { pointShortcut: commandK })
    expect(pointCopiedPin.pointShortcut).toBeNull()
    expect(pointCopiedPin.pinShortcut).toEqual(commandK)

    const saved = applyFreefallSettingsPatch(defaultFreefallPreferences(), {
      pinShortcut: commandK
    })
    expect(saved.pinShortcut).toEqual(commandK)
    expect(saved.talkShortcut).toBeNull()
  })

  it('warns when macOS already uses the combination', () => {
    expect(macosUsesFreefallShortcut(defaultFreefallShortcut())).toBe(true)
    expect(
      macosUsesFreefallShortcut({
        keyCode: 49,
        control: false,
        option: false,
        shift: false,
        command: true
      })
    ).toBe(true)
    expect(
      macosUsesFreefallShortcut({
        keyCode: 49,
        control: true,
        option: true,
        shift: false,
        command: false
      })
    ).toBe(true)
    expect(
      macosUsesFreefallShortcut({
        keyCode: 49,
        control: true,
        option: false,
        shift: true,
        command: false
      })
    ).toBe(false)
    expect(macosUsesFreefallShortcut(commandK)).toBe(false)
    expect(macosUsesFreefallShortcut(null)).toBe(false)
  })
})
