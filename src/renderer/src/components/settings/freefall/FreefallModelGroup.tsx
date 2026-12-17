import type React from 'react'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { formatFreefallSeconds } from '../../../../../shared/freefall/duration'
import {
  freefallModelById,
  freefallModelId,
  FREEFALL_MODELS
} from '../../../../../shared/freefall/models'
import { describeFreefallPanel } from '../../../../../shared/freefall/panel-state'
import type { FreefallSettingsPatch, FreefallSnapshot } from '../../../../../shared/freefall/types'
import { Button } from '../../ui/button'
import { SettingsRow } from '../form-controls/SettingsFormControls'
import { SettingsSearchableSelect } from '../form-controls/SettingsSearchableSelect'
import { SettingsGroup } from '../section-layout/SettingsGroup'
import { FREEFALL_SETTINGS_TARGET_ID } from './freefall-search'

function modelLabel(id: (typeof FREEFALL_MODELS)[number]['id']): string {
  switch (id) {
    case 'claude-haiku':
      return 'Claude Haiku'
    case 'claude-sonnet':
      return 'Claude Sonnet'
    case 'claude-opus':
      return 'Claude Opus'
    case 'cursor-composer':
      return 'Cursor Composer'
    case 'cursor-grok':
      return 'Cursor Grok'
    case 'chatgpt':
      return 'ChatGPT'
  }
}

export function FreefallModelGroup({
  snapshot,
  onPatch,
  onRetry
}: {
  snapshot: FreefallSnapshot
  onPatch: (patch: FreefallSettingsPatch) => void
  onRetry: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const locale = useIntlLocale()
  const flags = describeFreefallPanel(snapshot)
  const prefs = snapshot.preferences
  const lastReply =
    snapshot.lastResponseMs === null
      ? '—'
      : `${formatFreefallSeconds(snapshot.lastResponseMs, locale)} s`
  const modelId = freefallModelId(prefs)
  const selectedModel = FREEFALL_MODELS.find((model) => model.id === modelId)
  const modelLead = selectedModel?.note
    ? t(
        `freefall.modelNote.${selectedModel.note}`,
        selectedModel.note === 'recommended' ? 'Recommended, the fastest' : 'Slower'
      )
    : t(`freefall.modelName.${modelId}`, modelLabel(modelId))

  return (
    <SettingsGroup id={FREEFALL_SETTINGS_TARGET_ID} title={t('freefall.model.label', 'Model')}>
      <SettingsRow
        label={modelLead}
        description={t('freefall.lastResponse', 'Last reply: {{value0}}', { value0: lastReply })}
        control={
          <SettingsSearchableSelect
            ariaLabel={t('freefall.model.label', 'Model')}
            value={modelId}
            fitValue
            searchPlaceholder={t('freefall.modelSearch', 'Search models')}
            onValueChange={(value) => {
              const model = freefallModelById(value)
              if (!model) {
                return
              }
              onPatch({ provider: model.provider, model: model.model })
            }}
            groups={[
              {
                key: 'models',
                options: FREEFALL_MODELS.map((model) => ({
                  value: model.id,
                  label: t(`freefall.modelName.${model.id}`, modelLabel(model.id)),
                  detail: model.note
                    ? t(
                        `freefall.modelNote.${model.note}`,
                        model.note === 'recommended' ? 'Recommended, the fastest' : 'Slower'
                      )
                    : undefined
                }))
              }
            ]}
          />
        }
      />
      {flags.problemText && snapshot.problemCode ? (
        <div data-settings-row="" className="py-3">
          <p className="text-sm text-foreground">
            {snapshot.problemCode === 'unknown'
              ? flags.problemText
              : t(`freefall.problem.${snapshot.problemCode}`, flags.problemText)}
          </p>
        </div>
      ) : null}
      {flags.retryVisible ? (
        <SettingsRow
          label={t('freefall.status.error', "Won't start")}
          control={
            <Button type="button" size="sm" variant="outline" onClick={onRetry}>
              {t('freefall.retry', 'Retry')}
            </Button>
          }
        />
      ) : null}
    </SettingsGroup>
  )
}
