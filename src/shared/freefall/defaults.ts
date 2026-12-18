import { FREEFALL_MODELS } from './models'
import { normalizeRecipients } from './recipients'
import type {
  FreefallCaptureMode,
  FreefallMode,
  FreefallPreferences,
  FreefallProvider,
  FreefallSettings,
  FreefallTalkShortcut,
  FreefallUiLanguage
} from './types'

const MODES = new Set<FreefallMode>(['background', 'drive', 'guide', 'dry-run'])
const CAPTURE_MODES = new Set<FreefallCaptureMode>(['screen', 'app'])

export function defaultFreefallShortcut(): FreefallTalkShortcut {
  return { keyCode: 49, control: true, option: false, shift: false, command: false }
}

export function defaultFreefallPreferences(): FreefallPreferences {
  return {
    enabled: false,
    provider: 'claude-cli',
    model: 'haiku',
    talkShortcut: defaultFreefallShortcut(),
    language: 'es',
    speakReplies: false,
    mode: 'background',
    driveConsent: false,
    captureMode: 'screen',
    captureApp: '',
    acceptedRecipients: [],
    useJev: true
  }
}

export function freefallUiLanguage(language: string | undefined): FreefallUiLanguage {
  return language?.toLowerCase().startsWith('es') ? 'es' : 'en'
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function modelChoice(
  provider: unknown,
  model: unknown
): { provider: FreefallProvider; model: string } {
  const match = FREEFALL_MODELS.find((item) => item.provider === provider && item.model === model)
  if (match) {
    return { provider: match.provider, model: match.model }
  }
  return { provider: 'claude-cli', model: 'haiku' }
}

function languageChoice(value: unknown): string {
  if (value === '') {
    return ''
  }
  if (typeof value === 'string' && /^[a-z]{2}(-[A-Za-z0-9]+)*$/.test(value)) {
    return value
  }
  return 'es'
}

function shortcutChoice(value: unknown): FreefallTalkShortcut {
  if (!isRecord(value) || typeof value.keyCode !== 'number') {
    return defaultFreefallShortcut()
  }
  const keyCode = value.keyCode
  if (!Number.isInteger(keyCode) || keyCode <= 0 || keyCode > 255 || keyCode === 53) {
    return defaultFreefallShortcut()
  }
  return {
    keyCode,
    control: value.control === true,
    option: value.option === true,
    shift: value.shift === true,
    command: value.command === true
  }
}

/**
 * The second argument, when passed, is the recipient list that gets stored.
 * A settings patch cannot grow that list by including its own copy.
 */
export function resolveFreefallPreferences(
  value: unknown,
  acceptedRecipients?: readonly string[]
): FreefallPreferences {
  const raw = isRecord(value) ? value : {}
  const model = modelChoice(raw.provider, raw.model)
  const mode = MODES.has(raw.mode as FreefallMode) ? (raw.mode as FreefallMode) : 'background'
  const captureMode = CAPTURE_MODES.has(raw.captureMode as FreefallCaptureMode)
    ? (raw.captureMode as FreefallCaptureMode)
    : 'screen'
  return {
    enabled: raw.enabled === true,
    provider: model.provider,
    model: model.model,
    talkShortcut: shortcutChoice(raw.talkShortcut),
    language: languageChoice(raw.language),
    speakReplies: raw.speakReplies === true,
    mode,
    driveConsent: raw.driveConsent === true,
    captureMode,
    captureApp: typeof raw.captureApp === 'string' ? raw.captureApp : '',
    useJev: raw.useJev !== false,
    acceptedRecipients:
      acceptedRecipients !== undefined
        ? normalizeRecipients(acceptedRecipients)
        : normalizeRecipients(raw.acceptedRecipients)
  }
}

export function freefallSettingsPayload(
  prefs: FreefallPreferences,
  uiLanguage: FreefallUiLanguage,
  jevKey = ''
): { type: 'settings'; settings: FreefallSettings } {
  return {
    type: 'settings',
    settings: {
      provider: prefs.provider,
      model: prefs.model,
      talkShortcut: prefs.talkShortcut,
      language: prefs.language,
      speakReplies: prefs.speakReplies,
      mode: prefs.mode,
      driveConsent: prefs.driveConsent,
      captureMode: prefs.captureMode,
      captureApp: prefs.captureApp,
      acceptedRecipients: prefs.acceptedRecipients,
      uiLanguage,
      useJev: prefs.useJev,
      jevKey
    }
  }
}
