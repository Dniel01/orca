import { AgentWorkingSpinner } from '@/components/agent/status/AgentWorkingSpinner'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { BotPreviewSignal } from '../../../../shared/bots/bot-collapsed-preview'

/** What a bot has for its owner, so one that never moves still says it answered. */
export function BotFolderSignal({
  signal
}: {
  signal: BotPreviewSignal
}): React.JSX.Element | null {
  const t = useTranslate()
  if (signal === null) {
    return null
  }
  if (signal === 'working') {
    return (
      <span
        role="img"
        aria-label={t('sidebar.cardSlot.working', 'Working')}
        className="flex size-4 shrink-0 items-center justify-center"
      >
        <AgentWorkingSpinner size={12} />
      </span>
    )
  }
  const label =
    signal === 'attention'
      ? t('sidebar.cardSlot.needsYou', 'Needs you')
      : t('bots.chats.unread', 'Unread')
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className="flex size-4 shrink-0 items-center justify-center"
    >
      <span
        className={cn(
          'block size-2 rounded-full',
          signal === 'attention' ? 'bg-agent-question' : 'bg-primary'
        )}
      />
    </span>
  )
}
