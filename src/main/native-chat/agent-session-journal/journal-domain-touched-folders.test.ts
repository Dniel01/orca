import { expect, it } from 'vitest'
import Database from '../../sqlite/sync-database'
import { migrateJournalDomainSchema } from './journal-domain-schema'
import { JournalSqlScope } from './journal-sql-scope'
import { writeJournalDomainCurrentItem } from './journal-domain-current-item'
import { runJournalTransaction } from './database/journal-database'
import { readJournalDomainTouchedFolders } from './journal-domain-touched-folders'

const target = { sessionId: 'chat', epoch: 'epoch' }

function touched(commands: readonly string[], folders: readonly string[]): string[] {
  const db = new Database(':memory:')
  migrateJournalDomainSchema(db)
  db.prepare(`INSERT INTO journal_chat_state(session_id,workspace_id,epoch,last_sequence,highest_fence)
    VALUES('chat','workspace','epoch',?,1)`).run(commands.length + 1)
  runJournalTransaction(db, () => {
    for (const [index, command] of commands.entries()) {
      writeJournalDomainCurrentItem(db, target, {
        item: {
          itemId: `tool-${index}`,
          revision: 1,
          sequence: index + 1,
          observedAt: index + 1,
          body: { kind: 'tool-call', name: 'Bash', input: { command }, state: 'completed' }
        },
        hidden: false,
        ownerFence: 1
      })
    }
  })
  return readJournalDomainTouchedFolders(new JournalSqlScope(db, 'chat', 'epoch'), folders)
    .map((index) => folders[index])
    .sort()
}

it('names the folders a chat worked in, and no sibling that only starts the same', () => {
  expect(
    touched(
      ['cat /dev/app-old/a.ts', 'ls "/dev/my site"', String.raw`cd /dev/two\ words && ls`],
      ['/dev/app', '/dev/app-old', '/dev/my site', '/dev/two words', '/dev/none']
    )
  ).toEqual(['/dev/app-old', '/dev/my site', '/dev/two words'])
})
