import type React from 'react'
import { applyDocumentTheme } from '@/app-shell/appearance/document-theme'
import { setRendererUiLanguage } from '@/i18n/i18n'
import { defineFixture, type ComponentFixture } from '../../../component-fixtures/component-fixture'
import { seedFreefallSnapshot } from '../../../../../shared/freefall/panel-state'
import type { FreefallPermissionId, FreefallSnapshot } from '../../../../../shared/freefall/types'
import { ActiveSettingsSectionProvider } from '../section-layout/SettingsSection'
import { FreefallSettingsView } from './FreefallSettingsBody'

const granted = {
  screen: 'granted',
  accessibility: 'granted',
  microphone: 'granted',
  speech: 'granted'
} as const

function preview(overrides: Partial<FreefallSnapshot> = {}): FreefallSnapshot {
  const base = seedFreefallSnapshot({
    enabled: true,
    acceptedRecipients: ['Anthropic']
  })
  return {
    ...base,
    phase: 'ready',
    requiredRecipients: ['Anthropic'],
    engineVersion: '1',
    ...overrides,
    preferences: { ...base.preferences, ...overrides.preferences },
    permissions: { ...granted, ...overrides.permissions }
  }
}

function Frame({ snapshot }: { snapshot: FreefallSnapshot }): React.JSX.Element {
  const noop = (): void => {}
  return (
    <FreefallSettingsView
      snapshot={snapshot}
      drivePrompt={false}
      searchEntries={[]}
      onSetEnabled={noop}
      onPatch={noop}
      onAccept={noop}
      onDecline={noop}
      onOpenPermission={(_permission: FreefallPermissionId) => {}}
      onRetry={noop}
      onRequestDrive={noop}
      onConfirmDrive={noop}
      onCancelDrive={noop}
      onSaveJevKey={noop}
      onClearJevKey={noop}
    />
  )
}

function Shown({ snapshot }: { snapshot: FreefallSnapshot }): React.JSX.Element {
  return (
    <ActiveSettingsSectionProvider value="freefall">
      <Frame snapshot={snapshot} />
    </ActiveSettingsSectionProvider>
  )
}

function lightSetup(): void {
  applyDocumentTheme('light', { disableTransitions: true })
}

function pane(snapshot: FreefallSnapshot, width: number, light = false): ComponentFixture {
  return defineFixture({
    width,
    setup: light ? lightSetup : undefined,
    render: () => <Shown snapshot={snapshot} />
  })
}

const offSnapshot = seedFreefallSnapshot(undefined)
const consentSnapshot = preview({
  phase: 'needs-consent',
  requiredRecipients: ['Anthropic'],
  preferences: { ...preview().preferences, acceptedRecipients: [] }
})
const permissionSnapshot = preview({
  permissions: { ...granted, screen: 'missing' },
  problemCode: 'unknown',
  problemMessage: 'Falta el permiso de pantalla.'
})
const readySnapshot = preview({ lastResponseMs: 900, engineVersion: '1.2' })
const signedOutSnapshot = preview({
  phase: 'error',
  problemCode: 'claude-signed-out',
  retryable: false
})

export const off = pane(offSnapshot, 560)
export const offLight = pane(offSnapshot, 560, true)
export const offNarrow = pane(offSnapshot, 420)

export const consent = pane(consentSnapshot, 560)
export const consentLight = pane(consentSnapshot, 560, true)
export const consentNarrow = pane(consentSnapshot, 420)

export const permission = pane(permissionSnapshot, 560)
export const permissionLight = pane(permissionSnapshot, 560, true)
export const permissionNarrow = pane(permissionSnapshot, 420)

export const ready = pane(readySnapshot, 560)
export const readyLight = pane(readySnapshot, 560, true)
export const readyNarrow = pane(readySnapshot, 420)

// The shot viewport is 900px tall and cuts the permissions. Shift so the version stays in frame.
function showPanelEnd(frame: HTMLElement): void {
  const end = frame.querySelector('[data-freefall-end]')
  if (!(end instanceof HTMLElement)) {
    return
  }
  const limit = window.innerHeight - 32
  const hidden = end.getBoundingClientRect().bottom - limit
  if (hidden > 0) {
    frame.style.transform = `translateY(${-hidden}px)`
  }
}

export const readyLower = defineFixture({
  width: 560,
  interact: showPanelEnd,
  render: () => <Shown snapshot={readySnapshot} />
})

const jevSavedSnapshot = preview({
  jevKeySaved: true,
  lastDecisionMs: 300,
  requiredRecipients: ['Anthropic', 'TypeSafe'],
  preferences: {
    ...preview().preferences,
    useJev: true,
    acceptedRecipients: ['Anthropic', 'TypeSafe']
  }
})
const jevEmptySnapshot = preview({
  jevKeySaved: false,
  lastDecisionMs: null,
  preferences: { ...preview().preferences, useJev: true }
})

export const jevSaved = pane(jevSavedSnapshot, 560)
export const jevEmpty = pane(jevEmptySnapshot, 560)

function showShortcuts(frame: HTMLElement): void {
  const card = frame.querySelector('#freefall-shortcuts')
  const section = card?.closest('[data-settings-group]')
  if (!(section instanceof HTMLElement)) {
    throw new Error('Atajos group missing')
  }
  const limit = window.innerHeight - 24
  const hidden = section.getBoundingClientRect().bottom - limit
  if (hidden > 0) {
    frame.style.transform = `translateY(${-hidden}px)`
  }
  const painted = section.innerText
  if (!painted.includes('Atajos') || !painted.includes('Sin atajo')) {
    throw new Error('Atajos group is not in Spanish')
  }
  const blurred = [...section.querySelectorAll<HTMLElement>('*')].filter((element) => {
    const style = getComputedStyle(element)
    const shadow = style.textShadow
    const filter = style.filter
    const backdrop = style.backdropFilter
    return (
      (shadow !== '' && shadow !== 'none') ||
      (filter !== '' && filter !== 'none') ||
      (backdrop !== '' && backdrop !== 'none')
    )
  })
  if (blurred.length > 0) {
    const sample = blurred[0]
    const style = getComputedStyle(sample)
    throw new Error(
      `text effect on ${sample.tagName}.${sample.className}: textShadow=${style.textShadow} filter=${style.filter} backdrop=${style.backdropFilter}`
    )
  }
}

function showDictation(frame: HTMLElement): void {
  const card = frame.querySelector('#freefall-jev')
  const section = card instanceof HTMLElement ? card : card?.closest('[data-settings-group]')
  if (!(section instanceof HTMLElement)) {
    throw new Error('Decisiones rápidas group missing')
  }
  const limit = window.innerHeight - 24
  const hidden = section.getBoundingClientRect().bottom - limit
  if (hidden > 0) {
    frame.style.transform = `translateY(${-hidden}px)`
  }
  const painted = section.innerText
  if (!painted.includes('Revisar lo que dicto') || !painted.includes('Claude Haiku (rápido)')) {
    throw new Error('El interruptor de dictado no está en español')
  }
  const blurred = [...section.querySelectorAll<HTMLElement>('*')].filter((element) => {
    const style = getComputedStyle(element)
    const shadow = style.textShadow
    const filter = style.filter
    const backdrop = style.backdropFilter
    return (
      (shadow !== '' && shadow !== 'none') ||
      (filter !== '' && filter !== 'none') ||
      (backdrop !== '' && backdrop !== 'none')
    )
  })
  if (blurred.length > 0) {
    const sample = blurred[0]
    const style = getComputedStyle(sample)
    throw new Error(
      `text effect on ${sample.tagName}.${sample.className}: textShadow=${style.textShadow} filter=${style.filter} backdrop=${style.backdropFilter}`
    )
  }
}

export const dictado = defineFixture({
  width: 560,
  interact: async (frame) => {
    await setRendererUiLanguage('es')
    await new Promise((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(() => resolve(undefined)))
    })
    showDictation(frame)
  },
  render: () => <Shown snapshot={readySnapshot} />
})

function showRemoteOrders(frame: HTMLElement): void {
  const card = frame.querySelector('#freefall-remote')
  const section = card instanceof HTMLElement ? card : card?.closest('[data-settings-group]')
  if (!(section instanceof HTMLElement)) {
    throw new Error('Órdenes de fuera group missing')
  }
  const limit = window.innerHeight - 24
  const hidden = section.getBoundingClientRect().bottom - limit
  if (hidden > 0) {
    frame.style.transform = `translateY(${-hidden}px)`
  }
  const painted = section.innerText
  if (!painted.includes('Aceptar órdenes de Claude y Grok Bot')) {
    throw new Error('El interruptor de órdenes no está en español')
  }
  const blurred = [...section.querySelectorAll<HTMLElement>('*')].filter((element) => {
    const style = getComputedStyle(element)
    const shadow = style.textShadow
    const filter = style.filter
    const backdrop = style.backdropFilter
    return (
      (shadow !== '' && shadow !== 'none') ||
      (filter !== '' && filter !== 'none') ||
      (backdrop !== '' && backdrop !== 'none')
    )
  })
  if (blurred.length > 0) {
    const sample = blurred[0]
    const style = getComputedStyle(sample)
    throw new Error(
      `text effect on ${sample.tagName}.${sample.className}: textShadow=${style.textShadow} filter=${style.filter} backdrop=${style.backdropFilter}`
    )
  }
}

export const ordenes = defineFixture({
  width: 560,
  interact: async (frame) => {
    await setRendererUiLanguage('es')
    await new Promise((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(() => resolve(undefined)))
    })
    showRemoteOrders(frame)
  },
  render: () => <Shown snapshot={readySnapshot} />
})

export const shortcuts = defineFixture({
  width: 560,
  interact: async (frame) => {
    await setRendererUiLanguage('es')
    await new Promise((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(() => resolve(undefined)))
    })
    showShortcuts(frame)
  },
  render: () => <Shown snapshot={readySnapshot} />
})

export const signedOut = pane(signedOutSnapshot, 560)
export const signedOutLight = pane(signedOutSnapshot, 560, true)
export const signedOutNarrow = pane(signedOutSnapshot, 420)
