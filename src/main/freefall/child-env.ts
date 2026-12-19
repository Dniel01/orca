import { CLAUDE_AUTH_ENV_VARS } from '../claude-accounts/runtime-auth/environment'
import { stripInheritedAgentSessionEnv } from '../../shared/agent-launch/startup/parent-agent-session-env'

const SECRET_ENV_KEY = /(API_KEY|AUTH_TOKEN|API_TOKEN|ACCESS_TOKEN|_SECRET|_PASSWORD|_CREDENTIAL)/i

export function freefallChildEnv(
  source: Record<string, string | undefined>
): Record<string, string> {
  const env: NodeJS.ProcessEnv = { ...source }
  stripInheritedAgentSessionEnv(env)
  for (const key of CLAUDE_AUTH_ENV_VARS) {
    delete env[key]
  }
  for (const key of Object.keys(env)) {
    if (SECRET_ENV_KEY.test(key)) {
      delete env[key]
    }
  }
  const cleaned: Record<string, string> = {}
  for (const [key, value] of Object.entries(env)) {
    if (typeof value === 'string') {
      cleaned[key] = value
    }
  }
  return cleaned
}
