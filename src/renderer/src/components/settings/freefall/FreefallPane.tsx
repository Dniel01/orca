import { useEffect, useState } from 'react'
import type React from 'react'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { seedFreefallSnapshot } from '../../../../../shared/freefall/panel-state'
import type {
  FreefallPermissionId,
  FreefallSettingsPatch,
  FreefallSnapshot
} from '../../../../../shared/freefall/types'
import type { SettingsSearchEntry } from '../search/settings-search'
import { FreefallSettingsView } from './FreefallSettingsBody'
import { subscribeFreefallShortcuts, takeFreefallShortcutsScroll } from './open-freefall-shortcuts'

export function FreefallPane({
  searchEntries
}: {
  searchEntries: SettingsSearchEntry[]
}): React.JSX.Element {
  const stored = useAppStoreKey('settings')
  const [snapshot, setSnapshot] = useState<FreefallSnapshot>(() =>
    seedFreefallSnapshot(stored?.freefall)
  )
  const [drivePrompt, setDrivePrompt] = useState(false)

  useEffect(() => {
    const api = window.api.freefall
    if (!api) {
      return
    }
    let cancelled = false
    const apply = (next: FreefallSnapshot): void => {
      if (!cancelled) {
        setSnapshot(next)
      }
    }
    const unsubscribe = api.onStatus(apply)
    const refresh = (): void => {
      void api.getStatus().then(apply)
    }
    refresh()
    const onFocus = (): void => refresh()
    const onVisibility = (): void => {
      if (document.visibilityState === 'visible') {
        refresh()
      }
    }
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      cancelled = true
      unsubscribe()
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [])

  useEffect(() => {
    const scroll = (): void => {
      if (!takeFreefallShortcutsScroll()) {
        return
      }
      const go = (tries: number): void => {
        const node = document.getElementById('freefall-shortcuts')
        if (node) {
          node.scrollIntoView({ block: 'start' })
          return
        }
        if (tries > 0) {
          requestAnimationFrame(() => go(tries - 1))
        }
      }
      requestAnimationFrame(() => go(8))
    }
    scroll()
    return subscribeFreefallShortcuts(scroll)
  }, [])

  const patch = (next: FreefallSettingsPatch): void => {
    const api = window.api.freefall
    if (!api) {
      return
    }
    void api.updateSettings(next).then(setSnapshot)
  }

  return (
    <FreefallSettingsView
      snapshot={snapshot}
      drivePrompt={drivePrompt}
      searchEntries={searchEntries}
      onSetEnabled={(enabled) => {
        void window.api.freefall?.setEnabled(enabled).then(setSnapshot)
      }}
      onPatch={patch}
      onAccept={(shown) => {
        void window.api.freefall
          ?.acceptRecipients(shown)
          .then((result) => setSnapshot(result.snapshot))
      }}
      onDecline={() => {
        void window.api.freefall?.setEnabled(false).then(setSnapshot)
      }}
      onOpenPermission={(permission: FreefallPermissionId) => {
        void window.api.freefall?.openPermission(permission)
      }}
      onRetry={() => {
        void window.api.freefall?.retry().then(setSnapshot)
      }}
      onSaveJevKey={async (key) => {
        const next = await window.api.freefall?.saveJevKey(key)
        if (next) {
          setSnapshot(next)
        }
      }}
      onClearJevKey={async () => {
        const next = await window.api.freefall?.clearJevKey()
        if (next) {
          setSnapshot(next)
        }
      }}
      onRequestDrive={() => setDrivePrompt(true)}
      onConfirmDrive={() => {
        setDrivePrompt(false)
        patch({ mode: 'drive', driveConsent: true })
      }}
      onCancelDrive={() => setDrivePrompt(false)}
    />
  )
}
