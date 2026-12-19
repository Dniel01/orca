import type React from 'react'
import { useTranslate } from '@/i18n/use-translate'
import type { FreefallSettingsPatch, FreefallSnapshot } from '../../../../../shared/freefall/types'
import { SettingsSwitchRow } from '../form-controls/SettingsFormControls'
import { SettingsGroup } from '../section-layout/SettingsGroup'

export function FreefallRemoteGroup({
  snapshot,
  onPatch
}: {
  snapshot: FreefallSnapshot
  onPatch: (patch: FreefallSettingsPatch) => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <SettingsGroup id="freefall-remote" title={t('freefall.remote.title', 'Órdenes de fuera')}>
      <SettingsSwitchRow
        label={t('freefall.remote.accept', 'Aceptar órdenes de Claude y Grok Bot')}
        description={t(
          'freefall.remote.hint',
          'Apagado, Ghost no hace lo que pidan desde fuera. Borrar, enviar, pagar, comprar o publicar igual te pregunta.'
        )}
        checked={snapshot.preferences.acceptRemoteOrders}
        onChange={(checked) => onPatch({ acceptRemoteOrders: checked })}
      />
    </SettingsGroup>
  )
}
