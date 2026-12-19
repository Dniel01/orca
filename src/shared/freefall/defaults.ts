import { FREEFALL_MODELS } from './models'
import { normalizeRecipients } from './recipients'
import type {
  FreefallCaptureMode,
  FreefallMode,
  FreefallPreferences,
  FreefallProvider,
  FreefallSettings,
  FreefallSettingsPatch,
  FreefallTalkShortcut,
  FreefallUiLanguage
} from './types'

const MODES = new Set<FreefallMode>(['background', 'drive', 'guide', 'dry-run'])
const CAPTURE_MODES = new Set<FreefallCaptureMode>(['screen', 'app'])

/** The old factory talk chord, Control+Space. It is not a default anymore. */
export function defaultFreefallShortcut(): FreefallTalkShortcut {
  return { keyCode: 49, control: true, option: false, shift: false, command: false }
}

export { macosUsesFreefallShortcut } from './macos-chords'

export function sameFreefallShortcut(a: FreefallTalkShortcut, b: FreefallTalkShortcut): boolean {
  return (
    a.keyCode === b.keyCode &&
    a.control === b.control &&
    a.option === b.option &&
    a.shift === b.shift &&
    a.command === b.command
  )
}

export type FreefallShortcutField = 'talkShortcut' | 'pinShortcut' | 'pointShortcut'

/** True when `next` is already the talk, pin, or point shortcut on another row. */
export function freefallShortcutConflicts(
  current: Pick<FreefallPreferences, FreefallShortcutField>,
  field: FreefallShortcutField,
  next: FreefallTalkShortcut
): boolean {
  const others: (FreefallTalkShortcut | null)[] =
    field === 'talkShortcut'
      ? [current.pinShortcut, current.pointShortcut]
      : field === 'pinShortcut'
        ? [current.talkShortcut, current.pointShortcut]
        : [current.talkShortcut, current.pinShortcut]
  return others.some((other) => other !== null && sameFreefallShortcut(other, next))
}

export function defaultFreefallPreferences(): FreefallPreferences {
  return {
    enabled: false,
    provider: 'claude-cli',
    model: 'haiku',
    talkShortcut: null,
    talkShortcutChosen: false,
    pinShortcut: null,
    pointShortcut: null,
    language: 'es',
    speakReplies: false,
    mode: 'background',
    driveConsent: false,
    captureMode: 'screen',
    captureApp: '',
    acceptedRecipients: [],
    useJev: true,
    reviewDictation: true,
    correctionModel: 'haiku',
    acceptRemoteOrders: false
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

function readShortcut(value: unknown): FreefallTalkShortcut | null {
  if (!isRecord(value) || typeof value.keyCode !== 'number') {
    return null
  }
  const keyCode = value.keyCode
  if (!Number.isInteger(keyCode) || keyCode <= 0 || keyCode > 255 || keyCode === 53) {
    return null
  }
  return {
    keyCode,
    control: value.control === true,
    option: value.option === true,
    shift: value.shift === true,
    command: value.command === true
  }
}

function isLegacyDefaultTalk(shortcut: FreefallTalkShortcut): boolean {
  return sameFreefallShortcut(shortcut, defaultFreefallShortcut())
}

/**
 * Missing talk stays empty. Control+Space is removed unless the person chose it.
 * Any other saved shortcut is kept.
 */
function resolveTalkShortcut(
  value: unknown,
  chosen: unknown
): { talkShortcut: FreefallTalkShortcut | null; talkShortcutChosen: boolean } {
  const flagged = chosen === true
  if (value == null) {
    return { talkShortcut: null, talkShortcutChosen: flagged }
  }
  const read = readShortcut(value)
  if (!read) {
    return { talkShortcut: null, talkShortcutChosen: flagged }
  }
  if (!flagged && isLegacyDefaultTalk(read)) {
    return { talkShortcut: null, talkShortcutChosen: false }
  }
  return { talkShortcut: read, talkShortcutChosen: true }
}

/** Missing or unusable means no shortcut. It does not invent one. */
function optionalShortcut(value: unknown): FreefallTalkShortcut | null {
  if (value == null) {
    return null
  }
  return readShortcut(value)
}

/**
 * A row that repeats another Freefall shortcut is left as it was.
 * The new value is not stored.
 */
export function shortcutPatchWithoutDuplicates(
  current: FreefallPreferences,
  patch: FreefallSettingsPatch
): FreefallSettingsPatch {
  const next: FreefallSettingsPatch = { ...patch }
  if (next.talkShortcut && freefallShortcutConflicts(current, 'talkShortcut', next.talkShortcut)) {
    delete next.talkShortcut
  }
  const talkShortcut = next.talkShortcut === undefined ? current.talkShortcut : next.talkShortcut
  if (
    next.pinShortcut &&
    freefallShortcutConflicts(
      {
        talkShortcut,
        pinShortcut: current.pinShortcut,
        pointShortcut: current.pointShortcut
      },
      'pinShortcut',
      next.pinShortcut
    )
  ) {
    delete next.pinShortcut
  }
  const pinShortcut = next.pinShortcut === undefined ? current.pinShortcut : next.pinShortcut
  if (
    next.pointShortcut &&
    freefallShortcutConflicts(
      { talkShortcut, pinShortcut, pointShortcut: current.pointShortcut },
      'pointShortcut',
      next.pointShortcut
    )
  ) {
    delete next.pointShortcut
  }
  return next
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
  const talk = resolveTalkShortcut(raw.talkShortcut, raw.talkShortcutChosen)
  const talkShortcut = talk.talkShortcut
  let pinShortcut = optionalShortcut(raw.pinShortcut)
  let pointShortcut = optionalShortcut(raw.pointShortcut)
  if (pinShortcut && talkShortcut && sameFreefallShortcut(pinShortcut, talkShortcut)) {
    pinShortcut = null
  }
  if (
    pointShortcut &&
    ((talkShortcut && sameFreefallShortcut(pointShortcut, talkShortcut)) ||
      (pinShortcut !== null && sameFreefallShortcut(pointShortcut, pinShortcut)))
  ) {
    pointShortcut = null
  }
  return {
    enabled: raw.enabled === true,
    provider: model.provider,
    model: model.model,
    talkShortcut,
    talkShortcutChosen: talk.talkShortcutChosen,
    pinShortcut,
    pointShortcut,
    language: languageChoice(raw.language),
    speakReplies: raw.speakReplies === true,
    mode,
    driveConsent: raw.driveConsent === true,
    captureMode,
    captureApp: typeof raw.captureApp === 'string' ? raw.captureApp : '',
    useJev: raw.useJev !== false,
    reviewDictation: raw.reviewDictation !== false,
    correctionModel: raw.correctionModel === 'sonnet' ? 'sonnet' : 'haiku',
    acceptRemoteOrders: raw.acceptRemoteOrders === true,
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
      talkShortcutChosen: prefs.talkShortcutChosen,
      pinShortcut: prefs.pinShortcut,
      pointShortcut: prefs.pointShortcut,
      language: prefs.language,
      speakReplies: prefs.speakReplies,
      mode: prefs.mode,
      driveConsent: prefs.driveConsent,
      captureMode: prefs.captureMode,
      captureApp: prefs.captureApp,
      acceptedRecipients: prefs.acceptedRecipients,
      uiLanguage,
      useJev: prefs.useJev,
      reviewDictation: prefs.reviewDictation,
      correctionModel: prefs.correctionModel,
      jevKey
    }
  }
}
