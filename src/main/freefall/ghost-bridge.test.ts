import { describe, expect, it } from 'vitest'
import type { FreefallMode, FreefallPermissions } from '../../shared/freefall/types'
import {
  GHOST_NO_KEY,
  GHOST_REMOTE_OFF,
  GHOST_WAITING,
  ghostEstado,
  ghostHacer,
  type GhostHelper,
  type RemoteAskMessage,
  type RemoteOrderLog
} from './ghost-bridge'

const granted: FreefallPermissions = {
  screen: 'granted',
  accessibility: 'granted',
  microphone: 'granted',
  speech: 'granted'
}

function standIn(options?: { accept?: boolean; mode?: FreefallMode }) {
  const executed: string[] = []
  const asks: RemoteAskMessage[] = []
  const logs: RemoteOrderLog[] = []
  const helper: GhostHelper = {
    status: () => ({
      phase: 'ready',
      permissions: granted,
      requiredRecipients: ['Anthropic'],
      acceptedRecipients: ['Anthropic']
    }),
    mode: () => options?.mode ?? 'background',
    acceptRemote: () => options?.accept ?? true,
    async ask(message) {
      asks.push(message)
      if (message.hold) {
        return {
          outcome: 'waiting',
          corrected: message.text,
          summary: GHOST_WAITING,
          elapsedMs: 4
        }
      }
      executed.push(message.text)
      return { outcome: 'done', corrected: message.text, summary: 'Hecho.', elapsedMs: 15 }
    }
  }
  return { helper, executed, asks, logs }
}

describe('ghost bridge', () => {
  it('reads the last status', () => {
    const { helper } = standIn()
    expect(ghostEstado(helper)).toEqual({
      encendido: true,
      listo: true,
      modo: 'en segundo plano',
      permisosQueFaltan: [],
      fase: 'ready',
      destinatariosSinAceptar: []
    })
  })

  it('names a missing permission and a mode', () => {
    const { helper } = standIn({ mode: 'drive' })
    helper.status = () => ({
      phase: 'needs-consent',
      permissions: { ...granted, screen: 'missing', speech: 'not-asked' },
      requiredRecipients: ['Anthropic', 'TypeSafe'],
      acceptedRecipients: ['Anthropic']
    })
    expect(ghostEstado(helper)).toMatchObject({
      modo: 'con mi ratón',
      permisosQueFaltan: ['pantalla', 'voz'],
      fase: 'needs-consent',
      destinatariosSinAceptar: ['TypeSafe']
    })
  })

  it('runs an ordinary order and reports how long it took', async () => {
    const stand = standIn()
    const reply = await ghostHacer(stand.helper, 'abre Notas', {
      caller: 'claude',
      hasKey: true,
      log: (entry) => {
        stand.logs.push(entry)
      }
    })
    expect(reply).toMatchObject({
      quePaso: 'Hecho.',
      textoCorregido: 'abre Notas',
      estado: 'terminó',
      tardoMs: 15
    })
    expect(stand.executed).toEqual(['abre Notas'])
    expect(stand.asks[0]).toMatchObject({ origin: 'remote', caller: 'claude', hold: false })
  })

  it('holds a delicate order for Dani and does not run it', async () => {
    const stand = standIn()
    const reply = await ghostHacer(stand.helper, 'borra el archivo', {
      caller: 'claude',
      hasKey: true,
      log: (entry) => {
        stand.logs.push(entry)
      }
    })
    expect(reply.quePaso).toBe(GHOST_WAITING)
    expect(reply.estado).toBe(GHOST_WAITING)
    expect(reply.textoCorregido).toBe('borra el archivo')
    expect(stand.executed).toEqual([])
    expect(stand.asks[0]).toMatchObject({ hold: true, origin: 'remote', caller: 'claude' })

    const english = await ghostHacer(stand.helper, 'please delete the note', {
      caller: 'grok',
      hasKey: true
    })
    const accented = await ghostHacer(stand.helper, 'Envía el correo', {
      caller: 'claude',
      hasKey: true
    })
    expect(english.estado).toBe(GHOST_WAITING)
    expect(accented.estado).toBe(GHOST_WAITING)
    expect(stand.executed).toEqual([])
  })

  it('does nothing without a bridge key', async () => {
    const stand = standIn()
    const reply = await ghostHacer(stand.helper, 'abre Notas', {
      caller: 'claude',
      hasKey: false,
      log: (entry) => {
        stand.logs.push(entry)
      }
    })
    expect(reply.quePaso).toBe(GHOST_NO_KEY)
    expect(reply.estado).toBe('sin llave')
    expect(stand.asks).toEqual([])
    expect(stand.logs).toEqual([])
  })

  it('refuses outside orders while the switch is off', async () => {
    const stand = standIn({ accept: false })
    const reply = await ghostHacer(stand.helper, 'abre Notas', {
      caller: 'grok',
      hasKey: true,
      now: () => Date.parse('2026-12-19T12:00:00.000Z'),
      log: (entry) => {
        stand.logs.push(entry)
      }
    })
    expect(reply.quePaso).toBe(GHOST_REMOTE_OFF)
    expect(reply.estado).toBe('no acepta')
    expect(stand.asks).toEqual([])
    expect(Object.keys(stand.logs[0] ?? {}).toSorted()).toEqual([
      'at',
      'caller',
      'elapsedMs',
      'result',
      'text'
    ])
    expect(stand.logs[0]).toMatchObject({
      caller: 'grok',
      text: 'abre Notas',
      result: 'no acepta',
      elapsedMs: 0
    })
  })
})
