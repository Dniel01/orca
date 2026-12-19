import { expect, it } from 'vitest'
import Database from '../../sqlite/sync-database'
import { JOURNAL_DOMAIN_SCHEMA_001 } from './database/journal-domain-schema-001'
import { readJournalLatestTodoTasks } from './journal-latest-todo'
import { JournalSqlScope } from './journal-sql-scope'

function chat() {
  const db = new Database(':memory:')
  db.exec(JOURNAL_DOMAIN_SCHEMA_001)
  const insert = db.prepare(`INSERT INTO journal_items(
      session_id, epoch, item_id, ordinal, revision, sequence, sequence_index, owner_fence,
      root, kind, payload_json
    ) VALUES('chat','epoch',?,?,1,?,0,1,?,?,?)`)
  return { db, scope: new JournalSqlScope(db, 'chat', 'epoch'), insert }
}

function tool(name: string, input: unknown, state: string) {
  return JSON.stringify({
    itemId: name,
    revision: 1,
    sequence: 0,
    observedAt: 0,
    body: { kind: 'tool-call', name, input, state }
  })
}

it('reads the latest root todowrite and does not reread a chat whose head has not moved', () => {
  const { db, scope, insert } = chat()
  try {
    insert.run('bash', 1, 1, 1, 'tool-call', tool('Bash', { command: 'ls' }, 'completed'))
    insert.run(
      'old',
      2,
      2,
      1,
      'tool-call',
      tool('todowrite', { todos: [{ content: 'Viejo', status: 'completed' }] }, 'completed')
    )
    insert.run(
      'child',
      3,
      3,
      0,
      'tool-call',
      tool('todowrite', { todos: [{ content: 'Subagente', status: 'completed' }] }, 'completed')
    )
    const first = readJournalLatestTodoTasks(scope, 0, 3)
    expect(first?.map((task) => task.content)).toEqual(['Viejo'])
    expect(readJournalLatestTodoTasks(scope, 0, 3)).toBe(first)

    insert.run(
      'plan',
      4,
      4,
      1,
      'tool-call',
      tool('update_plan', { plan: [{ step: 'Plan', status: 'completed' }] }, 'completed')
    )
    insert.run('empty', 5, 5, 1, 'tool-call', tool('todowrite', { todos: [] }, 'running'))
    const kept = readJournalLatestTodoTasks(scope, 0, 5)
    expect(kept).toBe(first)

    insert.run(
      'new',
      6,
      6,
      1,
      'tool-call',
      tool(
        'TodoWrite',
        {
          todos: [
            { content: 'Uno', status: 'completed' },
            { content: 'Dos', status: 'in_progress', activeForm: 'Escribiendo' }
          ]
        },
        'completed'
      )
    )
    expect(readJournalLatestTodoTasks(scope, 0, 6)).toEqual([
      { content: 'Uno', status: 'completed' },
      { content: 'Dos', status: 'in_progress', activeForm: 'Escribiendo' }
    ])
  } finally {
    db.close()
  }
})

it('keeps paging past a screen of later tool calls to the latest list', () => {
  const { db, scope, insert } = chat()
  try {
    insert.run(
      'todo',
      1,
      1,
      1,
      'tool-call',
      tool('todowrite', { todos: [{ content: 'Lejos', status: 'pending' }] }, 'completed')
    )
    for (let sequence = 2; sequence <= 10; sequence += 1) {
      insert.run(
        `bash-${sequence}`,
        sequence,
        sequence,
        1,
        'tool-call',
        tool('Bash', { command: 'ls' }, 'completed')
      )
    }
    expect(readJournalLatestTodoTasks(scope, 0, 10)?.map((task) => task.content)).toEqual(['Lejos'])
  } finally {
    db.close()
  }
})

it('ignores steps from before a cleared context and a failed rewrite', () => {
  const { db, scope, insert } = chat()
  try {
    insert.run(
      'old',
      2,
      2,
      1,
      'tool-call',
      tool('todowrite', { todos: [{ content: 'Antes', status: 'completed' }] }, 'completed')
    )
    expect(readJournalLatestTodoTasks(scope, 3, 2)).toBeNull()
    insert.run(
      'after',
      4,
      4,
      1,
      'tool-call',
      tool('todowrite', { todos: [{ content: 'Después', status: 'pending' }] }, 'completed')
    )
    insert.run(
      'broken',
      5,
      5,
      1,
      'tool-call',
      tool('todowrite', { todos: [{ content: 'Roto', status: 'completed' }] }, 'failed')
    )
    expect(readJournalLatestTodoTasks(scope, 3, 5)?.map((task) => task.content)).toEqual([
      'Después'
    ])
  } finally {
    db.close()
  }
})
