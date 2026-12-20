// OAuth 2.1 mínimo para que la app de Claude entre a Ghost. Solo se guardan hashes.
import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto'
import { mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname } from 'node:path'

export const CLAUDE_OAUTH_FILE = `${homedir()}/.config/nexus-grok/claude-oauth.json`
export const CLAUDE_CALLBACK = 'https://claude.ai/api/mcp/auth_callback'
const PUBLIC_FALLBACK = 'https://mac-mini-de-estarlin.taila1df25.ts.net'
const ACCESS_MS = 60 * 60 * 1000
const REFRESH_MS = 30 * 24 * 60 * 60 * 1000
const CODE_MS = 5 * 60 * 1000
const MAX_TRIES = 5

const empty = () => ({ clients: {}, pending: {}, codes: {}, access: {}, refresh: {} })

export function redirectAllowed(uri) {
  if (uri === CLAUDE_CALLBACK) {
    return true
  }
  let url
  try {
    url = new URL(uri)
  } catch {
    return false
  }
  if (url.protocol !== 'http:' || url.username || url.password) {
    return false
  }
  return url.hostname === 'localhost' || url.hostname === '127.0.0.1'
}

function sha(value) {
  return createHash('sha256').update(value).digest('hex')
}

function sameHash(left, right) {
  const a = Buffer.from(left)
  const b = Buffer.from(right)
  return a.length === b.length && timingSafeEqual(a, b)
}

function s256(verifier) {
  return createHash('sha256').update(verifier).digest('base64url')
}

function fileStore(file) {
  return {
    read() {
      try {
        const parsed = JSON.parse(readFileSync(file, 'utf8'))
        return parsed && typeof parsed === 'object' ? { ...empty(), ...parsed } : empty()
      } catch {
        return empty()
      }
    },
    write(data) {
      mkdirSync(dirname(file), { recursive: true })
      const tmp = `${file}.tmp`
      writeFileSync(tmp, JSON.stringify(data), { mode: 0o600 })
      renameSync(tmp, file)
    }
  }
}

export function revokeClaudeOauth(file = CLAUDE_OAUTH_FILE) {
  try {
    unlinkSync(file)
  } catch {
    // Already gone: the next use asks for a code again.
  }
}

/**
 * @param {{ file?: string, store?: { read(): object, write(data: object): void }, now?: () => number, notify?: (code: string) => void, origin?: string }} [options]
 */
export function createClaudeOAuth(options = {}) {
  const store = options.store ?? fileStore(options.file ?? CLAUDE_OAUTH_FILE)
  const now = options.now ?? Date.now
  const notify = options.notify ?? (() => {})
  let chain = Promise.resolve()
  const locked = (fn) => {
    const run = chain.then(fn, fn)
    chain = run.then(
      () => {},
      () => {}
    )
    return run
  }

  function originOf(req) {
    if (options.origin) {
      return options.origin.replace(/\/$/, '')
    }
    const host = header(req, 'x-forwarded-host') || header(req, 'host') || ''
    const name = host.split(',')[0].trim()
    const proto = (header(req, 'x-forwarded-proto') || 'https').split(',')[0].trim() || 'https'
    if (
      !name ||
      name.startsWith('127.') ||
      name.startsWith('localhost') ||
      name.startsWith('[::1]')
    ) {
      return PUBLIC_FALLBACK
    }
    return `${proto}://${name}`
  }

  function resourceOf(req) {
    return `${originOf(req)}/claude/mcp`
  }

  function metadata(req, res, url) {
    const origin = originOf(req)
    const path = url.pathname.replace(/\/$/, '')
    if (path === '/.well-known/oauth-protected-resource/claude/mcp') {
      return json(res, 200, {
        resource: `${origin}/claude/mcp`,
        authorization_servers: [origin],
        bearer_methods_supported: ['header']
      })
    }
    if (path === '/.well-known/oauth-authorization-server') {
      return json(res, 200, {
        issuer: origin,
        authorization_endpoint: `${origin}/authorize`,
        token_endpoint: `${origin}/token`,
        registration_endpoint: `${origin}/register`,
        response_types_supported: ['code'],
        grant_types_supported: ['authorization_code', 'refresh_token'],
        code_challenge_methods_supported: ['S256'],
        token_endpoint_auth_methods_supported: ['none']
      })
    }
    return false
  }

  async function handle(req, res, url) {
    if (metadata(req, res, url)) {
      return true
    }
    const path = url.pathname.replace(/\/$/, '')
    if (path === '/register' && req.method === 'POST') {
      await register(req, res)
      return true
    }
    if (path === '/authorize' && (req.method === 'GET' || req.method === 'POST')) {
      await authorize(req, res, url)
      return true
    }
    if (path === '/token' && req.method === 'POST') {
      await token(req, res)
      return true
    }
    return false
  }

  function challenge(req, res) {
    const origin = originOf(req)
    const pointer = `${origin}/.well-known/oauth-protected-resource/claude/mcp`
    res.writeHead(401, {
      'content-type': 'application/json',
      'WWW-Authenticate': `Bearer resource_metadata="${pointer}"`,
      'access-control-expose-headers': 'WWW-Authenticate'
    })
    res.end(JSON.stringify({ error: 'unauthorized' }))
  }

  function authorized(req) {
    const token = bearer(req)
    if (!token) {
      return false
    }
    const row = store.read().access?.[sha(token)]
    return Boolean(row && row.expiresAt > now())
  }

  async function register(req, res) {
    const raw = await readBody(req)
    let body
    try {
      body = JSON.parse(raw)
    } catch {
      return json(res, 400, { error: 'invalid_client_metadata' })
    }
    const uris = Array.isArray(body.redirect_uris) ? body.redirect_uris.map(String) : []
    if (uris.length === 0 || uris.some((uri) => !redirectAllowed(uri))) {
      return json(res, 400, { error: 'invalid_redirect_uri' })
    }
    await locked(() => {
      const data = store.read()
      const clientId = randomBytes(16).toString('base64url')
      data.clients[clientId] = { redirectUris: uris, at: now() }
      store.write(data)
      json(res, 201, {
        client_id: clientId,
        client_id_issued_at: Math.floor(now() / 1000),
        redirect_uris: uris,
        token_endpoint_auth_method: 'none',
        grant_types: ['authorization_code', 'refresh_token'],
        response_types: ['code']
      })
    })
  }

  async function authorize(req, res, url) {
    if (req.method === 'GET') {
      return showAuthorize(req, res, url)
    }
    const fields = new URLSearchParams(await readBody(req))
    await locked(() => submitCode(res, fields.get('ticket') ?? '', fields.get('codigo') ?? ''))
  }

  function showAuthorize(req, res, url) {
    const clientId = url.searchParams.get('client_id') ?? ''
    const redirectUri = url.searchParams.get('redirect_uri') ?? ''
    const challenge = url.searchParams.get('code_challenge') ?? ''
    const method = url.searchParams.get('code_challenge_method') ?? ''
    const data = store.read()
    const client = data.clients[clientId]
    if (
      url.searchParams.get('response_type') !== 'code' ||
      !client ||
      !client.redirectUris.includes(redirectUri) ||
      !redirectAllowed(redirectUri) ||
      method !== 'S256' ||
      challenge.length < 43
    ) {
      return html(
        res,
        400,
        '<p>Esa petición no vale. Claude tiene que pedir el acceso otra vez.</p>'
      )
    }
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0')
    const ticket = randomBytes(16).toString('hex')
    data.pending[ticket] = {
      codeHash: sha(code),
      attempts: 0,
      locked: false,
      expiresAt: now() + CODE_MS,
      clientId,
      redirectUri,
      challenge,
      state: url.searchParams.get('state') ?? '',
      resource: url.searchParams.get('resource') || resourceOf(req)
    }
    store.write(data)
    try {
      notify(code)
    } catch {
      // The page still asks for the code. The notification is a convenience.
    }
    return html(
      res,
      200,
      `<p style="letter-spacing:.08em;font-size:12px;margin:0 0 12px">GHOST</p>
       <h1 style="font-size:28px;font-weight:600;margin:0 0 12px">Claude quiere manejar Ghost en tu Mac</h1>
       <p style="margin:0 0 20px">Mira la notificación de este Mac y escribe el código de 6 cifras. Caduca en 5 minutos.</p>
       <form method="post" action="/authorize">
         <input type="hidden" name="ticket" value="${ticket}">
         <input name="codigo" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required style="font-size:24px;padding:8px 12px;width:8ch">
         <button type="submit" style="margin-left:8px;font-size:16px;padding:8px 14px">Permitir</button>
       </form>`
    )
  }

  function submitCode(res, ticket, codigo) {
    const data = store.read()
    const pending = data.pending[ticket]
    if (!pending) {
      return html(res, 400, '<p>Ese intento ya no vale. Pide el acceso otra vez.</p>')
    }
    if (pending.locked || pending.expiresAt <= now()) {
      delete data.pending[ticket]
      store.write(data)
      return html(
        res,
        400,
        `<p>${pending.expiresAt <= now() ? 'Ese código caducó.' : 'Demasiados intentos.'} Pide el acceso otra vez.</p>`
      )
    }
    const given = codigo.replace(/\s/g, '')
    if (!sameHash(sha(given), pending.codeHash)) {
      pending.attempts += 1
      if (pending.attempts >= MAX_TRIES) {
        pending.locked = true
      }
      store.write(data)
      if (pending.locked) {
        return html(res, 400, '<p>Demasiados intentos. Pide el acceso otra vez.</p>')
      }
      return html(
        res,
        401,
        `<p>Ese código no es. Quedan ${MAX_TRIES - pending.attempts} intentos.</p>
         <form method="post" action="/authorize">
           <input type="hidden" name="ticket" value="${ticket}">
           <input name="codigo" inputmode="numeric" maxlength="6" required>
           <button type="submit">Permitir</button>
         </form>`
      )
    }
    delete data.pending[ticket]
    const raw = randomBytes(32).toString('base64url')
    data.codes[sha(raw)] = {
      clientId: pending.clientId,
      redirectUri: pending.redirectUri,
      challenge: pending.challenge,
      resource: pending.resource,
      expiresAt: now() + CODE_MS
    }
    store.write(data)
    const back = new URL(pending.redirectUri)
    back.searchParams.set('code', raw)
    if (pending.state) {
      back.searchParams.set('state', pending.state)
    }
    res.writeHead(302, { location: back.toString() })
    res.end()
  }

  async function token(req, res) {
    const type = header(req, 'content-type') || ''
    if (!type.includes('application/x-www-form-urlencoded')) {
      return json(res, 400, { error: 'invalid_request' })
    }
    const fields = new URLSearchParams(await readBody(req))
    await locked(() => {
      const data = store.read()
      if (fields.get('grant_type') === 'refresh_token') {
        return refresh(res, data, fields.get('refresh_token') ?? '')
      }
      if (fields.get('grant_type') !== 'authorization_code') {
        return json(res, 400, { error: 'unsupported_grant_type' })
      }
      const raw = fields.get('code') ?? ''
      const verifier = fields.get('code_verifier') ?? ''
      const row = data.codes[sha(raw)]
      if (!row || row.expiresAt <= now() || row.clientId !== fields.get('client_id')) {
        return json(res, 400, { error: 'invalid_grant' })
      }
      if (fields.get('redirect_uri') !== row.redirectUri || !pkce(verifier, row.challenge)) {
        return json(res, 400, { error: 'invalid_grant' })
      }
      delete data.codes[sha(raw)]
      issue(res, data, row.clientId, row.resource)
    })
  }

  function refresh(res, data, raw) {
    const row = raw ? data.refresh[sha(raw)] : undefined
    if (!row || row.expiresAt <= now()) {
      return json(res, 400, { error: 'invalid_grant' })
    }
    delete data.refresh[sha(raw)]
    issue(res, data, row.clientId, row.resource)
  }

  function issue(res, data, clientId, resource) {
    const access = randomBytes(32).toString('base64url')
    const refreshToken = randomBytes(32).toString('base64url')
    data.access[sha(access)] = { clientId, resource, expiresAt: now() + ACCESS_MS }
    data.refresh[sha(refreshToken)] = { clientId, resource, expiresAt: now() + REFRESH_MS }
    store.write(data)
    json(res, 200, {
      access_token: access,
      token_type: 'Bearer',
      expires_in: 3600,
      refresh_token: refreshToken
    })
  }

  return { handle, challenge, authorized, metadata }
}

function pkce(verifier, challenge) {
  if (!/^[\w.-]{43,128}$/.test(verifier)) {
    return false
  }
  const got = Buffer.from(s256(verifier))
  const want = Buffer.from(challenge)
  return got.length === want.length && timingSafeEqual(got, want)
}

function bearer(req) {
  const value = header(req, 'authorization') || ''
  return /^bearer /i.test(value) ? value.slice(7).trim() : ''
}

function header(req, name) {
  const value = req.headers?.[name]
  return Array.isArray(value) ? value[0] : value || ''
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    if (req.bodyText !== undefined) {
      resolve(req.bodyText)
      return
    }
    let raw = ''
    req.on('data', (chunk) => {
      raw += chunk
      if (raw.length > 1_000_000) {
        reject(new Error('too big'))
      }
    })
    req.on('end', () => resolve(raw))
    req.on('error', reject)
  })
}

function json(res, status, body) {
  res.writeHead(status, {
    'content-type': 'application/json',
    'cache-control': 'no-store',
    'access-control-allow-origin': '*'
  })
  res.end(JSON.stringify(body))
  return true
}

function html(res, status, inner) {
  res.writeHead(status, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' })
  res.end(
    `<!doctype html><html lang="es"><meta charset="utf-8"><title>Ghost</title>
     <body style="margin:0;background:#1c1917;color:#fafaf9;font-family:ui-sans-serif,system-ui,sans-serif">
     <main style="max-width:32rem;margin:4rem auto;padding:0 1.5rem">${inner}</main></body></html>`
  )
  return true
}
