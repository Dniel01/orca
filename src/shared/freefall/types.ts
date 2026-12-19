export const FREEFALL_PERMISSIONS = ['screen', 'accessibility', 'microphone', 'speech'] as const

export type FreefallPermissionId = (typeof FREEFALL_PERMISSIONS)[number]
export type FreefallPermissionState = 'granted' | 'missing' | 'not-asked'
export type FreefallProvider = 'claude-cli' | 'cursor-cli' | 'chatgpt'
export type FreefallMode = 'background' | 'drive' | 'guide' | 'dry-run'
export type FreefallCaptureMode = 'screen' | 'app'
export type FreefallPhase = 'off' | 'needs-consent' | 'starting' | 'ready' | 'working' | 'error'
export type FreefallActivity = 'idle' | 'listening' | 'thinking' | 'working' | 'waiting'
export type FreefallAvailability = 'available' | 'unsupported' | 'missing'
export type FreefallUiLanguage = 'es' | 'en'

export type FreefallProblemCode =
  | 'claude-missing'
  | 'claude-signed-out'
  | 'cursor-missing'
  | 'cursor-signed-out'
  | 'codex-missing'
  | 'codex-signed-out'
  | 'plan-limit'
  | 'engine-failed'
  | 'jev-key-invalid'
  | 'unknown'

export type FreefallTalkShortcut = {
  keyCode: number
  control: boolean
  option: boolean
  shift: boolean
  command: boolean
}

/** What the helper receives. `enabled` stays in Corner and is not part of this object. */
export type FreefallSettings = {
  provider: FreefallProvider
  model: string
  /** Null until the person picks one. Control+Space is not filled in. */
  talkShortcut: FreefallTalkShortcut | null
  /**
   * True after the person picks or clears talk.
   * A saved Control+Space without this flag is the old default and is removed.
   */
  talkShortcutChosen: boolean
  /** Null until the user picks one. The pin button still works. */
  pinShortcut: FreefallTalkShortcut | null
  /** Null until the user picks one. Holding the talk shortcut points instead. */
  pointShortcut: FreefallTalkShortcut | null
  language: string
  speakReplies: boolean
  mode: FreefallMode
  driveConsent: boolean
  captureMode: FreefallCaptureMode
  captureApp: string
  acceptedRecipients: string[]
  uiLanguage: FreefallUiLanguage
  /** When omitted on the wire, the helper treats it as on. */
  useJev: boolean
  /** Review dictated names before acting. When omitted, the helper treats it as on. */
  reviewDictation: boolean
  /** Which Claude model reviews a doubtful name. */
  correctionModel: 'haiku' | 'sonnet'
  /**
   * TypeSafe key. Present only on the helper message. Empty when none is saved.
   * Never copied into preferences, the snapshot, or a log.
   */
  jevKey: string
}

export type FreefallPreferences = Omit<FreefallSettings, 'uiLanguage' | 'jevKey'> & {
  enabled: boolean
  /** Off until Dani turns it on. Claude and Grok cannot give Ghost orders while this is off. */
  acceptRemoteOrders: boolean
}

export type FreefallSettingsPatch = Partial<
  Omit<FreefallPreferences, 'acceptedRecipients' | 'enabled'>
>

export type FreefallProblem = {
  code: string
  message: string
}

export type FreefallPermissions = Record<FreefallPermissionId, FreefallPermissionState>

export type FreefallStatus = {
  type: 'status'
  phase: FreefallPhase
  activity: FreefallActivity
  problem: FreefallProblem | null
  requiredRecipients: string[]
  permissions: FreefallPermissions
  shortcutTaken: boolean
  lastResponseMs: number | null
  lastModelMs: number | null
  /** How long the last Jev call took. Null when Jev did not run. */
  lastDecisionMs: number | null
  /** How long the last dictation review took. Null when that review did not run. */
  lastCorrectionMs: number | null
  apps: string[]
  engineVersion: string
}

export type FreefallSnapshot = {
  availability: FreefallAvailability
  preferences: FreefallPreferences
  phase: FreefallPhase | 'unavailable'
  activity: FreefallActivity
  problemCode: FreefallProblemCode | null
  problemMessage: string | null
  requiredRecipients: string[]
  permissions: FreefallPermissions
  shortcutTaken: boolean
  lastResponseMs: number | null
  lastModelMs: number | null
  lastDecisionMs: number | null
  lastCorrectionMs: number | null
  /** True when a TypeSafe key is stored. The key itself never leaves the main process. */
  jevKeySaved: boolean
  apps: string[]
  engineVersion: string
  retryable: boolean
}

export const FREEFALL_PROBLEM_TEXT: Record<FreefallProblemCode, string> = {
  'claude-missing': 'Claude is not installed. Install it and open it once.',
  'claude-signed-out': 'Open a terminal and sign in to Claude once.',
  'cursor-missing': 'Cursor is not installed. Install it and open it once.',
  'cursor-signed-out': 'Open a terminal and sign in to Cursor once.',
  'codex-missing': 'ChatGPT is not installed. Install it and open it once.',
  'codex-signed-out': 'Open a terminal and sign in to ChatGPT once.',
  'plan-limit': "This model's plan is out of quota. Try another model.",
  'engine-failed': "Ghost won't start. Press Retry.",
  'jev-key-invalid': 'The TypeSafe key does not work. Decisions stay with the one already in use.',
  unknown: "Ghost won't start. Press Retry."
}

const PROBLEM_CODES = new Set<string>(Object.keys(FREEFALL_PROBLEM_TEXT))

export function freefallProblemCode(code: string | null | undefined): FreefallProblemCode | null {
  if (!code) {
    return null
  }
  return PROBLEM_CODES.has(code) ? (code as FreefallProblemCode) : 'unknown'
}

export function emptyFreefallPermissions(): FreefallPermissions {
  return {
    screen: 'not-asked',
    accessibility: 'not-asked',
    microphone: 'not-asked',
    speech: 'not-asked'
  }
}
