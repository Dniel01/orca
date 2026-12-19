import { describe, expect, it } from 'vitest'
import { SettingsUpdate } from '../../../shared/rpc-contract/client-ui/client-settings-params'
import { sanitizeRendererSettingsUpdate } from './renderer-settings-update'

describe('freefall stays off the generic settings write', () => {
  it('drops freefall and keeps the rest of a remote update', () => {
    const parsed = SettingsUpdate.parse({
      freefall: { enabled: true, acceptedRecipients: ['Anthropic'] },
      machineName: 'Casa'
    })
    expect(parsed).not.toHaveProperty('freefall')
    expect(parsed.machineName).toBe('Casa')
    expect(SettingsUpdate.parse(undefined)).toEqual({})
  })

  it('drops freefall from a desktop settings save', () => {
    const sanitized = sanitizeRendererSettingsUpdate({
      freefall: {
        enabled: true,
        provider: 'claude-cli',
        model: 'haiku',
        talkShortcut: { keyCode: 49, control: true, option: false, shift: false, command: false },
        talkShortcutChosen: false,
        pinShortcut: null,
        pointShortcut: null,
        language: 'es',
        speakReplies: false,
        mode: 'background',
        driveConsent: false,
        captureMode: 'screen',
        captureApp: '',
        acceptedRecipients: ['Anthropic'],
        useJev: true,
        reviewDictation: true,
        correctionModel: 'haiku',
        acceptRemoteOrders: false
      },
      theme: 'dark'
    })
    expect(sanitized.freefall).toBeUndefined()
    expect(sanitized.theme).toBe('dark')
  })
})
