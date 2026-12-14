import {
  GUIDE_MAX_STEPS,
  GUIDE_MAX_TARGET,
  GUIDE_MAX_TEXT,
  type GuideNumbering,
  type GuideStep
} from '../../shared/guide/guide-contract'
import {
  getOptionalPositiveIntegerFlag,
  getOptionalStringFlag,
  getRequiredStringFlag
} from '../arguments/flags'
import { RuntimeClientError } from '../runtime/connection/types'

export type GuideStepsCall = { steps: GuideStep[]; numbering?: GuideNumbering }

function invalid(message: string): never {
  throw new RuntimeClientError('invalid_argument', message)
}

function cleanText(value: unknown, field: string, max: number): string | undefined {
  if (value === undefined || value === null) {
    return undefined
  }
  if (typeof value !== 'string') {
    invalid(`Guide step ${field} must be text.`)
  }
  const trimmed = value.trim()
  if (trimmed.length > max) {
    invalid(`Guide step ${field} is longer than ${max} characters.`)
  }
  return trimmed.length > 0 ? trimmed : undefined
}

function toStep(raw: unknown, index: number): GuideStep {
  if (typeof raw === 'string') {
    return toStep({ target: raw }, index)
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    invalid(`Guide step ${index + 1} must be an object with a "target".`)
  }
  const record = raw as Record<string, unknown>
  const target = cleanText(record.target, 'target', GUIDE_MAX_TARGET)
  if (!target) {
    invalid(`Guide step ${index + 1} has no "target": name the button, tab or field to point at.`)
  }
  const title = cleanText(record.title, 'title', GUIDE_MAX_TEXT)
  const text = cleanText(record.text, 'text', GUIDE_MAX_TEXT)
  return { target, ...(title ? { title } : {}), ...(text ? { text } : {}) }
}

/** `--steps` JSON: a list of steps (or `{ "steps": [...] }`), each `{target, title?, text?}` or a bare target. */
export function parseGuideStepsJson(raw: string): GuideStep[] {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    invalid(
      '--steps is not valid JSON. Pass a list like [{"target":"Navegador","text":"Pulsa aquí"}].'
    )
  }
  const list =
    typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
      ? (parsed as { steps?: unknown }).steps
      : parsed
  if (!Array.isArray(list) || list.length === 0) {
    invalid('--steps must be a non-empty list of steps.')
  }
  if (list.length > GUIDE_MAX_STEPS) {
    invalid(`A guide has at most ${GUIDE_MAX_STEPS} steps.`)
  }
  return list.map(toStep)
}

/** `orca guide show`: one step, optionally numbered as part of a tour the agent drives. */
export function parseGuideShowFlags(flags: Map<string, string | boolean>): GuideStepsCall {
  const step = toStep(
    {
      target: getRequiredStringFlag(flags, 'target'),
      title: getOptionalStringFlag(flags, 'title'),
      text: getOptionalStringFlag(flags, 'text')
    },
    0
  )
  const position = getOptionalPositiveIntegerFlag(flags, 'step')
  const of = getOptionalPositiveIntegerFlag(flags, 'of')
  if ((position === undefined) !== (of === undefined)) {
    invalid('Pass --step and --of together, for example --step 2 --of 3.')
  }
  if (position !== undefined && of !== undefined) {
    if (position > of) {
      invalid('--step cannot be greater than --of.')
    }
    return { steps: [step], numbering: { step: position, of } }
  }
  return { steps: [step] }
}

/** `orca guide list`: optional filter and a positive limit. */
export function parseGuideListFlags(flags: Map<string, string | boolean>): {
  filter?: string
  limit?: number
} {
  const filter = getOptionalStringFlag(flags, 'filter')?.trim()
  const limit = getOptionalPositiveIntegerFlag(flags, 'limit')
  return { ...(filter ? { filter } : {}), ...(limit ? { limit } : {}) }
}
