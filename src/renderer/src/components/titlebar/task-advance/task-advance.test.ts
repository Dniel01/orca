import { describe, expect, it } from 'vitest'
import {
  lastTodoWriteTasks,
  latestTodoTasksFromJournalRecords,
  selectTaskAdvance,
  type TaskAdvanceEntry
} from './task-advance'

function entry(paneKey: string, extra: Partial<TaskAdvanceEntry> = {}): TaskAdvanceEntry {
  return {
    paneKey,
    state: 'working',
    prompt: '',
    worktreeId: paneKey,
    tabId: paneKey,
    ...extra
  }
}

const names = new Map<string, string>([
  ['a', 'Alfa'],
  ['b', 'Beta'],
  ['c', 'Cero']
])

describe('selectTaskAdvance', () => {
  it('hides when nothing is working', () => {
    expect(
      selectTaskAdvance({
        entries: [entry('a', { state: 'done' }), entry('b', { state: 'waiting' })],
        names,
        lists: new Map(),
        labels: new Map(),
        colors: new Map()
      })
    ).toBeNull()
  })

  it('treats an empty step list as 0 steps, not 100 and not NaN', () => {
    const model = selectTaskAdvance({
      entries: [entry('a'), entry('b', { state: 'done' })],
      names,
      lists: new Map([['a', []]]),
      labels: new Map([['a', 'Claude']]),
      colors: new Map()
    })
    expect(model).toEqual({
      percent: null,
      runningCount: 1,
      tasks: [
        expect.objectContaining({
          paneKey: 'a',
          name: 'Alfa',
          percent: null,
          hasSteps: false,
          completed: 0,
          total: 0,
          currentStep: null
        })
      ]
    })
    expect(model?.percent).not.toBeNaN()
  })

  it('reports 100 when every step is completed', () => {
    const model = selectTaskAdvance({
      entries: [entry('a')],
      names,
      lists: new Map([
        [
          'a',
          [
            { content: 'Uno', status: 'completed' },
            { content: 'Dos', status: 'completed' }
          ]
        ]
      ]),
      labels: new Map([['a', 'Claude']]),
      colors: new Map()
    })
    expect(model?.percent).toBe(100)
    expect(model?.tasks[0]).toMatchObject({
      hasSteps: true,
      percent: 100,
      completed: 2,
      total: 2,
      currentStep: null
    })
  })

  it('averages several working sessions and still counts one with no step list', () => {
    const model = selectTaskAdvance({
      entries: [entry('a'), entry('b'), entry('c')],
      names,
      lists: new Map([
        [
          'a',
          [
            { content: 'Hecho', status: 'completed' },
            { content: 'Ahora', status: 'in_progress', activeForm: 'Escribiendo' }
          ]
        ],
        [
          'b',
          [
            { content: 'Uno', status: 'completed' },
            { content: 'Dos', status: 'completed' }
          ]
        ]
      ]),
      labels: new Map([
        ['a', 'Claude'],
        ['b', 'Codex'],
        ['c', 'Orca']
      ]),
      colors: new Map([['a', '#b3dbf4']])
    })
    expect(model?.runningCount).toBe(3)
    expect(model?.percent).toBe(75)
    expect(model?.tasks.find((task) => task.paneKey === 'a')).toMatchObject({
      percent: 50,
      hasSteps: true,
      currentStep: 'Escribiendo',
      completed: 1,
      total: 2,
      color: '#b3dbf4'
    })
    expect(model?.tasks.find((task) => task.paneKey === 'c')).toMatchObject({
      percent: null,
      hasSteps: false,
      completed: 0,
      total: 0
    })
  })

  it('leaves a session without a step list out of the average', () => {
    const model = selectTaskAdvance({
      entries: [entry('a'), entry('b')],
      names,
      lists: new Map<string, null>([['b', null]]),
      labels: new Map(),
      colors: new Map()
    })
    expect(model?.runningCount).toBe(2)
    expect(model?.percent).toBeNull()
    expect(model?.tasks.every((task) => task.hasSteps === false)).toBe(true)
  })

  it('does not let 0 steps pull a finished list off 100', () => {
    const model = selectTaskAdvance({
      entries: [entry('a'), entry('c')],
      names,
      lists: new Map<string, { content: string; status: 'completed' }[] | []>([
        ['a', [{ content: 'Listo', status: 'completed' }]],
        ['c', []]
      ]),
      labels: new Map(),
      colors: new Map()
    })
    expect(model?.percent).toBe(100)
    expect(model?.runningCount).toBe(2)
  })

  it('counts skipped steps in the total and uses the first in-progress step', () => {
    const model = selectTaskAdvance({
      entries: [entry('a')],
      names,
      lists: new Map([
        [
          'a',
          [
            { content: 'Hecho', status: 'completed' },
            { content: 'Salto', status: 'skipped' },
            { content: 'Primero', status: 'in_progress' },
            { content: 'Segundo', status: 'in_progress', activeForm: 'No este' }
          ]
        ]
      ]),
      labels: new Map(),
      colors: new Map()
    })
    expect(model?.tasks[0]).toMatchObject({
      percent: 25,
      completed: 1,
      total: 4,
      currentStep: 'Primero'
    })
  })
})

describe('lastTodoWriteTasks', () => {
  it('keeps the newest todowrite and ignores plans, failures, and an empty call still running', () => {
    const tasks = lastTodoWriteTasks([
      { name: 'todowrite', input: { todos: [{ content: 'Viejo', status: 'completed' }] } },
      { name: 'update_plan', input: { plan: [{ step: 'Plan', status: 'completed' }] } },
      {
        name: 'todowrite',
        state: 'failed',
        input: { todos: [{ content: 'Roto', status: 'completed' }] }
      },
      { name: 'todowrite', state: 'running', input: { todos: [] } },
      {
        name: 'TodoWrite',
        input: {
          todos: [
            { content: 'Uno', status: 'completed' },
            { content: 'Dos', status: 'pending' }
          ]
        }
      }
    ])
    expect(tasks?.map((task) => task.content)).toEqual(['Uno', 'Dos'])
  })

  it('returns an empty list for a finished todowrite with 0 steps, and null when there is none', () => {
    expect(
      lastTodoWriteTasks([{ name: 'todowrite', state: 'completed', input: { todos: [] } }])
    ).toEqual([])
    expect(lastTodoWriteTasks([{ name: 'Bash', input: { command: 'ls' } }])).toBeNull()
  })
})

describe('latestTodoTasksFromJournalRecords', () => {
  it('uses the newest root todowrite even when the records are out of order', () => {
    const tasks = latestTodoTasksFromJournalRecords([
      {
        sequence: 4,
        name: 'todowrite',
        input: { todos: [{ content: 'Nuevo', status: 'in_progress', activeForm: 'Escribiendo' }] }
      },
      {
        sequence: 1,
        name: 'todowrite',
        input: { todos: [{ content: 'Viejo', status: 'completed' }] }
      },
      {
        sequence: 5,
        root: false,
        name: 'todowrite',
        input: { todos: [{ content: 'Del subagente', status: 'completed' }] }
      },
      {
        sequence: 3,
        name: 'update_plan',
        input: { plan: [{ step: 'Plan', status: 'completed' }] }
      },
      {
        sequence: 2,
        name: 'todowrite',
        state: 'failed',
        input: { todos: [{ content: 'Roto', status: 'completed' }] }
      }
    ])
    expect(tasks).toEqual([{ content: 'Nuevo', status: 'in_progress', activeForm: 'Escribiendo' }])
  })

  it('keeps the previous list when the newest todowrite is still running with no steps', () => {
    expect(
      latestTodoTasksFromJournalRecords([
        {
          sequence: 1,
          name: 'todowrite',
          input: { todos: [{ content: 'Queda', status: 'pending' }] }
        },
        { sequence: 2, sequenceIndex: 1, name: 'todowrite', state: 'running', input: { todos: [] } }
      ])?.map((task) => task.content)
    ).toEqual(['Queda'])
  })

  it('returns null when the session has no step list', () => {
    expect(
      latestTodoTasksFromJournalRecords([
        { sequence: 1, name: 'Bash', input: { command: 'ls' } },
        {
          sequence: 2,
          root: false,
          name: 'todowrite',
          input: { todos: [{ content: 'No', status: 'pending' }] }
        }
      ])
    ).toBeNull()
  })
})
