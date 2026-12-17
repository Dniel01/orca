// Corner hides Telegram (CORNER_SHOWS_TELEGRAM). ORCA_TELEGRAM_CONNECTOR=1 (or true) turns it on locally, 0 (or false)
// off; Orca Cloud can still turn it off for a signed-in account with bots.telegramConnector=false.
import { CORNER_SHOWS_TELEGRAM } from '../../shared/corner/corner-feature-defaults'
import { ORCA_CLOUD_TELEGRAM_CONNECTOR_FLAG } from '../../shared/orca-profiles/orca-cloud-capabilities'
import {
  isActiveCloudFlagOff,
  onTeamCapabilitiesInvalidated
} from '../orca-profiles/cloud-auth/active-team-capabilities'

export const TELEGRAM_CONNECTOR_ENV = 'ORCA_TELEGRAM_CONNECTOR'

export function isTelegramConnectorEnabled(
  env: Record<string, string | undefined> = typeof process !== 'undefined' ? process.env : {}
): boolean {
  const raw = env[TELEGRAM_CONNECTOR_ENV]?.trim().toLowerCase()
  const wanted =
    raw === '1' || raw === 'true' || (CORNER_SHOWS_TELEGRAM && raw !== '0' && raw !== 'false')
  return wanted && !isActiveCloudFlagOff(ORCA_CLOUD_TELEGRAM_CONNECTOR_FLAG)
}

export function telegramConnectorOn(): boolean {
  return isTelegramConnectorEnabled()
}

export function onTelegramConnectorSwitched(listener: (on: boolean) => void): () => void {
  let on = telegramConnectorOn()
  return onTeamCapabilitiesInvalidated(() => {
    const next = telegramConnectorOn()
    if (next !== on) {
      on = next
      listener(on)
    }
  })
}
