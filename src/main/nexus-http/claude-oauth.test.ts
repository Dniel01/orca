import { createHash, randomBytes } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import {
  CLAUDE_CALLBACK,
  createClaudeOAuth,
  redirectAllowed,
  type ClaudeOAuthRequest,
  type ClaudeOAuthResponse
} from '../../../bridge/nexus-http/claude-oauth.mjs'

const ORIGIN = 'https://mac-mini-de-estarlin.taila1df25.ts.net'
const RESOURCE = `${ORIGIN}/claude/mcp`

function memoryStore(): {
  read(): Record<string, unknown>
  write(data: Record<string, unknown>): void
} {
  let data: Record<string, unknown> = {
    clients: {},
    pending: {},
    codes: {},
    access: {},
    refresh: {}
  }
  return {
    read: () => data,
    write: (next) => {
      data = next
    }
  }
}

function fakeRes(): ClaudeOAuthResponse & {
  status: number
  headers: Record<string, string>
  body: string
} {
  const res = {
    status: 0,
    headers: {} as Record<string, string>,
    body: '',
    writeHead(status: number, headers: Record<string, string>) {
      res.status = status
      res.headers = headers
    },
    end(body?: string) {
      res.body = body ?? ''
    }
  }
  return res
}

function req(
  method: string,
  bodyText?: string,
  headers?: Record<string, string>
): ClaudeOAuthRequest {
  return { method, bodyText, headers }
}

describe('claude oauth', () => {
  it('rejects a stranger and points at the resource metadata', () => {
    const oauth = createClaudeOAuth({ store: memoryStore(), origin: ORIGIN })
    const res = fakeRes()
    oauth.challenge(req('POST'), res)
    expect(res.status).toBe(401)
    expect(res.headers['WWW-Authenticate']).toBe(
      `Bearer resource_metadata="${ORIGIN}/.well-known/oauth-protected-resource/claude/mcp"`
    )
    expect(oauth.authorized(req('GET'))).toBe(false)
  })

  it('publishes the resource and the authorization server', async () => {
    const oauth = createClaudeOAuth({ store: memoryStore(), origin: ORIGIN })
    const resource = fakeRes()
    await oauth.handle(
      req('GET'),
      resource,
      new URL(`${ORIGIN}/.well-known/oauth-protected-resource/claude/mcp`)
    )
    expect(JSON.parse(resource.body)).toMatchObject({
      resource: RESOURCE,
      authorization_servers: [ORIGIN]
    })
    const auth = fakeRes()
    await oauth.handle(
      req('GET'),
      auth,
      new URL(`${ORIGIN}/.well-known/oauth-authorization-server`)
    )
    const meta = JSON.parse(auth.body) as Record<string, unknown>
    expect(meta.registration_endpoint).toBe(`${ORIGIN}/register`)
    expect(meta.code_challenge_methods_supported).toEqual(['S256'])
    expect(meta.token_endpoint_auth_methods_supported).toContain('none')
  })

  it('registers Claude and rejects any other redirect', async () => {
    const oauth = createClaudeOAuth({ store: memoryStore(), origin: ORIGIN })
    expect(redirectAllowed(CLAUDE_CALLBACK)).toBe(true)
    expect(redirectAllowed('http://localhost:3456/cb')).toBe(true)
    expect(redirectAllowed('http://127.0.0.1:9/cb')).toBe(true)
    expect(redirectAllowed('https://localhost/cb')).toBe(false)
    expect(redirectAllowed('http://evil.example/cb')).toBe(false)
    expect(redirectAllowed('http://user:pw@127.0.0.1/cb')).toBe(false)

    const bad = fakeRes()
    await oauth.handle(
      req('POST', JSON.stringify({ redirect_uris: ['https://evil.example/steal'] }), {
        'content-type': 'application/json'
      }),
      bad,
      new URL(`${ORIGIN}/register`)
    )
    expect(bad.status).toBe(400)
    expect(JSON.parse(bad.body).error).toBe('invalid_redirect_uri')

    const ok = fakeRes()
    await oauth.handle(
      req('POST', JSON.stringify({ redirect_uris: [CLAUDE_CALLBACK] }), {
        'content-type': 'application/json'
      }),
      ok,
      new URL(`${ORIGIN}/register`)
    )
    expect(ok.status).toBe(201)
    expect(typeof JSON.parse(ok.body).client_id).toBe('string')
  })

  it('rejects a bad PKCE check and locks the code after five misses', async () => {
    const store = memoryStore()
    let now = 1_700_000_000_000
    let code = ''
    const oauth = createClaudeOAuth({
      store,
      origin: ORIGIN,
      now: () => now,
      notify: (next) => {
        code = next
      }
    })
    const clientId = await register(oauth)
    const verifier = randomBytes(32).toString('base64url')
    const challenge = createHash('sha256').update(verifier).digest('base64url')
    const page = await authorize(oauth, clientId, challenge)
    expect(code).toMatch(/^\d{6}$/)
    const granted = fakeRes()
    await oauth.handle(
      req('POST', new URLSearchParams({ ticket: ticketOf(page.body), codigo: code }).toString()),
      granted,
      new URL(`${ORIGIN}/authorize`)
    )
    const authCode = new URL(granted.headers.location ?? '').searchParams.get('code') ?? ''
    const wrong = fakeRes()
    await oauth.handle(
      req(
        'POST',
        new URLSearchParams({
          grant_type: 'authorization_code',
          code: authCode,
          code_verifier: 'not-the-verifier-not-the-verifier-not-the-verifier',
          client_id: clientId,
          redirect_uri: CLAUDE_CALLBACK
        }).toString(),
        { 'content-type': 'application/x-www-form-urlencoded' }
      ),
      wrong,
      new URL(`${ORIGIN}/token`)
    )
    expect(JSON.parse(wrong.body).error).toBe('invalid_grant')

    const lockedPage = await authorize(oauth, clientId, challenge)
    const ticket = ticketOf(lockedPage.body)
    const miss = code === '000000' ? '111111' : '000000'
    for (let attempt = 1; attempt <= 5; attempt += 1) {
      const res = fakeRes()
      await oauth.handle(
        req('POST', new URLSearchParams({ ticket, codigo: miss }).toString()),
        res,
        new URL(`${ORIGIN}/authorize`)
      )
      if (attempt < 5) {
        expect(res.status).toBe(401)
      } else {
        expect(res.body).toContain('Demasiados intentos')
      }
    }
    const blocked = fakeRes()
    await oauth.handle(
      req('POST', new URLSearchParams({ ticket, codigo: code }).toString()),
      blocked,
      new URL(`${ORIGIN}/authorize`)
    )
    expect(blocked.status).not.toBe(302)
    expect(blocked.body).toContain('Demasiados intentos')
  })

  it('rotates the refresh token and rejects a used or expired one', async () => {
    const store = memoryStore()
    let now = 1_700_000_000_000
    let code = ''
    const oauth = createClaudeOAuth({
      store,
      origin: ORIGIN,
      now: () => now,
      notify: (next) => {
        code = next
      }
    })
    const clientId = await register(oauth)
    const verifier = randomBytes(32).toString('base64url')
    const challenge = createHash('sha256').update(verifier).digest('base64url')
    const page = await authorize(oauth, clientId, challenge)
    const granted = fakeRes()
    await oauth.handle(
      req('POST', new URLSearchParams({ ticket: ticketOf(page.body), codigo: code }).toString()),
      granted,
      new URL(`${ORIGIN}/authorize`)
    )
    expect(granted.status).toBe(302)
    const authCode = new URL(granted.headers.location ?? '').searchParams.get('code') ?? ''
    const first = fakeRes()
    await oauth.handle(
      req(
        'POST',
        new URLSearchParams({
          grant_type: 'authorization_code',
          code: authCode,
          code_verifier: verifier,
          client_id: clientId,
          redirect_uri: CLAUDE_CALLBACK
        }).toString(),
        { 'content-type': 'application/x-www-form-urlencoded' }
      ),
      first,
      new URL(`${ORIGIN}/token`)
    )
    const tokens = JSON.parse(first.body) as { access_token: string; refresh_token: string }
    expect(
      oauth.authorized(req('GET', undefined, { authorization: `Bearer ${tokens.access_token}` }))
    ).toBe(true)

    const rotated = fakeRes()
    await oauth.handle(
      req(
        'POST',
        new URLSearchParams({
          grant_type: 'refresh_token',
          refresh_token: tokens.refresh_token
        }).toString(),
        { 'content-type': 'application/x-www-form-urlencoded' }
      ),
      rotated,
      new URL(`${ORIGIN}/token`)
    )
    const next = JSON.parse(rotated.body) as { refresh_token: string }
    expect(next.refresh_token).not.toBe(tokens.refresh_token)

    const reused = fakeRes()
    await oauth.handle(
      req(
        'POST',
        new URLSearchParams({
          grant_type: 'refresh_token',
          refresh_token: tokens.refresh_token
        }).toString(),
        { 'content-type': 'application/x-www-form-urlencoded' }
      ),
      reused,
      new URL(`${ORIGIN}/token`)
    )
    expect(JSON.parse(reused.body).error).toBe('invalid_grant')

    now += 31 * 24 * 60 * 60 * 1000
    const expired = fakeRes()
    await oauth.handle(
      req(
        'POST',
        new URLSearchParams({
          grant_type: 'refresh_token',
          refresh_token: next.refresh_token
        }).toString(),
        { 'content-type': 'application/x-www-form-urlencoded' }
      ),
      expired,
      new URL(`${ORIGIN}/token`)
    )
    expect(JSON.parse(expired.body).error).toBe('invalid_grant')
  })
})

async function register(oauth: ReturnType<typeof createClaudeOAuth>): Promise<string> {
  const res = fakeRes()
  await oauth.handle(
    req('POST', JSON.stringify({ redirect_uris: [CLAUDE_CALLBACK] }), {
      'content-type': 'application/json'
    }),
    res,
    new URL(`${ORIGIN}/register`)
  )
  return JSON.parse(res.body).client_id as string
}

async function authorize(
  oauth: ReturnType<typeof createClaudeOAuth>,
  clientId: string,
  challenge: string
): Promise<{ body: string }> {
  const res = fakeRes()
  const url = new URL(`${ORIGIN}/authorize`)
  url.searchParams.set('response_type', 'code')
  url.searchParams.set('client_id', clientId)
  url.searchParams.set('redirect_uri', CLAUDE_CALLBACK)
  url.searchParams.set('code_challenge', challenge)
  url.searchParams.set('code_challenge_method', 'S256')
  url.searchParams.set('state', 'abc')
  await oauth.handle(req('GET'), res, url)
  expect(res.status).toBe(200)
  expect(res.body).toContain('Claude quiere manejar Ghost en tu Mac')
  return res
}

function ticketOf(html: string): string {
  const ticket = /name="ticket" value="([^"]+)"/.exec(html)?.[1]
  if (!ticket) {
    throw new Error('missing ticket')
  }
  return ticket
}
