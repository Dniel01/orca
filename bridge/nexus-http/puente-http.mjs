// Puente HTTP -> stdio para el conector NeXus Orca (MCP).
// Escucha solo en 127.0.0.1; Tailscale Funnel lo publica por HTTPS.
// La copia que corre está en ~/.local/share/nexus-orca-http/, al lado de aviso-grok.mjs.
// Grok sigue con su llave. Claude, en /claude/mcp, entra con un código de este Mac.
//   Grok:   ~/.config/nexus-grok/http-key, en la ruta (/mcp/<llave>) o en "Authorization: Bearer <llave>".
//   Claude: ~/.config/nexus-claude/http-key, solo en "Authorization: Bearer <llave>" contra /mcp.
//   Claude app: /claude/mcp, con el OAuth de claude-oauth.mjs. Sin token, 401.
import http from 'node:http'
import { spawn } from 'node:child_process'
import { randomUUID, timingSafeEqual } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { watchReplies } from './aviso-grok.mjs'
import { createClaudeOAuth } from './claude-oauth.mjs'

const PORT = Number(process.env.NEXUS_HTTP_PORT || 8790)
const KEY = readFileSync(`${homedir()}/.config/nexus-grok/http-key`, 'utf8').trim()
const LAUNCHER = `${homedir()}/.local/bin/nexus-orca-mcp`
const CLAUDE_REPO = `${homedir()}/Danny-002/Dev/corner-ghost-claude`
const IDLE_MS = 30 * 60 * 1000
const CALL_MS = 120 * 1000
const CLAUDE_FILE = `${homedir()}/.config/nexus-claude/http-key`
const CLAUDE_KEY = existsSync(CLAUDE_FILE) ? readFileSync(CLAUDE_FILE, 'utf8').trim() : null
if (KEY.length < 32 || (CLAUDE_KEY !== null && CLAUDE_KEY.length < 32)) {
  throw new Error('llave demasiado corta')
}

const sessions = new Map()
const log = (...a) => console.log(new Date().toISOString(), ...a)

let codeDialog = null
function notifyMac(code) {
  if (!/^\d{6}$/.test(code)) {
    return
  }
  // A notification sent from this background agent can be dropped by macOS,
  // so the code also comes up as a dialog in front, which stays until OK.
  // An older code's dialog is closed first.
  if (codeDialog) {
    try {
      codeDialog.kill()
    } catch {}
    codeDialog = null
  }
  const scripts = [
    `display notification "Código ${code}" with title "Ghost"`,
    `activate
display dialog "Claude quiere manejar Ghost en tu Mac." & return & return & "Código: ${code}" & return & return & "Caduca en 5 minutos." with title "Ghost" buttons {"OK"} default button 1 giving up after 300`
  ]
  for (const [i, script] of scripts.entries()) {
    const child = spawn('/usr/bin/osascript', ['-e', script], {
      detached: true,
      stdio: ['ignore', 'ignore', 'pipe']
    })
    child.stderr.on('data', (d) => log('aviso del código falló', String(d).trim()))
    child.on('error', (e) => log('aviso del código falló', e.message))
    if (i === 1) {
      codeDialog = child
      child.on('exit', () => {
        if (codeDialog === child) {
          codeDialog = null
        }
      })
    }
    child.unref()
  }
  log('código pedido para Claude: aviso enviado')
}

const oauth = createClaudeOAuth({ notify: notifyMac })

function same(a, b) {
  const x = Buffer.from(a),
    y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}

function clientOf(req, url) {
  const m = url.pathname.match(/^\/mcp\/([^/]+)\/?$/)
  if (m) {
    return same(m[1], KEY) ? 'grok' : null
  }
  const h = req.headers.authorization || ''
  if (url.pathname.replace(/\/$/, '') !== '/mcp' || !/^bearer /i.test(h)) {
    return null
  }
  const token = h.slice(7).trim()
  if (same(token, KEY)) {
    return 'grok'
  }
  if (CLAUDE_KEY && same(token, CLAUDE_KEY)) {
    return 'claude'
  }
  return null
}

function newSession(client) {
  const id = randomUUID()
  const child = spawn(LAUNCHER, [], {
    cwd: homedir(),
    // Claude's door runs the connector from the branch that has Ghost's tools.
    // Grok's door keeps the usual copy, so nothing changes for Grok.
    env:
      client === 'claude'
        ? {
            ...process.env,
            NEXUS_MCP_CLIENT: client,
            NEXUS_ORCA_REPO: CLAUDE_REPO
          }
        : { ...process.env, NEXUS_MCP_CLIENT: client },
    stdio: ['pipe', 'pipe', 'pipe']
  })
  const s = {
    id,
    client,
    child,
    pending: new Map(),
    buf: '',
    last: Date.now()
  }
  child.stdout.setEncoding('utf8')
  child.stdout.on('data', (d) => {
    s.buf += d
    let i
    while ((i = s.buf.indexOf('\n')) >= 0) {
      const line = s.buf.slice(0, i).trim()
      s.buf = s.buf.slice(i + 1)
      if (!line) {
        continue
      }
      let msg
      try {
        msg = JSON.parse(line)
      } catch {
        continue
      }
      if (msg.id !== undefined && s.pending.has(msg.id)) {
        s.pending.get(msg.id)(msg)
        s.pending.delete(msg.id)
      }
    }
  })
  child.stderr.on('data', (d) => log('[mcp]', id.slice(0, 8), String(d).trim().slice(0, 300)))
  child.on('exit', (c) => {
    log('sesión terminada', id.slice(0, 8), c)
    for (const r of s.pending.values()) {
      r(null)
    }
    sessions.delete(id)
  })
  sessions.set(id, s)
  log('sesión nueva', client, id.slice(0, 8))
  return s
}

function send(s, msg) {
  s.last = Date.now()
  s.child.stdin.write(`${JSON.stringify(msg)}\n`)
  if (msg.id === undefined || msg.method === undefined) {
    return Promise.resolve(undefined)
  }
  return new Promise((res) => {
    const t = setTimeout(() => {
      s.pending.delete(msg.id)
      res({
        jsonrpc: '2.0',
        id: msg.id,
        error: { code: -32001, message: 'NeXus tardó demasiado en contestar' }
      })
    }, CALL_MS)
    s.pending.set(msg.id, (r) => {
      clearTimeout(t)
      res(
        r ?? {
          jsonrpc: '2.0',
          id: msg.id,
          error: { code: -32002, message: 'el conector se cerró' }
        }
      )
    })
  })
}

setInterval(() => {
  for (const s of sessions.values()) {
    if (Date.now() - s.last > IDLE_MS) {
      s.child.kill()
    }
  }
}, 60_000).unref()

function reply(res, code, body, headers = {}) {
  res.writeHead(code, { 'content-type': 'application/json', ...headers })
  res.end(body === undefined ? '' : JSON.stringify(body))
}

async function serveMcp(req, res, client) {
  const sid = req.headers['mcp-session-id']
  const found = sid ? sessions.get(sid) : undefined
  const own = found?.client === client ? found : undefined
  if (req.method === 'DELETE') {
    if (own) {
      own.child.kill()
    }
    return reply(res, 200, {})
  }
  if (req.method === 'GET') {
    return reply(res, 405, { error: 'sin flujo de servidor' }, { allow: 'POST, DELETE' })
  }
  if (req.method !== 'POST') {
    return reply(res, 405, { error: 'método no permitido' })
  }
  let raw = ''
  for await (const c of req) {
    raw += c
    if (raw.length > 5e6) {
      return reply(res, 413, { error: 'demasiado grande' })
    }
  }
  let body
  try {
    body = JSON.parse(raw)
  } catch {
    return reply(res, 400, {
      jsonrpc: '2.0',
      id: null,
      error: { code: -32700, message: 'JSON no válido' }
    })
  }
  const msgs = Array.isArray(body) ? body : [body]
  const isInit = msgs.some((m) => m && m.method === 'initialize')
  let s = own
  if (!s) {
    if (!isInit) {
      return reply(res, sid ? 404 : 400, {
        jsonrpc: '2.0',
        id: null,
        error: {
          code: -32000,
          message: sid ? 'sesión caducada, vuelve a iniciar' : 'falta la sesión'
        }
      })
    }
    s = newSession(client)
  }
  const out = (await Promise.all(msgs.map((m) => send(s, m)))).filter(Boolean)
  const headers = { 'mcp-session-id': s.id }
  if (out.length === 0) {
    return reply(res, 202, undefined, headers)
  }
  return reply(res, 200, Array.isArray(body) ? out : out[0], headers)
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x')
  if (url.pathname === '/salud') {
    return reply(res, 200, { ok: true })
  }
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'access-control-allow-origin': '*',
      'access-control-allow-methods': 'POST, GET, DELETE, OPTIONS',
      'access-control-allow-headers': '*',
      'access-control-expose-headers': 'mcp-session-id, WWW-Authenticate'
    })
    return res.end()
  }
  try {
    if (await oauth.handle(req, res, url)) {
      return
    }
  } catch (error) {
    log('oauth', error instanceof Error ? error.message : 'error')
    if (!res.headersSent) {
      return reply(res, 400, { error: 'invalid_request' })
    }
    return
  }
  if (url.pathname.startsWith('/.well-known/')) {
    return reply(res, 404, { error: 'sin OAuth: la llave va en la dirección' })
  }
  const path = url.pathname.replace(/\/$/, '')
  if (path === '/claude/mcp') {
    if (!oauth.authorized(req)) {
      log('rechazado', req.method, '/claude/mcp', req.headers['user-agent'] || '')
      return oauth.challenge(req, res)
    }
    return serveMcp(req, res, 'claude')
  }
  const client = clientOf(req, url)
  if (!client) {
    log(
      'rechazado',
      req.method,
      url.pathname.replace(/^(\/mcp\/).+/, '$1<llave mal>'),
      req.headers['user-agent'] || ''
    )
    return reply(res, 401, { error: 'no autorizado' })
  }
  return serveMcp(req, res, client)
})

server.listen(PORT, '127.0.0.1', () => log(`puente NeXus escuchando en 127.0.0.1:${PORT}`))
watchReplies(log)
