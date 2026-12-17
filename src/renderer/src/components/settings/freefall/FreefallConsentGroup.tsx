import type React from 'react'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { describeFreefallPanel } from '../../../../../shared/freefall/panel-state'
import { joinRecipients } from '../../../../../shared/freefall/recipients'
import type { FreefallSnapshot } from '../../../../../shared/freefall/types'
import { SettingsGroup } from '../section-layout/SettingsGroup'
import { FreefallPromptBlock } from './FreefallPromptBlock'

export function FreefallConsentGroup({
  snapshot,
  onAccept,
  onDecline
}: {
  snapshot: FreefallSnapshot
  onAccept: (shown: string[]) => void
  onDecline: () => void
}): React.JSX.Element | null {
  const t = useTranslate()
  const locale = useIntlLocale()
  if (!describeFreefallPanel(snapshot).consentVisible) {
    return null
  }
  return (
    <SettingsGroup>
      <FreefallPromptBlock
        text={t(
          'freefall.consent',
          "Freefall sends a picture of your screen to {{value0}} every time you ask it for something. Don't use it with private data on screen.",
          { value0: joinRecipients(snapshot.requiredRecipients, locale) }
        )}
        confirmLabel={t('freefall.accept', 'Accept and turn on')}
        declineLabel={t('freefall.notNow', 'Not now')}
        onConfirm={() => onAccept(snapshot.requiredRecipients)}
        onDecline={onDecline}
      />
    </SettingsGroup>
  )
}
