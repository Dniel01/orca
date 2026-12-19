import type { FreefallPreferences } from './types'

export type FreefallGlobalSettings = {
  /** Freefall helper preferences. Absent means the defaults, with the helper off. */
  freefall?: FreefallPreferences
}
