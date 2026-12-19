import { useState } from 'react'
import type React from 'react'
import { X } from 'lucide-react'
import type { Translate } from '@/i18n/use-translate'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { cn } from '../../../lib/class-names'
import {
  freefallShortcutConflicts,
  macosUsesFreefallShortcut,
  type FreefallShortcutField
} from '../../../../../shared/freefall/defaults'
import {
  freefallShortcutBinding,
  macKeyCodeFromInput
} from '../../../../../shared/freefall/mac-key-code'
import type {
  FreefallSettingsPatch,
  FreefallSnapshot,
  FreefallTalkShortcut
} from '../../../../../shared/freefall/types'
import type { KeybindingActionId, KeybindingInput } from '../../../../../shared/keybindings/types'
import { SettingsRow, SettingsSwitchRow } from '../form-controls/SettingsFormControls'
import { SettingsSearchableSelect } from '../form-controls/SettingsSearchableSelect'
import { SettingsGroup } from '../section-layout/SettingsGroup'
import { ShortcutRecorderButton } from '../shortcuts/ShortcutRecorderButton'
import { Tooltip, TooltipContent, TooltipTrigger } from '../../ui/tooltip'

const ACTIONS = {
  talkShortcut: 'plugin:freefall.talk',
  pinShortcut: 'plugin:freefall.pin',
  pointShortcut: 'plugin:freefall.point'
} as const satisfies Record<FreefallShortcutField, KeybindingActionId>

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

function shortcutFromInput(input: KeybindingInput): FreefallTalkShortcut | null {
  const keyCode = macKeyCodeFromInput(input)
  if (keyCode === null || keyCode === 53) {
    return null
  }
  return {
    keyCode,
    control: Boolean(input.control || input.ctrlKey),
    option: Boolean(input.alt || input.altKey),
    shift: Boolean(input.shift || input.shiftKey),
    command: Boolean(input.meta || input.metaKey)
  }
}

function ClearShortcut({
  canClear,
  label,
  onClear
}: {
  canClear: boolean
  label: string
  onClear: () => void
}): React.JSX.Element {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={label}
          aria-disabled={canClear ? undefined : true}
          className={cn(
            'inline-flex size-7 items-center justify-center text-muted-foreground hover:text-foreground',
            !canClear && 'opacity-40'
          )}
          onClick={() => {
            if (!canClear) {
              return
            }
            onClear()
          }}
        >
          <X className="size-3.5" strokeWidth={1.75} aria-hidden />
        </button>
      </TooltipTrigger>
      <TooltipContent side="top" sideOffset={4}>
        {label}
      </TooltipContent>
    </Tooltip>
  )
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
  const [recording, setRecording] = useState<FreefallShortcutField | null>(null)
  const [duplicates, setDuplicates] = useState<Partial<Record<FreefallShortcutField, true>>>({})
  const prefs = snapshot.preferences
  const emptyLabel = t('freefall.shortcutEmpty', 'No shortcut')
  const clearLabel = t('freefall.shortcutClear', 'Remove shortcut')

  const noteFor = (
    field: FreefallShortcutField,
    shortcut: FreefallTalkShortcut | null
  ): React.ReactNode => {
    if (duplicates[field]) {
      return (
        <p className="text-xs text-muted-foreground">
          {t('freefall.shortcutDuplicate', 'Ghost already uses that shortcut.')}
        </p>
      )
    }
    if (macosUsesFreefallShortcut(shortcut)) {
      return (
        <p className="text-xs text-muted-foreground">
          {t('freefall.shortcutMacOS', 'macOS ya usa este atajo')}
        </p>
      )
    }
    if (shortcut && snapshot.shortcutTaken) {
      return (
        <p className="text-xs text-muted-foreground">
          {t('freefall.shortcutTaken', 'Another app already uses that key.')}
        </p>
      )
    }
    return null
  }

  const captureShortcut = (field: FreefallShortcutField, input: KeybindingInput): void => {
    setRecording(null)
    const shortcut = shortcutFromInput(input)
    if (!shortcut) {
      return
    }
    if (freefallShortcutConflicts(prefs, field, shortcut)) {
      setDuplicates((current) => ({ ...current, [field]: true }))
      return
    }
    setDuplicates((current) => {
      if (!current[field]) {
        return current
      }
      const next = { ...current }
      delete next[field]
      return next
    })
    onPatch({ [field]: shortcut })
  }

  const clearShortcut = (field: FreefallShortcutField): void => {
    setDuplicates((current) => {
      if (!current[field]) {
        return current
      }
      const next = { ...current }
      delete next[field]
      return next
    })
    onPatch({ [field]: null })
  }

  const row = (
    field: FreefallShortcutField,
    label: string,
    description: string | undefined,
    shortcut: FreefallTalkShortcut | null,
    canClear: boolean,
    marked = false
  ): React.JSX.Element => (
    <SettingsRow
      label={label}
      description={description}
      className={marked ? 'border-l-2 border-solid border-foreground pl-2' : undefined}
      shortcutNeeded={marked}
      note={noteFor(field, shortcut)}
      control={
        <div className="flex items-center gap-1">
          <ShortcutRecorderButton
            actionId={ACTIONS[field]}
            title={label}
            platform="darwin"
            isDigitIndex={false}
            binding={shortcut ? freefallShortcutBinding(shortcut) : null}
            bindingIndex={0}
            bindingCount={1}
            recording={recording === field}
            emptyLabel={emptyLabel}
            onStartRecording={() => setRecording(field)}
            onCancelRecording={() => setRecording(null)}
            onCapture={(_actionId, input) => captureShortcut(field, input)}
            onClearError={() => {}}
            displayKey={(key) => (key === 'Space' ? t('freefall.key.space', 'Space') : key)}
          />
          <ClearShortcut
            canClear={canClear}
            label={clearLabel}
            onClear={() => clearShortcut(field)}
          />
        </div>
      }
    />
  )

  return (
    <SettingsGroup id="freefall-shortcuts" title={t('freefall.shortcuts', 'Shortcuts')}>
      {row(
        'talkShortcut',
        t('freefall.talk', 'Talk'),
        t('freefall.shortcutHold', 'Hold'),
        prefs.talkShortcut,
        prefs.talkShortcut !== null,
        prefs.talkShortcut === null
      )}
      {row(
        'pinShortcut',
        t('freefall.pin', 'Pin or release the pet'),
        undefined,
        prefs.pinShortcut,
        prefs.pinShortcut !== null
      )}
      {row(
        'pointShortcut',
        t('freefall.point', 'Point at what is under the pointer'),
        undefined,
        prefs.pointShortcut,
        prefs.pointShortcut !== null
      )}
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
