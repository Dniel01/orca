import { describe, expect, it } from 'vitest'
import {
  defaultFreefallPreferences,
  defaultFreefallShortcut,
  freefallSettingsPayload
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

describe('freefall shortcuts', () => {
  it('starts the pin and point shortcuts empty', () => {
    const prefs = defaultFreefallPreferences()
    expect(prefs.pinShortcut).toBeNull()
    expect(prefs.pointShortcut).toBeNull()
    expect(prefs.talkShortcut).toEqual(defaultFreefallShortcut())
    const settings = freefallSettingsPayload(prefs, 'es').settings
    expect(settings.pinShortcut).toBeNull()
    expect(settings.pointShortcut).toBeNull()
  })

  it('does not save a shortcut another Freefall shortcut already uses', () => {
    const current = { ...defaultFreefallPreferences(), pinShortcut: commandK }
    const pinCopiedTalk = applyFreefallSettingsPatch(current, {
      pinShortcut: current.talkShortcut
    })
    expect(pinCopiedTalk.pinShortcut).toEqual(commandK)
    expect(pinCopiedTalk.talkShortcut).toEqual(current.talkShortcut)

    const pointCopiedPin = applyFreefallSettingsPatch(current, { pointShortcut: commandK })
    expect(pointCopiedPin.pointShortcut).toBeNull()
    expect(pointCopiedPin.pinShortcut).toEqual(commandK)

    const saved = applyFreefallSettingsPatch(defaultFreefallPreferences(), {
      pinShortcut: commandK
    })
    expect(saved.pinShortcut).toEqual(commandK)
  })
})
