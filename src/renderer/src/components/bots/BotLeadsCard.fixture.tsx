import { defineFixture } from '../../component-fixtures/component-fixture'
import { stubBots } from '../../component-fixtures/fixture-bots'
import { makeFolderWorkspace } from '@/store/folder-workspaces/folder-workspace.test-fixture'
import { mascotAvatar } from '../../../../shared/bot-avatar'
import type { Bot } from '../../../../shared/bot-types'
import type { BotSidebarListBy } from '../../../../shared/bots/bot-folder'
import { DEFAULT_BOT_SIDEBAR_VIEW } from '../../../../shared/bots/bot-sidebar-view'
import { ConfirmationDialogProvider } from '../dismiss/confirmation/confirmation-dialog'
import { closeBotLeadDialog, openBotLeadDialog } from './bot-lead-dialog-open'
import { SidebarBotsSection } from './SidebarBotsSection'

function makeBot(
  id: string,
  name: string,
  mascot: Parameters<typeof mascotAvatar>[0],
  extra: Partial<Bot> = {}
): Bot {
  return {
    id,
    name,
    hostId: 'local',
    folder: id,
    folderWorkspaceId: `fw-${id}`,
    agent: 'claude',
    avatar: mascotAvatar(mascot),
    paused: false,
    notifications: { needsPermission: true, taskComplete: true, couldNotFinish: true },
    members: [],
    slack: null,
    linear: null,
    github: null,
    chatSessionId: 'home',
    createdAt: 1,
    updatedAt: 1,
    ...extra
  }
}

const BOTS = [
  makeBot('ada', 'Ada', 'B1', { teamLead: true, teamArea: 'Coding' }),
  makeBot('vera', 'Vera', 'J1', { teamLead: true, teamArea: 'Sport and health research' }),
  makeBot('milo', 'Milo', 'Q1', { teamLead: true, teamArea: 'Social', hiddenInLeads: true }),
  makeBot('builder', 'Builder', 'F1', { teamLeadId: 'ada' }),
  makeBot('tester', 'Tester', 'M1', { teamLeadId: 'ada' }),
  makeBot('nutri', 'Nutrition', 'D1', { teamLeadId: 'vera' }),
  makeBot('coach', 'Coach', 'H1'),
  makeBot('video', 'Video editor', 'H2')
]

const key = (id: string): string => `local/${id}`

function listed(
  listBy: BotSidebarListBy,
  dialogFor?: string,
  interact?: (frame: HTMLElement) => Promise<void>
) {
  return defineFixture({
    interact,
    width: dialogFor ? 460 : 280,
    store: {
      botSidebarView: { ...DEFAULT_BOT_SIDEBAR_VIEW, listBy },
      pinnedBotIds: ['builder', 'tester', 'coach', 'video', 'nutri'].map(key),
      botFolders: [
        {
          id: 'f1',
          name: 'Coding',
          botIds: ['builder', 'tester', 'ada'].map(key),
          conversationIds: []
        },
        {
          id: 'f2',
          name: 'Sport & health',
          botIds: ['nutri', 'vera', 'coach'].map(key),
          conversationIds: []
        },
        { id: 'f3', name: 'Media', botIds: ['milo', 'video'].map(key), conversationIds: [] }
      ],
      folderWorkspaces: BOTS.map((bot) =>
        makeFolderWorkspace({
          id: bot.folderWorkspaceId,
          projectGroupId: 'bots',
          name: bot.name,
          folderPath: `/home/me/.orca/bots/${bot.id}`
        })
      )
    },
    setup: () => {
      stubBots(BOTS)
      closeBotLeadDialog()
      if (dialogFor) {
        openBotLeadDialog({ id: dialogFor, hostId: 'local' })
      }
    },
    render: () => (
      <ConfirmationDialogProvider>
        <div className="flex min-h-160 flex-col bg-worktree-sidebar py-2 text-sidebar-foreground">
          <SidebarBotsSection onOpenBot={() => {}} />
        </div>
      </ConfirmationDialogProvider>
    )
  })
}

/** The leads on top, then every other bot. */
export const overBots = listed('bots')

/** The leads on top of the owner's groups, each group naming its lead. */
export const overFolders = listed('folders')

/** Naming a bot: its group gives the area and the team. */
export const naming = listed('folders', 'video')

/** A lead's area and team. */
export const editing = listed('folders', 'ada')

/** An open group, its bots under its name. */
export const openFolder = listed('folders', undefined, async (frame) => {
  frame.querySelectorAll<HTMLElement>('[data-bot-folder]')[0]?.click()
})

/** The header's Sort, open. */
export const sorting = listed('folders', undefined, async (frame) => {
  frame
    .querySelector<HTMLElement>('[data-bot-sidebar-sort]')
    ?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }))
  await new Promise((resolve) => setTimeout(resolve, 300))
})
