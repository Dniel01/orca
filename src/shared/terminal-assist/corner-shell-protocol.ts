/** Corner's terminal panel: how the app and its zsh prompt talk without typing anything on screen. */

/** The shell says whether it waits at its prompt (`listo`) or runs something (`ocupado`). */
export const CORNER_SHELL_STATE_OSC = 7717
export const CORNER_SHELL_READY = 'listo'
export const CORNER_SHELL_BUSY = 'ocupado'

/** A key no keyboard sends; zsh reads the folder after it, up to BEL, and moves there without an echo. */
export const CORNER_SHELL_GO_KEY = '\x1b[20777~'

/** Folder a new panel terminal starts in. */
export const CORNER_START_DIR_ENV = 'CORNER_START_DIR'
/** The user's own ZDOTDIR, when they have one. */
export const CORNER_USER_ZDOTDIR_ENV = 'CORNER_USER_ZDOTDIR'

/** Null when the folder has control characters: those could end the message early. */
export function buildSilentGo(path: string): string | null {
  // oxlint-disable-next-line no-control-regex -- Why: control bytes are exactly what must be refused.
  return /[\x00-\x1f\x7f]/.test(path) ? null : `${CORNER_SHELL_GO_KEY}${path}\x07`
}
