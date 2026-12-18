import { describe, expect, it } from 'vitest'
import { formatFreefallSeconds } from './duration'
import { describeFreefallPanel, seedFreefallSnapshot } from './panel-state'
import { joinRecipients } from './recipients'
import { FREEFALL_PROBLEM_TEXT, type FreefallSnapshot } from './types'

function snapshot(overrides: Partial<FreefallSnapshot> = {}): FreefallSnapshot {
  const base = seedFreefallSnapshot({ enabled: true, acceptedRecipients: ['Anthropic'] })
  return {
    ...base,
    ...overrides,
    preferences: { ...base.preferences, ...overrides.preferences },
    permissions: { ...base.permissions, ...overrides.permissions }
  }
}

describe('describeFreefallPanel', () => {
  it('reads the five panel states', () => {
    expect(describeFreefallPanel(seedFreefallSnapshot(undefined)).status).toBe('off')

    const consent = describeFreefallPanel(
      snapshot({
        phase: 'needs-consent',
        requiredRecipients: ['Anthropic'],
        preferences: { ...snapshot().preferences, acceptedRecipients: [] }
      })
    )
    expect(consent.status).toBe('consent')
    expect(consent.consentVisible).toBe(true)

    const permission = describeFreefallPanel(
      snapshot({
        phase: 'ready',
        requiredRecipients: ['Anthropic'],
        permissions: {
          screen: 'missing',
          accessibility: 'granted',
          microphone: 'granted',
          speech: 'granted'
        }
      })
    )
    expect(permission.status).toBe('permission')
    expect(permission.openPermissionIds).toEqual(['screen'])

    expect(
      describeFreefallPanel(
        snapshot({
          phase: 'ready',
          requiredRecipients: ['Anthropic'],
          permissions: {
            screen: 'granted',
            accessibility: 'granted',
            microphone: 'granted',
            speech: 'granted'
          }
        })
      ).status
    ).toBe('ready')

    const signedOut = describeFreefallPanel(
      snapshot({
        phase: 'error',
        problemCode: 'claude-signed-out',
        requiredRecipients: ['Anthropic'],
        permissions: {
          screen: 'granted',
          accessibility: 'granted',
          microphone: 'granted',
          speech: 'granted'
        }
      })
    )
    expect(signedOut.status).toBe('error')
    expect(signedOut.retryVisible).toBe(false)
    expect(signedOut.problemText).toBe(FREEFALL_PROBLEM_TEXT['claude-signed-out'])
  })

  it('shows an unknown helper message, and hides it when a permission is already missing', () => {
    const granted = {
      screen: 'granted',
      accessibility: 'granted',
      microphone: 'granted',
      speech: 'granted'
    } as const
    const unknown = describeFreefallPanel(
      snapshot({
        phase: 'error',
        problemCode: 'unknown',
        problemMessage: 'No entendió la voz.',
        permissions: granted
      })
    )
    expect(unknown.status).toBe('error')
    expect(unknown.problemText).toBe('No entendió la voz.')

    const blank = describeFreefallPanel(
      snapshot({
        phase: 'error',
        problemCode: 'unknown',
        problemMessage: '   ',
        permissions: granted
      })
    )
    expect(blank.problemText).toBe(FREEFALL_PROBLEM_TEXT.unknown)

    const missingPermission = describeFreefallPanel(
      snapshot({
        phase: 'ready',
        problemCode: 'unknown',
        problemMessage: 'Falta el permiso de pantalla.',
        permissions: { ...granted, screen: 'missing' }
      })
    )
    expect(missingPermission.status).toBe('permission')
    expect(missingPermission.problemText).toBeNull()
  })

  it('keeps a turned-off switch off, and an unsupported Mac quiet', () => {
    const ready = snapshot({ phase: 'ready' })
    expect(
      describeFreefallPanel(
        snapshot({ phase: 'ready', preferences: { ...ready.preferences, enabled: false } })
      ).status
    ).toBe('off')
    expect(
      describeFreefallPanel(
        snapshot({
          availability: 'unsupported',
          preferences: { ...ready.preferences, enabled: true }
        })
      ).status
    ).toBe('unavailable')
    expect(describeFreefallPanel(snapshot({ availability: 'missing' })).status).toBe('missing')
  })

  it('asks again when TypeSafe would receive the screen and has not been accepted', () => {
    const flags = describeFreefallPanel(
      snapshot({
        phase: 'needs-consent',
        requiredRecipients: ['Anthropic', 'TypeSafe'],
        preferences: {
          ...snapshot().preferences,
          acceptedRecipients: ['Anthropic'],
          useJev: true
        }
      })
    )
    expect(flags.consentVisible).toBe(true)
    expect(flags.status).toBe('consent')
    expect(joinRecipients(['Anthropic', 'TypeSafe'], 'es')).toBe('Anthropic y TypeSafe')
  })
})

describe('formatFreefallSeconds', () => {
  it('uses one decimal and a comma in Spanish', () => {
    expect(formatFreefallSeconds(300, 'es')).toBe('0,3')
    expect(formatFreefallSeconds(900, 'es')).toBe('0,9')
    expect(formatFreefallSeconds(900, 'en')).toBe('0.9')
    expect(formatFreefallSeconds(null, 'es')).toBe('—')
  })
})
