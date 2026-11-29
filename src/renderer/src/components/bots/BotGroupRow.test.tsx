// @vitest-environment happy-dom

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { TooltipProvider } from '@/components/ui/tooltip'
import type { Bot } from '../../../../shared/bot-types'
import type { BotGroup } from '../../../../shared/bots/bot-group'
import type { FolderWorkspace } from '../../../../shared/folder-workspaces/folder-workspace-types'
import type * as BotHostsModule from '@/lib/bot-hosts'
import { BotGroupRow } from './BotGroupRow'

const openBotGroup = vi.fn(() => Promise.resolve())

vi.mock('@/lib/bot-group-catalog', () => ({
  openBotGroup: (...args: unknown[]) => openBotGroup(...args)
}))

vi.mock('@/lib/bot-hosts', async (importOriginal) => {
  const actual = await importOriginal<typeof BotHostsModule>()
  return { ...actual, callBotRpc: vi.fn() }
})

vi.mock('@/store', () => ({
  useAppStore: (selector: (state: { agentStatusByPaneKey: Map<string, unknown> }) => unknown) =>
    selector({ agentStatusByPaneKey: new Map() })
}))

const home: FolderWorkspace = {
  id: 'fw-group',
  name: 'Group',
  isUnread: false,
  lastActivityAt: 0
}

const members: Bot[] = [
  {
    id: 'b1',
    name: 'One',
    hostId: 'local',
    folder: 'b1',
    folderWorkspaceId: 'fw-b1',
    agent: 'claude',
    paused: false,
    notifications: { needsPermission: true, taskComplete: true, couldNotFinish: true },
    members: [],
    slack: null,
    linear: null,
    github: null,
    chatSessionId: 'c1',
    createdAt: 1,
    updatedAt: 1
  },
  {
    id: 'b2',
    name: 'Two',
    hostId: 'local',
    folder: 'b2',
    folderWorkspaceId: 'fw-b2',
    agent: 'claude',
    paused: false,
    notifications: { needsPermission: true, taskComplete: true, couldNotFinish: true },
    members: [],
    slack: null,
    linear: null,
    github: null,
    chatSessionId: 'c2',
    createdAt: 1,
    updatedAt: 1
  }
]

const group: BotGroup = {
  id: 'g1',
  hostId: 'local',
  name: 'Pair',
  revision: 1,
  folder: 'g1',
  folderWorkspaceId: 'fw-group',
  createdAt: 1,
  members: [
    { botId: 'b1', sessionId: 's1' },
    { botId: 'b2', sessionId: 's2' }
  ],
  replyMode: { kind: 'mentions' },
  threads: []
}

afterEach(() => {
  cleanup()
  openBotGroup.mockClear()
})

function mountRow(overrides?: { onEnter?: () => void; onOpen?: () => void }): void {
  render(
    <TooltipProvider>
      <BotGroupRow
        group={group}
        home={home}
        members={members}
        isActive={false}
        onOpen={overrides?.onOpen ?? (() => {})}
        onEnter={overrides?.onEnter ?? (() => {})}
        onManageMembers={() => {}}
        onDelete={() => {}}
      />
    </TooltipProvider>
  )
}

it('enters the group from the row body without opening the room', () => {
  const onEnter = vi.fn()
  const onOpen = vi.fn()
  mountRow({ onEnter, onOpen })
  fireEvent.click(screen.getByLabelText('Enter Pair'))
  expect(onEnter).toHaveBeenCalledTimes(1)
  expect(openBotGroup).not.toHaveBeenCalled()
  expect(onOpen).not.toHaveBeenCalled()
})

it('opens the room from Roundtable without entering', () => {
  const onEnter = vi.fn()
  const onOpen = vi.fn()
  mountRow({ onEnter, onOpen })
  fireEvent.click(screen.getByRole('button', { name: 'Roundtable' }))
  expect(onEnter).not.toHaveBeenCalled()
  expect(openBotGroup).toHaveBeenCalledWith(group)
})
