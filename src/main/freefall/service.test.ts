import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { createFreefallService, type FreefallChild, type FreefallStreamChunk } from './service'
import type { FreefallPreferences } from '../../shared/freefall/types'

class FakeChild implements FreefallChild {
  stdinWrites: string[] = []
  killed = false
  signal: NodeJS.Signals | undefined
  private stdoutListeners: ((chunk: FreefallStreamChunk) => void)[] = []
  private stderrListeners: ((chunk: FreefallStreamChunk) => void)[] = []
  private exitListeners: ((code: number | null, signal: NodeJS.Signals | null) => void)[] = []
  private errorListeners: ((error: Error) => void)[] = []

  stdin = {
    write: (chunk: string): void => {
      this.stdinWrites.push(chunk)
    }
  }

  stdout = {
    on: (_event: 'data', cb: (chunk: FreefallStreamChunk) => void): void => {
      this.stdoutListeners.push(cb)
    }
  }

  stderr = {
    on: (_event: 'data', cb: (chunk: FreefallStreamChunk) => void): void => {
      this.stderrListeners.push(cb)
    }
  }

  on(
    event: 'exit' | 'error',
    cb: ((code: number | null, signal: NodeJS.Signals | null) => void) | ((error: Error) => void)
  ): void {
    if (event === 'exit') {
      this.exitListeners.push(cb as (code: number | null, signal: NodeJS.Signals | null) => void)
      return
    }
    this.errorListeners.push(cb as (error: Error) => void)
  }

  kill(signal?: NodeJS.Signals): void {
    this.killed = true
    this.signal = signal
  }

  emitStdout(chunk: FreefallStreamChunk): void {
    for (const listener of this.stdoutListeners) {
      listener(chunk)
    }
  }

  emitStderr(chunk: FreefallStreamChunk): void {
    for (const listener of this.stderrListeners) {
      listener(chunk)
    }
  }

  crash(): void {
    for (const listener of this.exitListeners) {
      listener(1, null)
    }
  }
}

function manualClock(): {
  schedule(ms: number, fn: () => void): () => void
  advance(ms: number): void
  now(): number
} {
  let now = 0
  const timers: { at: number; fn: () => void; cancelled: boolean }[] = []
  return {
    schedule(ms, fn) {
      const timer = { at: now + ms, fn, cancelled: false }
      timers.push(timer)
      return () => {
        timer.cancelled = true
      }
    },
    advance(ms) {
      const target = now + ms
      for (;;) {
        const next = timers
          .filter((timer) => !timer.cancelled && timer.at <= target)
          .sort((left, right) => left.at - right.at)[0]
        if (!next) {
          break
        }
        now = next.at
        next.cancelled = true
        next.fn()
      }
      now = target
    },
    now: () => now
  }
}

async function settle(): Promise<void> {
  for (let i = 0; i < 6; i += 1) {
    await Promise.resolve()
  }
}

function statusLine(requiredRecipients: string[] = []): string {
  return `${JSON.stringify({
    type: 'status',
    phase: 'ready',
    activity: 'idle',
    problem: null,
    requiredRecipients,
    permissions: {
      screen: 'granted',
      accessibility: 'granted',
      microphone: 'granted',
      speech: 'granted'
    },
    shortcutTaken: false,
    lastResponseMs: 900,
    lastModelMs: null,
    apps: [],
    engineVersion: '1'
  })}\n`
}

describe('freefall service', () => {
  it('starts, retries a crash, and stops without coming back', async () => {
    let stored: unknown = { acceptedRecipients: [] }
    const children: FakeChild[] = []
    const logs: string[] = []
    const clock = manualClock()
    const service = createFreefallService({
      spawn: (spec) => {
        const child = new FakeChild()
        children.push(child)
        expect(spec.env.PATH).toBe('/usr/bin')
        expect(spec.env.SSH_AUTH_SOCK).toBe('/sock')
        expect(spec.env.ANTHROPIC_API_KEY).toBeUndefined()
        return child
      },
      clock,
      readPreferences: () => stored,
      writePreferences: (next: FreefallPreferences) => {
        stored = next
      },
      userEnvironment: async () => ({
        PATH: '/usr/bin',
        HOME: '/Users/a',
        SSH_AUTH_SOCK: '/sock',
        ANTHROPIC_API_KEY: 'secret'
      }),
      availability: () => 'available',
      resolveLaunch: () => ({ program: '/Freefall', args: ['--hosted'] }),
      uiLanguage: () => 'es',
      logStderr: (text) => logs.push(text),
      onSnapshot: () => {}
    })

    await service.setEnabled(true)
    const first = children[0]
    expect(first).toBeDefined()
    const settings = JSON.parse(first?.stdinWrites[0] ?? '{}') as {
      type: string
      settings: { provider: string; model: string; uiLanguage: string; enabled?: boolean }
    }
    expect(settings.type).toBe('settings')
    expect(settings.settings.provider).toBe('claude-cli')
    expect(settings.settings.model).toBe('haiku')
    expect(settings.settings.uiLanguage).toBe('es')
    expect(settings.settings.enabled).toBeUndefined()

    first?.emitStdout('{\n')
    first?.emitStdout('{"type":"nope"}\n')
    first?.emitStdout(statusLine(['OpenAI']))
    first?.emitStderr('helper log\n')
    expect(logs).toEqual(['helper log\n'])
    expect(logs.join('')).not.toContain('OpenAI')
    expect((stored as FreefallPreferences).acceptedRecipients).toEqual([])

    service.updateSettings({
      speakReplies: true,
      acceptedRecipients: ['Nope']
    } as FreefallPreferences)
    expect((stored as FreefallPreferences).acceptedRecipients).toEqual([])
    expect((stored as FreefallPreferences).speakReplies).toBe(true)
    expect(service.acceptRecipients(['Anthropic']).accepted).toBe(false)
    expect(service.acceptRecipients(['OpenAI']).accepted).toBe(false)
    expect(service.acceptRecipients(['Anthropic', 'OpenAI']).accepted).toBe(true)
    expect((stored as FreefallPreferences).acceptedRecipients).toEqual(['Anthropic', 'OpenAI'])

    first?.crash()
    clock.advance(1000)
    await settle()
    const retried = children[1]
    expect(retried).toBeDefined()
    await service.setEnabled(false)
    expect(retried?.stdinWrites.at(-1)).toBe('{"type":"quit"}\n')
    clock.advance(2000)
    expect(retried?.killed).toBe(true)
    expect(retried?.signal).toBe('SIGKILL')
    clock.advance(30000)
    await settle()
    expect(children).toHaveLength(2)
    expect((stored as FreefallPreferences).enabled).toBe(false)

    await service.setEnabled(true)
    expect(children).toHaveLength(3)
    children[2]?.crash()
    clock.advance(1000)
    await settle()
    children[3]?.crash()
    clock.advance(5000)
    await settle()
    children[4]?.crash()
    clock.advance(30000)
    await settle()
    children[5]?.crash()
    expect(service.snapshot().retryable).toBe(true)
    clock.advance(60000)
    await settle()
    expect(children).toHaveLength(6)
  })

  it('turns Ghost off when the pet asks and does not start it again', async () => {
    const { service, children } = harness()
    await service.setEnabled(true)
    children[0]?.emitStdout('{"type":"turnOff"}\n')
    await settle()
    expect(service.snapshot().preferences.enabled).toBe(false)
    expect(children[0]?.stdinWrites.at(-1)).toBe('{"type":"quit"}\n')
    children[0]?.crash()
    await settle()
    expect(children).toHaveLength(1)
  })

  it('starts a new child when turned back on before the old one exits', async () => {
    const { service, children } = harness()
    await service.setEnabled(true)
    expect(children).toHaveLength(1)
    await service.setEnabled(false)
    await service.setEnabled(true)
    expect(children).toHaveLength(1)
    children[0]?.crash()
    await settle()
    expect(children).toHaveLength(2)
    expect(service.snapshot().preferences.enabled).toBe(true)
    expect(children[1]?.stdinWrites[0]).toContain('"type":"settings"')
  })

  it('keeps an accent that arrives split across two chunks', async () => {
    const { service, children, logs } = harness()
    await service.setEnabled(true)
    const child = children[0]
    const accent = Buffer.from('á', 'utf8')
    child?.emitStderr(accent.subarray(0, 1))
    child?.emitStderr(accent.subarray(1))
    expect(logs.join('')).toBe('á')

    const line = Buffer.from(statusLine(['José']), 'utf8')
    const splitAt = line.indexOf(0xc3) + 1
    child?.emitStdout(line.subarray(0, splitAt))
    child?.emitStdout(line.subarray(splitAt))
    expect(service.snapshot().requiredRecipients).toEqual(['Anthropic', 'José'])
  })

  it('does not switch to one app until an app is chosen, and keeps a useful unknown message', async () => {
    const { service, children } = harness()
    await service.setEnabled(true)
    service.updateSettings({ captureMode: 'app' })
    expect(service.snapshot().preferences.captureMode).toBe('screen')
    service.updateSettings({ captureMode: 'app', captureApp: '   ' })
    expect(service.snapshot().preferences.captureMode).toBe('screen')
    service.updateSettings({ captureMode: 'app', captureApp: 'Safari' })
    expect(service.snapshot().preferences.captureMode).toBe('app')
    expect(service.snapshot().preferences.captureApp).toBe('Safari')
    service.updateSettings({ captureApp: '' })
    expect(service.snapshot().preferences.captureMode).toBe('app')
    expect(service.snapshot().preferences.captureApp).toBe('Safari')

    const problem = statusLine().replace(
      '"problem":null',
      '"problem":{"code":"unknown","message":" No entendió la voz. "}'
    )
    children[0]?.emitStdout(problem)
    expect(service.snapshot().problemCode).toBe('unknown')
    expect(service.snapshot().problemMessage).toBe('No entendió la voz.')
  })

  it('keeps the typesafe key out of the log, the snapshot and the helper environment', async () => {
    const key = 'ff-test-key-not-real'
    let stored: unknown = { acceptedRecipients: ['Anthropic'] }
    const children: FakeChild[] = []
    const logs: string[] = []
    const specs: { args: string[]; env: Record<string, string> }[] = []
    const service = createFreefallService({
      spawn: (spec) => {
        specs.push({ args: spec.args, env: spec.env })
        const child = new FakeChild()
        children.push(child)
        return child
      },
      clock: manualClock(),
      readPreferences: () => stored,
      writePreferences: (next) => {
        stored = next
      },
      userEnvironment: async () => ({
        PATH: '/usr/bin',
        HOME: '/Users/a',
        TYPESAFE_API_KEY: key,
        FREEFALL_DECIDER: 'jev'
      }),
      availability: () => 'available',
      resolveLaunch: () => ({ program: '/Freefall', args: ['--hosted'] }),
      uiLanguage: () => 'es',
      logStderr: (text) => logs.push(text),
      onSnapshot: () => {},
      prepare: async () => {},
      readJevKey: () => key,
      jevKeySaved: () => true
    })

    await service.setEnabled(true)
    const stdin = children[0]?.stdinWrites.join('') ?? ''
    const settings = JSON.parse(stdin) as { settings: { jevKey: string; useJev: boolean } }
    expect(settings.settings.jevKey).toBe(key)
    expect(settings.settings.useJev).toBe(true)
    expect(JSON.stringify(service.snapshot())).not.toContain(key)
    expect(service.snapshot().jevKeySaved).toBe(true)
    expect(JSON.stringify(stored)).not.toContain(key)
    expect(logs.join('')).not.toContain(key)
    expect(JSON.stringify(specs[0]?.env)).not.toContain(key)
    expect(specs[0]?.env.TYPESAFE_API_KEY).toBeUndefined()
    expect(specs[0]?.args.join(' ')).not.toContain(key)

    children[0]?.emitStderr(`helper said ${key}\n`)
    expect(logs.join('')).not.toContain(key)
    expect(logs.join('')).toContain('[redacted]')

    const leaked = statusLine(['Anthropic']).replace(
      '"problem":null',
      `"problem":{"code":"jev-key-invalid","message":"rejected ${key}"}`
    )
    children[0]?.emitStdout(leaked)
    expect(service.snapshot().problemCode).toBe('jev-key-invalid')
    expect(service.snapshot().problemMessage).not.toContain(key)
    expect(JSON.stringify(service.snapshot())).not.toContain(key)

    service.updateSettings({ jevKey: key, useJev: false } as never)
    expect(service.snapshot().preferences.useJev).toBe(false)
    expect(JSON.stringify(stored)).not.toContain(key)
  })

  it('passes a remote order to the helper and holds a delicate one', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'ghost-orders-'))
    const clock = manualClock()
    let stored: unknown = { acceptedRecipients: ['Anthropic'] }
    const children: FakeChild[] = []
    const service = createFreefallService({
      spawn: () => {
        const child = new FakeChild()
        children.push(child)
        return child
      },
      clock,
      readPreferences: () => stored,
      writePreferences: (next: FreefallPreferences) => {
        stored = next
      },
      userEnvironment: async () => ({ PATH: '/usr/bin', HOME: '/Users/a' }),
      availability: () => 'available',
      resolveLaunch: () => ({ program: '/Freefall', args: ['--hosted'] }),
      uiLanguage: () => 'es',
      logStderr: () => {},
      onSnapshot: () => {},
      dataDir: dir,
      now: () => clock.now()
    })

    await service.setEnabled(true)
    children[0]?.emitStdout(statusLine(['Anthropic']))
    expect(service.ghostStatus()).toMatchObject({
      encendido: true,
      listo: true,
      modo: 'en segundo plano',
      permisosQueFaltan: [],
      fase: 'ready',
      destinatariosSinAceptar: []
    })

    const refused = await service.ghostAsk('abre Notas', 'claude')
    expect(refused.quePaso).toBe('Ghost no acepta órdenes de fuera; actívalo en Ajustes')
    expect(refused.estado).toBe('no acepta')
    expect(children[0]?.stdinWrites.some((line) => line.includes('"type":"ask"'))).toBe(false)

    service.updateSettings({ acceptRemoteOrders: true })
    const pending = service.ghostAsk('abre Notas', 'claude')
    const askLine = children[0]?.stdinWrites.find((line) => line.includes('"type":"ask"'))
    expect(askLine).toContain('"origin":"remote"')
    expect(askLine).toContain('"caller":"claude"')
    expect(askLine).toContain('"hold":false')
    children[0]?.emitStdout(
      `${JSON.stringify({
        type: 'remoteResult',
        outcome: 'done',
        corrected: 'abre Notas',
        summary: 'Hecho.',
        elapsedMs: 40
      })}\n`
    )
    await expect(pending).resolves.toMatchObject({
      quePaso: 'Hecho.',
      textoCorregido: 'abre Notas',
      estado: 'terminó',
      tardoMs: 40
    })

    const held = service.ghostAsk('borra el archivo', 'grok')
    const holdLine = children[0]?.stdinWrites.findLast((line) => line.includes('"type":"ask"'))
    expect(holdLine).toContain('"hold":true')
    expect(holdLine).not.toContain('apps')
    children[0]?.emitStdout(
      `${JSON.stringify({
        type: 'remoteResult',
        outcome: 'waiting',
        corrected: 'borra el archivo',
        summary: 'esperando a Dani',
        elapsedMs: 3
      })}\n`
    )
    await expect(held).resolves.toMatchObject({
      quePaso: 'esperando a Dani',
      estado: 'esperando a Dani'
    })

    const rows = (await readFile(join(dir, 'ordenes.jsonl'), 'utf8'))
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line) as Record<string, unknown>)
    expect(rows.map((row) => Object.keys(row).toSorted())).toEqual([
      ['at', 'caller', 'elapsedMs', 'result', 'text'],
      ['at', 'caller', 'elapsedMs', 'result', 'text'],
      ['at', 'caller', 'elapsedMs', 'result', 'text']
    ])
    expect(rows.map((row) => row.result)).toEqual(['no acepta', 'terminó', 'esperando a Dani'])
    expect(service.ghostComoVa().estado).toBe('esperando a Dani')

    expect(service.ghostParar().estado).toBe('parado')
    const slow = service.ghostAsk('mira la hora', 'claude')
    clock.advance(120_000)
    await expect(slow).resolves.toMatchObject({
      estado: 'falló',
      quePaso: 'Ghost se quedó parado sin avanzar.',
      tardoMs: 120_000
    })
    await rm(dir, { recursive: true, force: true })
  })

  it('returns a detached order at once, reports the step, then stops it', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'ghost-detach-'))
    const mail: string[] = []
    const harness = remoteHarness(dir, (text) => mail.push(text))
    await harness.service.setEnabled(true)
    harness.children[0]?.emitStdout(statusLine(['Anthropic']))

    const got = harness.service.ghostEncargar('abre Notas', 'claude')
    expect(got).toMatchObject({ estado: 'recibido', avance: 0, quePaso: 'Recibido.' })
    expect(got.id).toMatch(/^ord_/)
    expect(mail).toEqual([])

    const stoppedEarly = harness.service.ghostParar(got.id)
    expect(stoppedEarly.estado).toBe('parado')
    await settle()
    expect(harness.children[0]?.stdinWrites.some((line) => line.includes('"type":"ask"'))).toBe(
      false
    )
    expect(mail).toEqual([expect.stringContaining('paró')])

    const next = harness.service.ghostEncargar('mira la hora', 'claude')
    expect(next.estado).toBe('recibido')
    await settle()
    expect(harness.service.ghostComoVa(next.id)).toMatchObject({
      estado: 'trabajando',
      avance: 10,
      paso: 'Trabajando.'
    })
    harness.children[0]?.emitStdout(
      `${JSON.stringify({ type: 'remoteStep', text: 'Pulsa', index: 1 })}\n`
    )
    const going = harness.service.ghostComoVa()
    expect(going).toMatchObject({ id: next.id, avance: 18, paso: 'Pulsa', estado: 'trabajando' })
    expect(going.avance).toBeLessThan(100)

    const stopped = harness.service.ghostParar()
    expect(stopped).toMatchObject({ id: next.id, estado: 'parado', quePaso: 'Parado.' })
    expect(harness.children[0]?.stdinWrites.some((line) => line.includes('"type":"stop"'))).toBe(
      true
    )
    expect(mail.filter((line) => line.includes('paró'))).toHaveLength(2)
    await rm(dir, { recursive: true, force: true })
  })

  it('refuses a second order while one is open and tells Dani when it waits', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'ghost-one-'))
    const mail: string[] = []
    const dani: string[] = []
    const harness = remoteHarness(
      dir,
      (text) => mail.push(text),
      (text) => dani.push(text)
    )
    await harness.service.setEnabled(true)
    harness.children[0]?.emitStdout(statusLine(['Anthropic']))

    const first = harness.service.ghostEncargar('borra el archivo', 'grok')
    await settle()
    const ask = harness.children[0]?.stdinWrites.find((line) => line.includes('"type":"ask"'))
    expect(ask).toContain('"hold":true')
    const second = harness.service.ghostEncargar('abre Notas', 'claude')
    expect(second.quePaso).toBe('Ghost ya está en una orden: trabajando en: «borra el archivo».')
    expect(second.id).toBe(first.id)
    expect(second.avance).toBe(10)

    harness.children[0]?.emitStdout(
      `${JSON.stringify({
        type: 'remoteResult',
        outcome: 'waiting',
        corrected: 'borra el archivo',
        summary: 'esperando a Dani',
        elapsedMs: 4
      })}\n`
    )
    expect(harness.service.ghostComoVa(first.id).estado).toBe('esperando a Dani')
    expect(dani).toHaveLength(1)
    expect(mail.some((line) => line.includes('espera a Dani'))).toBe(true)
    expect(harness.service.ghostEncargar('abre Notas', 'grok').quePaso).toBe(
      'Ghost ya está en una orden: esperando que Dani diga sí a: «borra el archivo».'
    )
    await rm(dir, { recursive: true, force: true })
  })

  it('reaches 100 only when the order finishes, and a restart closes a leftover', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'ghost-done-'))
    const mail: string[] = []
    const harness = remoteHarness(dir, (text) => mail.push(text))
    await harness.service.setEnabled(true)
    harness.children[0]?.emitStdout(statusLine(['Anthropic']))

    const order = harness.service.ghostEncargar('abre Notas', 'claude')
    await settle()
    harness.children[0]?.emitStdout(
      `${JSON.stringify({
        type: 'remoteResult',
        outcome: 'done',
        corrected: 'abre Notas',
        summary: 'Hecho.',
        elapsedMs: 12
      })}\n`
    )
    expect(harness.service.ghostComoVa(order.id)).toMatchObject({
      estado: 'terminó',
      avance: 100,
      resumen: 'Hecho.'
    })
    expect(mail.some((line) => line.includes('terminó'))).toBe(true)

    const again = remoteHarness(dir, () => mail.push('otra'))
    expect(again.service.ghostComoVa(order.id).estado).toBe('terminó')
    expect(mail.filter((line) => line === 'otra')).toEqual([])

    const open = harness.service.ghostEncargar('mira la hora', 'claude')
    await settle()
    expect(harness.service.ghostComoVa(open.id).estado).toBe('trabajando')
    const restarted = remoteHarness(dir, (text) => mail.push(text))
    expect(restarted.service.ghostComoVa(open.id)).toMatchObject({
      estado: 'falló',
      resumen: 'Se cortó al reiniciar.'
    })
    expect(restarted.service.ghostComoVa(open.id).avance).toBeLessThan(100)
    expect(mail.some((line) => line.includes('Se cortó al reiniciar.'))).toBe(true)
    await rm(dir, { recursive: true, force: true })
  })

  it('names an empty failure instead of a bare no', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'ghost-empty-'))
    const harness = remoteHarness(dir)
    await harness.service.setEnabled(true)
    harness.children[0]?.emitStdout(statusLine(['Anthropic']))

    const failed = harness.service.ghostEncargar('abre Notas', 'claude')
    await settle()
    harness.children[0]?.emitStdout(
      `${JSON.stringify({
        type: 'remoteResult',
        outcome: 'failed',
        corrected: 'abre Notas',
        summary: '',
        elapsedMs: 12
      })}\n`
    )
    expect(harness.service.ghostComoVa(failed.id)).toMatchObject({
      estado: 'falló',
      resumen: 'Ghost no dijo por qué.'
    })

    const done = harness.service.ghostEncargar('mira la hora', 'claude')
    await settle()
    harness.children[0]?.emitStdout(
      `${JSON.stringify({
        type: 'remoteResult',
        outcome: 'done',
        corrected: 'mira la hora',
        summary: '',
        elapsedMs: 8
      })}\n`
    )
    expect(harness.service.ghostComoVa(done.id)).toMatchObject({
      estado: 'terminó',
      resumen: 'Hecho.'
    })
    await rm(dir, { recursive: true, force: true })
  })

  it('shows a waited order in the list, and stop still reaches Ghost when the list is empty', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'ghost-ask-list-'))
    const harness = remoteHarness(dir)
    await harness.service.setEnabled(true)
    harness.children[0]?.emitStdout(statusLine(['Anthropic']))

    const free = harness.service.ghostParar()
    expect(free.quePaso).toBe('Ghost estaba libre.')
    expect(harness.children[0]?.stdinWrites.some((line) => line.includes('"type":"stop"'))).toBe(
      true
    )

    const pending = harness.service.ghostAsk(
      'En la nota "Compras" escribe una lista de la compra',
      'claude'
    )
    await settle()
    expect(harness.service.ghostComoVa()).toMatchObject({
      estado: 'trabajando',
      quePaso: 'Trabajando.'
    })
    harness.children[0]?.emitStdout(
      `${JSON.stringify({
        type: 'remoteResult',
        outcome: 'waiting',
        corrected: 'En la nota "Compras" escribe una lista de la compra',
        summary: 'esperando a Dani',
        elapsedMs: 2
      })}\n`
    )
    await expect(pending).resolves.toMatchObject({ estado: 'esperando a Dani' })
    expect(harness.service.ghostComoVa().estado).toBe('esperando a Dani')
    await rm(dir, { recursive: true, force: true })
  })

  it('drops a wait after five minutes and a silent order after two, then takes another', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'ghost-stall-'))
    const harness = remoteHarness(dir)
    await harness.service.setEnabled(true)
    harness.children[0]?.emitStdout(statusLine(['Anthropic']))

    const waiting = harness.service.ghostEncargar('borra el archivo', 'grok')
    await settle()
    harness.children[0]?.emitStdout(
      `${JSON.stringify({
        type: 'remoteResult',
        outcome: 'waiting',
        corrected: 'borra el archivo',
        summary: 'esperando a Dani',
        elapsedMs: 1
      })}\n`
    )
    harness.clock.advance(299_000)
    expect(harness.service.ghostComoVa(waiting.id).estado).toBe('esperando a Dani')
    harness.clock.advance(1_000)
    expect(harness.service.ghostComoVa(waiting.id)).toMatchObject({
      estado: 'falló',
      resumen: 'Dani no contestó a tiempo.'
    })
    expect(harness.children[0]?.stdinWrites.some((line) => line.includes('"type":"stop"'))).toBe(
      true
    )

    const quiet = harness.service.ghostEncargar('mira la hora', 'claude')
    expect(quiet.estado).toBe('recibido')
    await settle()
    harness.clock.advance(60_000)
    harness.children[0]?.emitStdout(
      `${JSON.stringify({ type: 'remoteStep', text: 'Mira', index: 1 })}\n`
    )
    harness.clock.advance(119_000)
    expect(harness.service.ghostComoVa(quiet.id).estado).toBe('trabajando')
    harness.clock.advance(1_000)
    expect(harness.service.ghostComoVa(quiet.id)).toMatchObject({
      estado: 'falló',
      resumen: 'Ghost se quedó parado sin avanzar.'
    })
    const again = harness.service.ghostEncargar('abre Notas', 'claude')
    expect(again.estado).toBe('recibido')
    expect(again.quePaso).not.toContain('ya está')
    await rm(dir, { recursive: true, force: true })
  })

  it('accepts Anthropic for the default Ghost setup and says who is still missing', async () => {
    const { service, children } = harness()
    await service.setEnabled(true)
    expect(service.snapshot().requiredRecipients).toEqual(['Anthropic'])
    expect(service.snapshot().preferences.acceptedRecipients).toEqual([])
    const blocked = statusLine(['Anthropic']).replace('"phase":"ready"', '"phase":"needs-consent"')
    children[0]?.emitStdout(blocked)
    expect(service.ghostStatus()).toMatchObject({
      encendido: true,
      listo: false,
      fase: 'needs-consent',
      destinatariosSinAceptar: ['Anthropic']
    })
    expect(service.acceptRecipients(['Anthropic']).accepted).toBe(true)
    expect(service.snapshot().preferences.acceptedRecipients).toEqual(['Anthropic'])
    expect(service.ghostStatus().destinatariosSinAceptar).toEqual([])
  })
})

function remoteHarness(
  dir: string,
  tell?: (text: string) => void,
  notify?: (text: string) => void
): {
  service: ReturnType<typeof createFreefallService>
  children: FakeChild[]
  clock: ReturnType<typeof manualClock>
} {
  let stored: unknown = { acceptedRecipients: ['Anthropic'], acceptRemoteOrders: true }
  const children: FakeChild[] = []
  const clock = manualClock()
  const service = createFreefallService({
    spawn: () => {
      const child = new FakeChild()
      children.push(child)
      return child
    },
    clock,
    readPreferences: () => stored,
    writePreferences: (next: FreefallPreferences) => {
      stored = next
    },
    userEnvironment: async () => ({ PATH: '/usr/bin', HOME: '/Users/a' }),
    availability: () => 'available',
    resolveLaunch: () => ({ program: '/Freefall', args: ['--hosted'] }),
    uiLanguage: () => 'es',
    logStderr: () => {},
    onSnapshot: () => {},
    dataDir: dir,
    now: () => clock.now(),
    tellCaller: tell ? (_caller, text) => tell(text) : undefined,
    notifyDani: notify
  })
  return { service, children, clock }
}

function harness(): {
  service: ReturnType<typeof createFreefallService>
  children: FakeChild[]
  logs: string[]
} {
  let stored: unknown = { acceptedRecipients: [] }
  const children: FakeChild[] = []
  const logs: string[] = []
  const service = createFreefallService({
    spawn: () => {
      const child = new FakeChild()
      children.push(child)
      return child
    },
    clock: manualClock(),
    readPreferences: () => stored,
    writePreferences: (next: FreefallPreferences) => {
      stored = next
    },
    userEnvironment: async () => ({ PATH: '/usr/bin', HOME: '/Users/a' }),
    availability: () => 'available',
    resolveLaunch: () => ({ program: '/Freefall', args: ['--hosted'] }),
    uiLanguage: () => 'es',
    logStderr: (text) => logs.push(text),
    onSnapshot: () => {}
  })
  return { service, children, logs }
}
