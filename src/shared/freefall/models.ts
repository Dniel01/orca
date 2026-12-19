import type { FreefallProvider } from './types'

export type FreefallModelId =
  | 'claude-haiku'
  | 'claude-sonnet'
  | 'claude-opus'
  | 'cursor-composer'
  | 'cursor-grok'
  | 'chatgpt'

export type FreefallModelNote = 'recommended' | 'slower'

export type FreefallModelOption = {
  id: FreefallModelId
  provider: FreefallProvider
  model: string
  note: FreefallModelNote | null
}

export const FREEFALL_MODELS: readonly FreefallModelOption[] = [
  { id: 'claude-haiku', provider: 'claude-cli', model: 'haiku', note: 'recommended' },
  { id: 'claude-sonnet', provider: 'claude-cli', model: 'sonnet', note: null },
  { id: 'claude-opus', provider: 'claude-cli', model: 'opus', note: null },
  { id: 'cursor-composer', provider: 'cursor-cli', model: 'composer-2.5-fast', note: 'slower' },
  { id: 'cursor-grok', provider: 'cursor-cli', model: 'grok-4.7-low-fast', note: 'slower' },
  { id: 'chatgpt', provider: 'chatgpt', model: 'default', note: null }
]

export function freefallModelId(prefs: {
  provider: FreefallProvider
  model: string
}): FreefallModelId {
  return (
    FREEFALL_MODELS.find((item) => item.provider === prefs.provider && item.model === prefs.model)
      ?.id ?? 'claude-haiku'
  )
}

export function freefallModelById(id: string): FreefallModelOption | null {
  return FREEFALL_MODELS.find((item) => item.id === id) ?? null
}
