import { CORNER_OFFERS_APP_RAIL } from '../corner/corner-feature-defaults'
import type { GlobalSettings } from './global-settings-types'

export const DEFAULT_EXPERIMENTAL_SETTINGS = {
  // Why: off keeps the cosmetic overlay unmounted for users who never opt in.
  experimentalPet: false,
  experimentalActivity: false,
  experimentalActivityDefaultedOffForAllUsers: true,
  experimentalAgentHibernation: false,
  experimentalSharedCodexServers: false,
  agentHibernationIdleMs: 30 * 60 * 1000,
  experimentalNewWorktreeCardStyle: true,
  experimentalWorktreeCardV2: true,
  // Corner: off until chosen in Settings. Upstream turns them on for new profiles only; saved profiles without a choice keep both off (keepAppRailAndActivityCenterOffForExistingProfiles).
  experimentalAppRail: CORNER_OFFERS_APP_RAIL,
  experimentalActivityCenter: CORNER_OFFERS_APP_RAIL,
  experimentalEphemeralVms: false,
  experimentalBunAotRuntime: false,
  experimentalWslHosts: true,
  // Fresh profiles start past both one-shot WSL rollouts, so nothing in them reads as pre-rollout.
  experimentalWslHostsDefaultedOn: true,
  wslDriveLegacyGitRepoIds: [],
  experimentalOrchestrationPanel: false
} satisfies Partial<GlobalSettings>
