import { afterEach, describe, expect, it } from 'vitest'
import type { OrcaSessionId } from '../../shared/agent-session/identity/orca-session-address'
import { formatOrcaSessionAddress } from '../../shared/agent-session/identity/orca-session-address'
import { OrchestrationDb } from '../runtime/orchestration/db/orchestration-db'
import { nexusChatHandedWork, nexusChatWatchesOpenPr } from './nexus-side-chat-keep'

const dbs: OrchestrationDb[] = []
afterEach(() => dbs.splice(0).forEach((db) => db.close()))

// oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test ids only.
const chat = (id: string) => id as OrcaSessionId

function seed(purpose: 'handoff' | 'status', from: string, to: string): OrchestrationDb {
  const db = new OrchestrationDb(':memory:')
  dbs.push(db)
  db.db
    .prepare('INSERT INTO messages (id, from_handle, to_handle, subject) VALUES (?, ?, ?, ?)')
    .run('m1', from, to, 'work')
  db.db
    .prepare(
      'INSERT INTO bot_requests (message_id, root_key, from_bot_id, to_bot_id, purpose, depth, record) VALUES (?, ?, ?, ?, ?, ?, ?)'
    )
    .run('m1', 'r1', 'dev-sr', 'builder', purpose, 0, '{}')
  return db
}

describe('NeXus side chats kept from auto-close', () => {
  const sender = chat('11111111-1111-4111-8111-111111111111')
  const other = chat('22222222-2222-4222-8222-222222222222')

  it('keeps the chat that handed work to another bot, and the one that took it', () => {
    const db = seed('handoff', formatOrcaSessionAddress(sender), formatOrcaSessionAddress(other))
    expect(nexusChatHandedWork(db, [sender])).toBe(true)
    expect(nexusChatHandedWork(db, [other])).toBe(true)
  })

  it('lets a chat with only status mail, or none, close as Orca decides', () => {
    const db = seed('status', formatOrcaSessionAddress(sender), 'bot:builder')
    expect(nexusChatHandedWork(db, [sender])).toBe(false)
    expect(nexusChatHandedWork(null, [sender])).toBe(false)
  })

  it('keeps a chat still watching an open pull request', async () => {
    const watching = async () => ({ prWatchOpenInChats: async () => true })
    const none = async () => ({ prWatchOpenInChats: () => false })
    expect(await nexusChatWatchesOpenPr(watching, 'b', ['c'])).toBe(true)
    expect(await nexusChatWatchesOpenPr(none, 'b', ['c'])).toBe(false)
    expect(await nexusChatWatchesOpenPr(undefined, 'b', ['c'])).toBe(false)
  })
})
