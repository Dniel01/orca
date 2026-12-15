import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it, vi } from 'vitest'
import type { BotUpdateParams } from '../../shared/rpc-contract/bots-params'
import { getRuntimeMetadataPath } from '../../shared/remote-runtime/bootstrap/runtime-bootstrap'
import { BOTS_LAUNCH_NEW_CHATS_ONLY_RUNTIME_CAPABILITY } from '../../shared/bot-runtime-capabilities'
import { runCliMain } from '../cli-main'

it('changes only the requested launch choices and preserves them when an edit is refused', async () => {
  const profile = await mkdtemp(join(tmpdir(), 'orca-bot-set-'))
  const windows = process.platform === 'win32'
  const endpoint = windows
    ? `\\\\.\\pipe\\orca-bot-set-${randomUUID()}`
    : join(profile, 'runtime.sock')
  const runtimeId = 'bot-set-test-runtime'
  const bot = {
    id: 'bot:fixture',
    name: 'Fixture bot',
    agent: 'pi',
    launch: { model: 'fixture/old-model', options: { effort: 'low' } }
  }
  let updateRefused = false
  let openChats: BotUpdateParams['openChats']
  let capabilities: string[] = [BOTS_LAUNCH_NEW_CHATS_ONLY_RUNTIME_CAPABILITY]
  const server = createServer((socket) => {
    socket.setEncoding('utf8')
    let input = ''
    const answer = (line: string) => {
      const request: { id: string; method: string; params?: BotUpdateParams } = JSON.parse(line)
      const meta = { id: request.id, _meta: { runtimeId } }
      if (request.method === 'bots.list') {
        socket.write(`${JSON.stringify({ ...meta, ok: true, result: { bots: [bot] } })}\n`)
        return
      }
      if (request.method === 'status.get') {
        const result = { runtimeId, capabilities }
        socket.write(`${JSON.stringify({ ...meta, ok: true, result })}\n`)
        return
      }
      if (request.method === 'agentSession.modelCatalog') {
        const row = (id: string, levels: string[]) => ({
          id,
          label: id,
          isDefault: false,
          efforts: levels.map((value) => ({ value, label: value }))
        })
        const models = [
          row('fixture/old-model', ['low', 'high']),
          row('fixture/new-model', ['low', 'high']),
          row('fixture/no-effort', [])
        ]
        const result = { origin: 'probe', models }
        socket.write(`${JSON.stringify({ ...meta, ok: true, result })}\n`)
        return
      }
      openChats = request.params?.openChats
      const launch = request.params?.updates.launch
      if (
        request.method === 'bots.update' &&
        request.params?.botId === bot.id &&
        launch &&
        !updateRefused
      ) {
        Object.assign(bot, { launch })
        socket.write(`${JSON.stringify({ ...meta, ok: true, result: { bot } })}\n`)
        return
      }
      const error = { code: 'internal_error', message: 'Fixture host refused the update' }
      socket.write(`${JSON.stringify({ ...meta, ok: false, error })}\n`)
    }
    // A host check and the call it guards share one connection.
    socket.on('data', (chunk: string) => {
      input += chunk
      const lines = input.split('\n')
      input = lines.pop() ?? ''
      lines.forEach(answer)
    })
  })
  const originalExitCode = process.exitCode
  const output = vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.stubEnv('ORCA_USER_DATA_PATH', profile)
  vi.stubEnv('ORCA_SESSION_TOOL_TOKEN', undefined)
  vi.stubEnv('ORCA_TERMINAL_HANDLE', undefined)
  try {
    server.listen(endpoint)
    await once(server, 'listening')
    await writeFile(
      getRuntimeMetadataPath(profile),
      JSON.stringify({
        runtimeId,
        pid: process.pid,
        authToken: 'fixture',
        startedAt: 1,
        transports: [{ kind: windows ? 'named-pipe' : 'unix', endpoint }]
      }),
      { mode: 0o600 }
    )

    const set = async (...args: string[]) => {
      process.exitCode = undefined
      await runCliMain(
        ['bot', 'set', '--bot', bot.name, '--environment', 'local', '--json', ...args],
        profile
      )
      return JSON.parse(output.mock.lastCall![0])
    }

    await set('--model', 'fixture/new-model')
    expect(bot.launch).toEqual({ model: 'fixture/new-model', options: { effort: 'low' } })
    await set('--effort', 'high')
    expect(bot.launch).toEqual({ model: 'fixture/new-model', options: { effort: 'high' } })

    expect(openChats).toBe('keep')
    const refused = (message: string) => ({
      ok: false,
      error: { message: expect.stringContaining(message) }
    })
    expect(await set('--effort', 'max')).toMatchObject(refused('Use one of: low, high'))
    expect(await set('--model', 'fixture/no-effort')).toMatchObject(refused('does not support'))
    capabilities = []
    expect(await set('--effort', 'low')).toMatchObject(refused('open chats'))
    capabilities = [BOTS_LAUNCH_NEW_CHATS_ONLY_RUNTIME_CAPABILITY]
    expect(bot.launch).toEqual({ model: 'fixture/new-model', options: { effort: 'high' } })
    await set('--effort', 'default')
    expect(bot.launch).toEqual({ model: 'fixture/new-model' })
    await set('--effort', 'high')

    expect(await set()).toMatchObject({ ok: false, error: { code: 'invalid_argument' } })
    expect(await set('--model', 'bare-model')).toMatchObject({
      ok: false,
      error: { code: 'invalid_argument', message: expect.stringContaining('provider/id') }
    })
    for (const blank of ['', ' ']) {
      const invalidChoice = { ok: false, error: { code: 'invalid_argument' } }
      expect(await set('--model', blank, '--effort', 'medium')).toMatchObject(invalidChoice)
      expect(await set('--model', 'fixture/other-model', '--effort', blank)).toMatchObject(
        invalidChoice
      )
    }
    updateRefused = true
    expect(await set('--effort', 'low')).toMatchObject({
      ok: false,
      error: { message: 'Fixture host refused the update' }
    })
    expect(bot.launch).toEqual({ model: 'fixture/new-model', options: { effort: 'high' } })
  } finally {
    process.exitCode = originalExitCode
    output.mockRestore()
    vi.unstubAllEnvs()
    await new Promise<void>((resolve) => server.close(() => resolve()))
    await rm(profile, { recursive: true })
  }
})
