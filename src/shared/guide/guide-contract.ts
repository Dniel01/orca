/** NeXus guide mode: an agent points the owner at a real control of the app. It only shows; it never
 *  clicks, focuses, types or changes anything. Main relays each request to the renderer, which draws. */

export const GUIDE_REQUEST_CHANNEL = 'guide:request'
export const GUIDE_REPLY_CHANNEL = 'guide:reply'

export const GUIDE_MAX_STEPS = 12
export const GUIDE_MAX_TEXT = 400
export const GUIDE_MAX_TARGET = 120
export const GUIDE_LIST_DEFAULT_LIMIT = 80

export type GuideStep = {
  /** A data-guide-id, an aria-label/title, or the visible text of the control. */
  target: string
  title?: string
  text?: string
}

/** Display numbering when an agent shows one step of a tour it drives itself. */
export type GuideNumbering = { step: number; of: number }

export type GuideRequest =
  | { op: 'steps'; steps: GuideStep[]; numbering?: GuideNumbering }
  | { op: 'list'; filter?: string; limit?: number }
  | { op: 'clear' }

export type GuideMatchKind = 'guide-id' | 'label' | 'text' | 'contains'

export type GuideRect = { x: number; y: number; width: number; height: number }

export type GuideTargetInfo = {
  label: string
  guideId?: string
  role: string
  matchedBy: GuideMatchKind
  rect: GuideRect
}

export type GuideStepStatus = { target: string; status: 'found' | 'not-visible-yet' }

export type GuideListItem = { label: string; guideId?: string; role: string }

export type GuideResult =
  | {
      op: 'steps'
      status: 'found'
      target: GuideTargetInfo
      steps: GuideStepStatus[]
    }
  | { op: 'steps'; status: 'not-found'; target: string; suggestions: string[] }
  | { op: 'list'; items: GuideListItem[]; total: number }
  | { op: 'clear'; cleared: boolean }

export type GuideRendererRequest = { requestId: string; request: GuideRequest }
export type GuideRendererReply = { requestId: string; result?: GuideResult; error?: string }
