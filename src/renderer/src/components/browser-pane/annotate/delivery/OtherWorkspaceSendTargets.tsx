import React, { useState } from 'react'
import { AgentTypeIcon } from '@/components/agent/icons/agent-type-icon'
import { BotAvatar } from '@/components/bots/BotAvatar'
import {
  deliverNotes,
  sendNotesToTarget,
  type NotesSendDelivery
} from '@/components/editor/review-note-delivery/send-notes-to-target'
import { sendStructuredAgentSessionMessage } from '@/components/native-chat/session/structured/delivery/structured-agent-session-message-sender'
import {
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator
} from '@/components/ui/dropdown-menu'
import { useTranslate } from '@/i18n/use-translate'
import {
  deriveNotesSendAgentTargets,
  type NotesSendAgentTarget
} from '@/lib/agent-session/messaging/notes-send-agent-targets'
import type { ActiveAgentNotesSendResult } from '@/lib/agent-session/messaging/terminal/active-agent-note-send-result'
import { useBots, useBotsEnabled } from '@/lib/bot-catalog'
import { botRefKey, botTarget } from '@/lib/bot-hosts'
import { getStructuredChatTabNames } from '@/runtime/native-chat/naming/structured-chat-name-observation'
import { useAppStore } from '@/store'
import { selectKnownWorktreeById } from '@/store/workspaces/selection/known-worktree-selection'
import type { Bot } from '../../../../../../shared/bot-types'
import { sortBotsBySidebarOrder } from '../../../../../../shared/bots/bot-homes'
import { projectGroupIdFromRepoId } from '../../../../../../shared/folder-workspaces/folder-workspace-worktree'
import { folderWorkspaceKey } from '../../../../../../shared/workspace/identity/workspace-scope'

type BranchTarget = {
  worktreeId: string
  branch: string
  project: string
  target: NotesSendAgentTarget
}

/** The agents that can take a message now in the branches other than this workspace. */
function readBranchTargets(currentWorktreeId: string): BranchTarget[] {
  const state = useAppStore.getState()
  const names = getStructuredChatTabNames()
  const worktreeIds = new Set([
    ...Object.keys(state.tabsByWorktree),
    ...Object.keys(state.unifiedTabsByWorktree)
  ])
  worktreeIds.delete(currentWorktreeId)
  return [...worktreeIds]
    .flatMap((worktreeId) => {
      const worktree = selectKnownWorktreeById(state, worktreeId)
      // Folder workspaces are bots' homes and loose chats, not branches.
      const project = state.repos.find((repo) => repo.id === worktree?.repoId)?.displayName
      if (!worktree || !project || projectGroupIdFromRepoId(worktree.repoId) !== null) {
        return []
      }
      return deriveNotesSendAgentTargets(state, worktreeId, names)
        .filter((target) => target.status === 'eligible')
        .map((target) => ({ worktreeId, branch: worktree.displayName, project, target }))
    })
    .sort((a, b) => a.project.localeCompare(b.project) || a.branch.localeCompare(b.branch))
}

/** A bot hears in its Chat, whether or not this window has that chat open. */
function sendNotesToBot(bot: Bot, sessionId: string, delivery: NotesSendDelivery): void {
  const worktreeId = folderWorkspaceKey(bot.folderWorkspaceId)
  const open = deriveNotesSendAgentTargets(
    useAppStore.getState(),
    worktreeId,
    getStructuredChatTabNames()
  ).find(
    ({ messageTarget }) =>
      messageTarget.kind === 'structured-session' && messageTarget.sessionId === sessionId
  )
  if (open) {
    sendNotesToTarget(worktreeId, open, delivery)
    return
  }
  deliverNotes(delivery, bot.agent, true, async (text): Promise<ActiveAgentNotesSendResult> => {
    const sent = sendStructuredAgentSessionMessage({
      sessionId,
      target: botTarget(bot),
      text: text.trim(),
      callerKeepsText: true
    })
    const outcome = await sent?.outcome
    return outcome === 'recorded'
      ? { status: 'sent' }
      : outcome === 'unconfirmed'
        ? { status: 'unconfirmed', code: 'runtime-unverifiable' }
        : { status: sent ? 'not-writable' : 'not-ready', code: 'session-send-refused' }
  })
}

/** The other bots, and the agents of other branches, a browser note can go to. */
export function OtherWorkspaceSendTargets({
  worktreeId,
  delivery
}: {
  worktreeId: string
  delivery: NotesSendDelivery
}): React.JSX.Element {
  const t = useTranslate()
  const bots = sortBotsBySidebarOrder(useBots(useBotsEnabled())).filter(
    (bot) => bot.chatSessionId && folderWorkspaceKey(bot.folderWorkspaceId) !== worktreeId
  )
  // Read as the menu opens; a pick checks its agent again before sending.
  const [branches] = useState(() => readBranchTargets(worktreeId))
  const disabled = !delivery.prompt.trim()
  return (
    <>
      {bots.length > 0 ? (
        <>
          <DropdownMenuSeparator />
          <DropdownMenuLabel>{t('browser.sendTargets.bots', 'Other bots')}</DropdownMenuLabel>
          {bots.map((bot) => (
            <DropdownMenuItem
              key={botRefKey(bot)}
              disabled={disabled}
              onSelect={() => bot.chatSessionId && sendNotesToBot(bot, bot.chatSessionId, delivery)}
            >
              <BotAvatar bot={bot} className="size-5" />
              <span className="max-w-[260px] truncate">{bot.name}</span>
            </DropdownMenuItem>
          ))}
        </>
      ) : null}
      {branches.length > 0 ? (
        <>
          <DropdownMenuSeparator />
          <DropdownMenuLabel>
            {t('browser.sendTargets.branches', 'Other branches')}
          </DropdownMenuLabel>
          {branches.map((row) => (
            <DropdownMenuItem
              key={`${row.worktreeId}:${row.target.paneKey}`}
              disabled={disabled}
              onSelect={() => sendNotesToTarget(row.worktreeId, row.target, delivery)}
            >
              <AgentTypeIcon agentType={row.target.agentType} size={14} />
              <span className="grid max-w-[260px] min-w-0 text-left">
                <span className="truncate">{row.branch}</span>
                <span className="truncate text-[11px] font-normal text-muted-foreground">
                  {[row.project, row.target.tabTitle.trim()].filter(Boolean).join(' · ')}
                </span>
              </span>
            </DropdownMenuItem>
          ))}
        </>
      ) : null}
    </>
  )
}
