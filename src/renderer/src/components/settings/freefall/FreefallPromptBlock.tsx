import type React from 'react'
import { Button } from '../../ui/button'

export function FreefallPromptBlock({
  text,
  confirmLabel,
  declineLabel,
  onConfirm,
  onDecline
}: {
  text: string
  confirmLabel: string
  declineLabel: string
  onConfirm: () => void
  onDecline: () => void
}): React.JSX.Element {
  return (
    <div data-settings-row="" className="space-y-3 py-3">
      <p className="text-sm text-foreground">{text}</p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" onClick={onConfirm}>
          {confirmLabel}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onDecline}>
          {declineLabel}
        </Button>
      </div>
    </div>
  )
}
