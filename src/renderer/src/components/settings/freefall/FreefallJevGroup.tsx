import { useState } from 'react'
import type React from 'react'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { formatFreefallSeconds } from '../../../../../shared/freefall/duration'
import type { FreefallSettingsPatch, FreefallSnapshot } from '../../../../../shared/freefall/types'
import { Button } from '../../ui/button'
import { Input } from '../../ui/input'
import { SettingsRow, SettingsSwitchRow } from '../form-controls/SettingsFormControls'
import { SettingsGroup } from '../section-layout/SettingsGroup'

export function FreefallJevGroup({
  snapshot,
  onPatch,
  onSaveJevKey,
  onClearJevKey
}: {
  snapshot: FreefallSnapshot
  onPatch: (patch: FreefallSettingsPatch) => void
  onSaveJevKey: (key: string) => void | Promise<void>
  onClearJevKey: () => void | Promise<void>
}): React.JSX.Element {
  const t = useTranslate()
  const locale = useIntlLocale()
  const [draft, setDraft] = useState('')
  const saved = snapshot.jevKeySaved
  const last =
    snapshot.lastDecisionMs === null
      ? '—'
      : `${formatFreefallSeconds(snapshot.lastDecisionMs, locale)} s`

  return (
    <SettingsGroup id="freefall-jev" title={t('freefall.jev.label', 'Quick decisions')}>
      <SettingsSwitchRow
        label={t('freefall.jev.use', 'Use Jev')}
        description={t('freefall.jev.lastDecision', 'Last decision: {{value0}}', { value0: last })}
        checked={snapshot.preferences.useJev}
        onChange={(checked) => onPatch({ useJev: checked })}
      />
      {saved ? (
        <SettingsRow
          label={t('freefall.jev.key', 'TypeSafe key')}
          description={t('freefall.jev.saved', 'Saved')}
          control={
            <Button type="button" size="sm" variant="outline" onClick={() => void onClearJevKey()}>
              {t('freefall.jev.remove', 'Remove')}
            </Button>
          }
        />
      ) : (
        <SettingsRow
          label={t('freefall.jev.key', 'TypeSafe key')}
          control={
            <form
              className="flex items-center gap-2"
              onSubmit={(event) => {
                event.preventDefault()
                const value = draft
                if (!value.trim()) {
                  return
                }
                void Promise.resolve(onSaveJevKey(value)).then(() => setDraft(''))
              }}
            >
              <Input
                type="password"
                value={draft}
                autoComplete="off"
                spellCheck={false}
                aria-label={t('freefall.jev.key', 'TypeSafe key')}
                className="h-8 w-40"
                onChange={(event) => setDraft(event.target.value)}
              />
              <Button type="submit" size="sm" variant="outline" disabled={draft.trim() === ''}>
                {t('freefall.jev.save', 'Save')}
              </Button>
            </form>
          }
        />
      )}
    </SettingsGroup>
  )
}
