import { defineMethod, type RpcContext } from '../../core'
import { getRuntimeDesktopSurface } from '../../../construction/runtime-desktop-surface'
import {
  GuideListParams,
  GuideStepsParams
} from '../../../../../shared/rpc-contract/guide/guide-params'
import {
  GUIDE_REPLY_CHANNEL,
  GUIDE_REQUEST_CHANNEL,
  type GuideRendererReply,
  type GuideRequest,
  type GuideResult
} from '../../../../../shared/guide/guide-contract'

const NO_WINDOW_MESSAGE =
  'Corner has no open window to show the guide in. Ask the owner to open Corner, then try again.'

/** Guide mode only draws over the owner's window: the request carries no action, so nothing is clicked. */
async function requestGuide(ctx: RpcContext, request: GuideRequest): Promise<GuideResult> {
  const windowId = ctx.runtime.getAuthoritativeWindowId(NO_WINDOW_MESSAGE)
  const reply = await getRuntimeDesktopSurface().requestRenderer<GuideRendererReply>(windowId, {
    channel: GUIDE_REQUEST_CHANNEL,
    replyChannel: GUIDE_REPLY_CHANNEL,
    payload: { request },
    timeoutMs: 10_000,
    timeoutMessage: 'The guide did not answer in time'
  })
  if (reply.error || !reply.result) {
    throw new Error(reply.error ?? 'The guide gave no answer')
  }
  return reply.result
}

export const GUIDE_METHODS = [
  defineMethod({
    name: 'guide.steps',
    permission: 'workspace',
    share: 'not-shared',
    params: GuideStepsParams,
    handler: (params, ctx) =>
      requestGuide(ctx, {
        op: 'steps',
        steps: params.steps,
        ...(params.numbering ? { numbering: params.numbering } : {})
      })
  }),
  defineMethod({
    name: 'guide.list',
    permission: 'workspace',
    share: 'not-shared',
    params: GuideListParams,
    handler: (params, ctx) => requestGuide(ctx, { op: 'list', ...params })
  }),
  defineMethod({
    name: 'guide.clear',
    permission: 'workspace',
    share: 'not-shared',
    params: null,
    handler: (_params, ctx) => requestGuide(ctx, { op: 'clear' })
  })
]
