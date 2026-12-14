// NeXus: share the mockup with clients by email, or bring their notes back. The agent does the
// sending (it holds no secret here): the request goes to the chat in the owner's words.
import { useState } from 'react'
import { Inbox, UserRoundPlus } from 'lucide-react'
import { toast } from 'sonner'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { isImeOwnedKeyboardEvent } from '@/lib/text-input/ime/ime-composition-keyboard-event'
import { sendEdesignChatText } from '../edesign/edesign-chat-notes'
import { LienzoIconAction } from './LienzoIconAction'

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

export function lienzoEmails(text: string): string[] {
  return [
    ...new Set(
      text
        .split(/[\s,;]+/)
        .map((value) => value.trim().toLowerCase())
        .filter((value) => EMAIL.test(value))
    )
  ]
}

async function toChat(text: string, sentLabel: string, copiedLabel: string): Promise<void> {
  if (await sendEdesignChatText(text)) {
    toast.success(sentLabel)
    return
  }
  await navigator.clipboard.writeText(text).catch(() => undefined)
  toast.message(copiedLabel)
}

export function LienzoShareControl({ mockupPath }: { mockupPath: string }): React.JSX.Element {
  const t = useTranslate()
  const [open, setOpen] = useState(false)
  const [emails, setEmails] = useState('')
  const [note, setNote] = useState('')
  const valid = lienzoEmails(emails)
  const sent = t('lienzo.share.sent', 'Sent to the agent in the chat.')
  const copied = t('lienzo.share.copied', 'No chat is open: the request was copied.')
  const share = (): void => {
    if (valid.length === 0) {
      return
    }
    const lines = [
      `Comparte con el cliente la maqueta ${mockupPath} (skill maquetas, «Sharing with a client»).`,
      `Correos: ${valid.join(', ')}`,
      ...(note.trim() ? [`Mensaje para el cliente: ${note.trim()}`] : []),
      'Solo pueden comentar, nunca editar. Dime cuando salga el correo.'
    ]
    void toChat(lines.join('\n'), sent, copied)
    setOpen(false)
    setEmails('')
    setNote('')
  }
  const label = t('lienzo.share.title', 'Share with a client')
  return (
    <>
      <LienzoIconAction
        label={t('lienzo.share.bringNotes', 'Bring the client’s notes')}
        onClick={() =>
          void toChat(
            `Trae las notas del cliente de la maqueta ${mockupPath} (skill maquetas, «Sharing with a client») y dime en pocas líneas qué piden. No cambies nada todavía: lo planeamos juntos.`,
            sent,
            copied
          )
        }
      >
        <Inbox className="size-4" />
      </LienzoIconAction>
      <Popover open={open} onOpenChange={setOpen}>
        <Tooltip>
          <TooltipTrigger asChild>
            <PopoverTrigger asChild>
              <button
                type="button"
                aria-label={label}
                className="flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
              >
                <UserRoundPlus className="size-4" />
              </button>
            </PopoverTrigger>
          </TooltipTrigger>
          <TooltipContent>{label}</TooltipContent>
        </Tooltip>
        <PopoverContent align="end" className="w-80 p-3">
          <p className="text-sm font-medium">{label}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {t(
              'lienzo.share.hint',
              'Each person gets their own link by email. They can leave notes but never change the mockup.'
            )}
          </p>
          <input
            autoFocus
            value={emails}
            onChange={(event) => setEmails(event.target.value)}
            onKeyDown={(event) => {
              if (!isImeOwnedKeyboardEvent(event) && event.key === 'Enter') {
                share()
              }
            }}
            placeholder={t('lienzo.share.emails', 'Emails, separated by commas')}
            className="mt-3 h-8 w-full rounded-md border border-border bg-background px-2 text-xs outline-none focus-visible:ring-1 focus-visible:ring-ring"
          />
          <textarea
            value={note}
            onChange={(event) => setNote(event.target.value)}
            rows={2}
            placeholder={t('lienzo.share.note', 'A line for them (optional)')}
            className="mt-2 w-full resize-none rounded-md border border-border bg-background px-2 py-1.5 text-xs outline-none focus-visible:ring-1 focus-visible:ring-ring"
          />
          <div className="mt-2 flex items-center justify-between">
            <span className="text-2xs text-muted-foreground">
              {t('lienzo.share.count', '{{count}} people', { count: valid.length })}
            </span>
            <button
              type="button"
              disabled={valid.length === 0}
              onClick={share}
              className="h-7 rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground disabled:opacity-40"
            >
              {t('lienzo.share.send', 'Share')}
            </button>
          </div>
        </PopoverContent>
      </Popover>
    </>
  )
}
