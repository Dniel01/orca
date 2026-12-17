import React, { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store'
import { cn } from '@/lib/class-names'
import type { Bot } from '../../../../shared/bot-types'
import type { BotFolder } from '../../../../shared/bots/bot-folder'
import type { BotGroup } from '../../../../shared/bots/bot-group'
import { createNonSecureContextUuid } from '../../../../shared/identifiers/non-secure-context-uuid'
import { botSidebarEntryKey } from './bot-sidebar-entry-keys'
import { BotAvatar } from './BotAvatar'
import { botErrorMessage } from './bot-presentation'
import { toast } from 'sonner'
import { updateBot } from '@/lib/bot-catalog'
import { botFolderTeamChanges } from '../../../../shared/bots/bot-leads'

/** Names a classifying group and chooses which bots and group conversations sit in it. */
export function BotFolderDialog({
  folder,
  bots,
  groups,
  onClose
}: {
  /** Absent when this dialog is creating a group. */
  folder?: BotFolder
  bots: readonly Bot[]
  groups: readonly BotGroup[]
  onClose: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const saveBotFolder = useAppStore((s) => s.saveBotFolder)
  const [name, setName] = useState(folder?.name ?? '')
  const [botIds, setBotIds] = useState<string[]>(folder?.botIds ?? [])
  const [conversationIds, setConversationIds] = useState<string[]>(folder?.conversationIds ?? [])
  const trimmed = name.trim()
  const toggle = (ids: string[], id: string, set: (next: string[]) => void): void => {
    set(ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id])
  }
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>
            {folder ? t('bots.folders.edit', 'Edit group') : t('bots.folders.new', 'New group')}
          </DialogTitle>
        </DialogHeader>
        <Label htmlFor="bot-folder-name">{t('bots.folders.name', 'Name')}</Label>
        <Input
          id="bot-folder-name"
          value={name}
          maxLength={40}
          autoFocus
          onChange={(event) => setName(event.target.value)}
        />
        <p className="mt-3 text-xs text-muted-foreground">{t('bots.folders.bots', 'Bots')}</p>
        <div className="scrollbar-sleek mt-1 flex max-h-40 flex-col overflow-y-auto">
          {bots.map((bot) => {
            const id = botSidebarEntryKey(bot)
            const on = botIds.includes(id)
            return (
              <button
                key={id}
                type="button"
                aria-pressed={on}
                className={cn(
                  'flex items-center gap-2 rounded-md px-2 py-1 text-left text-xs',
                  on ? 'bg-primary/10 text-foreground' : 'hover:bg-accent/60'
                )}
                onClick={() => toggle(botIds, id, setBotIds)}
              >
                <BotAvatar bot={bot} className="size-5 rounded text-2xs" />
                <span className="min-w-0 truncate">{bot.name}</span>
              </button>
            )
          })}
        </div>
        {groups.length > 0 ? (
          <>
            <p className="mt-3 text-xs text-muted-foreground">
              {t('bots.folders.conversations', 'Group conversations')}
            </p>
            <div className="scrollbar-sleek mt-1 flex max-h-32 flex-col overflow-y-auto">
              {groups.map((group) => {
                const id = botSidebarEntryKey(group)
                const on = conversationIds.includes(id)
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={on}
                    className={cn(
                      'rounded-md px-2 py-1 text-left text-xs',
                      on ? 'bg-primary/10 text-foreground' : 'hover:bg-accent/60'
                    )}
                    onClick={() => toggle(conversationIds, id, setConversationIds)}
                  >
                    {group.name}
                  </button>
                )
              })}
            </div>
          </>
        ) : null}
        <DialogFooter>
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>
            {t('bots.groups.cancel', 'Cancel')}
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={trimmed === ''}
            onClick={() => {
              saveBotFolder({
                ...folder,
                id: folder?.id ?? `folder-${createNonSecureContextUuid()}`,
                name: trimmed,
                botIds,
                conversationIds
              })
              if (folder) {
                const inFolder = (ids: readonly string[]): Bot[] =>
                  bots.filter((bot) => ids.includes(botSidebarEntryKey(bot)))
                for (const { bot, teamLeadId } of botFolderTeamChanges(
                  inFolder(folder.botIds),
                  inFolder(botIds)
                )) {
                  updateBot(bot, { teamLeadId }).catch((error: unknown) =>
                    toast.error(botErrorMessage(error))
                  )
                }
              }
              onClose()
            }}
          >
            {folder ? t('bots.folders.save', 'Save') : t('bots.folders.create', 'Create group')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
