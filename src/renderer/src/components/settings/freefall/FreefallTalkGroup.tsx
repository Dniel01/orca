import { useState } from 'react'
import type React from 'react'
import type { Translate } from '@/i18n/use-translate'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import {
  freefallShortcutBinding,
  macKeyCodeFromInput
} from '../../../../../shared/freefall/mac-key-code'
import type { FreefallSettingsPatch, FreefallSnapshot } from '../../../../../shared/freefall/types'
import type { KeybindingInput } from '../../../../../shared/keybindings/types'
import { SettingsRow, SettingsSwitchRow } from '../form-controls/SettingsFormControls'
import { SettingsSearchableSelect } from '../form-controls/SettingsSearchableSelect'
import { SettingsGroup } from '../section-layout/SettingsGroup'
import { ShortcutRecorderButton } from '../shortcuts/ShortcutRecorderButton'

const TALK_ACTION = 'plugin:freefall.talk' as const
const LANGUAGES = ['', 'es', 'en', 'fr', 'pt', 'de', 'it'] as const

function languageLabel(code: string, locale: string, t: Translate): string {
  if (!code) {
    return t('freefall.languageAuto', 'Automatic')
  }
  try {
    const name = new Intl.DisplayNames([locale], { type: 'language' }).of(code)
    if (!name) {
      return code
    }
    return name.charAt(0).toLocaleUpperCase(locale) + name.slice(1)
  } catch {
    return code
  }
}

export function FreefallTalkGroup({
  snapshot,
  onPatch
}: {
  snapshot: FreefallSnapshot
  onPatch: (patch: FreefallSettingsPatch) => void
}): React.JSX.Element {
  const t = useTranslate()
  const locale = useIntlLocale()
  const [recording, setRecording] = useState(false)
  const prefs = snapshot.preferences
  const binding = freefallShortcutBinding(prefs.talkShortcut)

  const captureShortcut = (_actionId: string, input: KeybindingInput): void => {
    setRecording(false)
    const keyCode = macKeyCodeFromInput(input)
    if (keyCode === null || keyCode === 53) {
      return
    }
    onPatch({
      talkShortcut: {
        keyCode,
        control: Boolean(input.control || input.ctrlKey),
        option: Boolean(input.alt || input.altKey),
        shift: Boolean(input.shift || input.shiftKey),
        command: Boolean(input.meta || input.metaKey)
      }
    })
  }

  return (
    <SettingsGroup title={t('freefall.talk', 'Talk')}>
      <SettingsRow
        label={t('freefall.shortcut', 'Key')}
        description={t('freefall.shortcutHold', 'Hold')}
        note={
          snapshot.shortcutTaken ? (
            <p className="text-xs text-muted-foreground">
              {t('freefall.shortcutTaken', 'Another app already uses that key.')}
            </p>
          ) : null
        }
        control={
          <ShortcutRecorderButton
            actionId={TALK_ACTION}
            title={t('freefall.shortcut', 'Key')}
            platform="darwin"
            isDigitIndex={false}
            binding={binding}
            bindingIndex={0}
            bindingCount={1}
            recording={recording}
            onStartRecording={() => setRecording(true)}
            onCancelRecording={() => setRecording(false)}
            onCapture={captureShortcut}
            onClearError={() => {}}
            displayKey={(key) => (key === 'Space' ? t('freefall.key.space', 'Space') : key)}
          />
        }
      />
      <SettingsRow
        label={t('freefall.language', 'Language')}
        control={
          <SettingsSearchableSelect
            ariaLabel={t('freefall.language', 'Language')}
            value={prefs.language}
            fitValue
            searchPlaceholder={t('freefall.languageSearch', 'Search languages')}
            onValueChange={(value) => onPatch({ language: value })}
            groups={[
              {
                key: 'languages',
                options: LANGUAGES.map((code) => ({
                  value: code,
                  label: languageLabel(code, locale, t)
                }))
              }
            ]}
          />
        }
      />
      <SettingsSwitchRow
        label={t('freefall.speak', 'Reply out loud')}
        checked={prefs.speakReplies}
        onChange={(checked) => onPatch({ speakReplies: checked })}
      />
    </SettingsGroup>
  )
}
