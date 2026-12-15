import type { GuideResult } from '../../shared/guide/guide-contract'
import type { CommandHandler, HandlerContext } from '../dispatch/dispatch'
import { readStdin } from '../arguments/flag-or-stdin-payload'
import { getOptionalStringFlag } from '../arguments/flags'
import { printResult } from '../output/command-result-output'
import { RuntimeClientError } from '../runtime/connection/types'
import {
  parseGuideListFlags,
  parseGuideShowFlags,
  parseGuideStepsJson,
  type GuideStepsCall
} from './guide-args'

/** Plain text for agents; `--json` gives the whole result. */
export function formatGuideResult(result: GuideResult): string {
  switch (result.op) {
    case 'steps': {
      if (result.status === 'not-found') {
        const hint =
          result.suggestions.length > 0
            ? `Visible now that look close: ${result.suggestions.map((label) => `"${label}"`).join(', ')}.`
            : 'Nothing close is visible; tell the owner what to open first, then try again.'
        return `not-found: "${result.target}" is not visible in Corner right now. ${hint}`
      }
      const later = result.steps.filter((step) => step.status === 'not-visible-yet')
      const lines = [
        `found: pointing at "${result.target.label}" (${result.target.role}, matched by ${result.target.matchedBy}).`
      ]
      if (later.length > 0) {
        lines.push(
          `Not visible yet (will be pointed at once they appear): ${later.map((step) => `"${step.target}"`).join(', ')}.`
        )
      }
      return lines.join('\n')
    }
    case 'list':
      return result.items.length === 0
        ? 'No controls visible.'
        : [
            ...result.items.map(
              (item) => `${item.guideId ? `[${item.guideId}] ` : ''}${item.label} (${item.role})`
            ),
            ...(result.total > result.items.length
              ? [`… ${result.total - result.items.length} more; use --filter or --limit.`]
              : [])
          ].join('\n')
    case 'clear':
      return result.cleared ? 'Guide closed.' : 'No guide was showing.'
  }
}

async function callSteps(ctx: HandlerContext, call: GuideStepsCall): Promise<void> {
  const response = await ctx.client.call<GuideResult>('guide.steps', call)
  printResult(response, ctx.json, formatGuideResult)
}

async function readStepsInput(ctx: HandlerContext): Promise<string> {
  const inline = getOptionalStringFlag(ctx.flags, 'steps')
  if (inline) {
    return inline
  }
  if (process.stdin.isTTY) {
    throw new RuntimeClientError(
      'invalid_argument',
      'Missing --steps. Pass a JSON list like [{"target":"Navegador","title":"…","text":"…"}] or pipe it on stdin.'
    )
  }
  return readStdin('guide steps')
}

export const GUIDE_HANDLERS: Record<string, CommandHandler> = {
  'guide show': async (ctx) => callSteps(ctx, parseGuideShowFlags(ctx.flags)),
  'guide steps': async (ctx) =>
    callSteps(ctx, { steps: parseGuideStepsJson(await readStepsInput(ctx)) }),
  'guide list': async (ctx) => {
    const response = await ctx.client.call<GuideResult>(
      'guide.list',
      parseGuideListFlags(ctx.flags)
    )
    printResult(response, ctx.json, formatGuideResult)
  },
  'guide clear': async (ctx) => {
    const response = await ctx.client.call<GuideResult>('guide.clear', {})
    printResult(response, ctx.json, formatGuideResult)
  }
}
