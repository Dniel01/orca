import { useState } from 'react'
import type React from 'react'
import { useTranslate } from '@/i18n/use-translate'
import type { FreefallSettingsPatch, FreefallSnapshot } from '../../../../../shared/freefall/types'
import { SettingsRow } from '../form-controls/SettingsFormControls'
import { SettingsSearchableSelect } from '../form-controls/SettingsSearchableSelect'
import { SettingsSegmentedControl } from '../form-controls/SettingsSegmentedControl'
import { SettingsGroup } from '../section-layout/SettingsGroup'

export function FreefallCaptureGroup({
  snapshot,
  onPatch
}: {
  snapshot: FreefallSnapshot
  onPatch: (patch: FreefallSettingsPatch) => void
}): React.JSX.Element {
  const t = useTranslate()
  const [pickingApp, setPickingApp] = useState(false)
  const prefs = snapshot.preferences
  const seeingOneApp = prefs.captureMode === 'app' || pickingApp
  const capturePhrase = seeingOneApp
    ? t('freefall.capture.onlyApp', 'It only sees the app you choose.')
    : t('freefall.capture.wholeScreen', 'It can see everything on your screen.')
  const apps =
    prefs.captureApp && !snapshot.apps.includes(prefs.captureApp)
      ? [prefs.captureApp, ...snapshot.apps]
      : snapshot.apps

  return (
    <SettingsGroup title={t('freefall.capture.label', 'What it sees')}>
      <SettingsRow
        label={<span className="block leading-5">{capturePhrase}</span>}
        control={
          <SettingsSegmentedControl
            ariaLabel={t('freefall.capture.label', 'What it sees')}
            value={seeingOneApp ? 'app' : 'screen'}
            onChange={(captureMode) => {
              if (captureMode === 'screen') {
                setPickingApp(false)
                onPatch({ captureMode: 'screen' })
                return
              }
              if (prefs.captureApp.trim()) {
                setPickingApp(false)
                onPatch({ captureMode: 'app' })
                return
              }
              setPickingApp(true)
            }}
            options={[
              { value: 'screen', label: t('freefall.capture.screen', 'Whole screen') },
              { value: 'app', label: t('freefall.capture.app', 'One app') }
            ]}
          />
        }
      />
      {seeingOneApp ? (
        <SettingsRow
          label={
            prefs.captureApp.trim()
              ? t('freefall.captureApp', 'App')
              : t('freefall.capture.choose', 'Choose an app.')
          }
          control={
            <SettingsSearchableSelect
              ariaLabel={
                prefs.captureApp.trim()
                  ? t('freefall.captureApp', 'App')
                  : t('freefall.capture.choose', 'Choose an app.')
              }
              value={prefs.captureApp}
              fitValue
              searchPlaceholder={t('freefall.captureSearch', 'Search apps')}
              onValueChange={(captureApp) => {
                if (!captureApp.trim()) {
                  return
                }
                setPickingApp(false)
                onPatch({ captureMode: 'app', captureApp })
              }}
              groups={[
                {
                  key: 'apps',
                  options: apps
                    .filter((app) => app.trim())
                    .map((app) => ({ value: app, label: app }))
                }
              ]}
            />
          }
        />
      ) : null}
    </SettingsGroup>
  )
}
