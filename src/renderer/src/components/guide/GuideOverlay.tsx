import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  GUIDE_LIST_DEFAULT_LIMIT,
  type GuideNumbering,
  type GuideRect,
  type GuideRendererRequest,
  type GuideResult,
  type GuideStep
} from '../../../../shared/guide/guide-contract'
import {
  collectGuideCandidates,
  GUIDE_OVERLAY_ATTRIBUTE,
  isGuideElementVisible,
  type GuideDomCandidate
} from './guide-dom-candidates'
import {
  findGuideTarget,
  guideCandidateLabel,
  listGuideCandidates,
  suggestGuideTargets
} from './guide-target-search'
import { GuideBalloon } from './GuideBalloon'
import { GUIDE_ACCENT, GUIDE_CSS, GUIDE_ON_ACCENT, GUIDE_RADIUS } from './guide-visual-tokens'

// NeXus guide mode: points the owner at a real control. It only draws; it never clicks, focuses,
// types or changes anything, and the layer lets every pointer event through to the app.

type GuideSession = { steps: GuideStep[]; index: number; numbering?: GuideNumbering }

const RING_PAD = 6
const RESEARCH_MS = 400

function rectOf(element: HTMLElement): GuideRect {
  const rect = element.getBoundingClientRect()
  return { x: rect.left, y: rect.top, width: rect.width, height: rect.height }
}

function sameRect(left: GuideRect | null, right: GuideRect | null): boolean {
  if (!left || !right) {
    return left === right
  }
  return (
    Math.abs(left.x - right.x) < 0.5 &&
    Math.abs(left.y - right.y) < 0.5 &&
    Math.abs(left.width - right.width) < 0.5 &&
    Math.abs(left.height - right.height) < 0.5
  )
}

function resolveStep(step: GuideStep): GuideDomCandidate | null {
  return findGuideTarget(collectGuideCandidates(), step.target)?.candidate ?? null
}

function answer(request: GuideRendererRequest, run: () => GuideResult): void {
  try {
    window.api.guide.reply({ requestId: request.requestId, result: run() })
  } catch (error) {
    window.api.guide.reply({
      requestId: request.requestId,
      error: error instanceof Error ? error.message : String(error)
    })
  }
}

function CursorGlyph(): React.JSX.Element {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M3 2.5 L3 19.5 L7.6 15.2 L10.6 21.8 L13.6 20.5 L10.7 14 L17 14 Z"
        fill={GUIDE_ACCENT}
        stroke={GUIDE_ON_ACCENT}
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function GuideOverlay(): React.JSX.Element | null {
  const [session, setSession] = useState<GuideSession | null>(null)
  const [rect, setRect] = useState<GuideRect | null>(null)
  const [cursor, setCursor] = useState<{ x: number; y: number } | null>(null)
  const [cursorMoving, setCursorMoving] = useState(false)
  const [, setResizeTick] = useState(0)
  const sessionRef = useRef<GuideSession | null>(null)
  const elementRef = useRef<HTMLElement | null>(null)
  const cursorStartedRef = useRef(false)
  sessionRef.current = session

  const close = useCallback(() => {
    elementRef.current = null
    cursorStartedRef.current = false
    setSession(null)
    setRect(null)
    setCursor(null)
  }, [])

  const advance = useCallback(() => {
    const current = sessionRef.current
    if (!current) {
      return
    }
    if (current.index + 1 >= current.steps.length) {
      close()
      return
    }
    elementRef.current = null
    setSession({ ...current, index: current.index + 1 })
  }, [close])

  // Requests from agents, relayed by main. Each gets exactly one reply.
  useEffect(() => {
    const subscribe = window.api.guide?.onRequest
    if (typeof subscribe !== 'function') {
      return
    }
    return subscribe((incoming) => {
      const request = incoming.request
      if (request.op === 'clear') {
        answer(incoming, () => {
          const cleared = sessionRef.current !== null
          close()
          return { op: 'clear', cleared }
        })
        return
      }
      if (request.op === 'list') {
        answer(incoming, () => {
          const listed = listGuideCandidates(collectGuideCandidates(), request.filter)
          const limit = request.limit ?? GUIDE_LIST_DEFAULT_LIMIT
          return {
            op: 'list',
            total: listed.length,
            items: listed.slice(0, limit).map((candidate) => ({
              label: guideCandidateLabel(candidate),
              ...(candidate.guideId ? { guideId: candidate.guideId } : {}),
              role: candidate.role
            }))
          }
        })
        return
      }
      answer(incoming, () => {
        const candidates = collectGuideCandidates()
        const first = findGuideTarget(candidates, request.steps[0].target)
        if (!first) {
          return {
            op: 'steps',
            status: 'not-found',
            target: request.steps[0].target,
            suggestions: suggestGuideTargets(candidates, request.steps[0].target)
          }
        }
        elementRef.current = first.candidate.element
        setRect(rectOf(first.candidate.element))
        setSession({
          steps: request.steps,
          index: 0,
          ...(request.numbering ? { numbering: request.numbering } : {})
        })
        return {
          op: 'steps',
          status: 'found',
          target: {
            label: guideCandidateLabel(first.candidate),
            ...(first.candidate.guideId ? { guideId: first.candidate.guideId } : {}),
            role: first.candidate.role,
            matchedBy: first.matchedBy,
            rect: rectOf(first.candidate.element)
          },
          steps: request.steps.map((step) => ({
            target: step.target,
            status: findGuideTarget(candidates, step.target) ? 'found' : 'not-visible-yet'
          }))
        }
      })
    })
  }, [close])

  // Follow the target while it moves; find it again when it appears, disappears or changes.
  useEffect(() => {
    if (!session) {
      return
    }
    const step = session.steps[session.index]
    let frame = 0
    let lastSearch = 0
    const tick = (now: number): void => {
      let element = elementRef.current
      if (
        element &&
        (!element.isConnected ||
          (now - lastSearch > RESEARCH_MS && !isGuideElementVisible(element)))
      ) {
        element = null
        elementRef.current = null
      }
      if (!element && now - lastSearch > RESEARCH_MS) {
        lastSearch = now
        element = resolveStep(step)?.element ?? null
        elementRef.current = element
      } else if (element && now - lastSearch > RESEARCH_MS) {
        lastSearch = now
      }
      const next = element ? rectOf(element) : null
      setRect((previous) => (sameRect(previous, next) ? previous : next))
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [session])

  // The cursor glides from where it was to each new step, then sticks to its target.
  const stepIndex = session?.index
  const stepList = session?.steps
  useEffect(() => {
    if (!stepList) {
      return
    }
    setCursorMoving(true)
    const timer = window.setTimeout(() => setCursorMoving(false), 760)
    return () => window.clearTimeout(timer)
  }, [stepIndex, stepList])

  useEffect(() => {
    if (!session || !rect) {
      return
    }
    const tip = {
      x: rect.x + rect.width / 2 + Math.min(rect.width / 4, 14),
      y: rect.y + rect.height / 2 + Math.min(rect.height / 4, 8)
    }
    if (!cursorStartedRef.current) {
      // First appearance: start from the middle of the window so the glide is visible.
      cursorStartedRef.current = true
      setCursor({ x: window.innerWidth / 2, y: window.innerHeight / 2 })
      const frame = requestAnimationFrame(() => setCursor(tip))
      return () => cancelAnimationFrame(frame)
    }
    setCursor((previous) =>
      previous && previous.x === tip.x && previous.y === tip.y ? previous : tip
    )
    return undefined
  }, [rect, session])

  // Pressing the control itself moves the tour on; the click still reaches the app untouched.
  useEffect(() => {
    if (!session) {
      return
    }
    let timer = 0
    const onPointerDown = (event: PointerEvent): void => {
      const element = elementRef.current
      if (element && event.target instanceof Node && element.contains(event.target)) {
        window.clearTimeout(timer)
        timer = window.setTimeout(advance, 350)
      }
    }
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        close()
      }
    }
    const onResize = (): void => setResizeTick((tick) => tick + 1)
    document.addEventListener('pointerdown', onPointerDown, true)
    window.addEventListener('keydown', onKeyDown, true)
    window.addEventListener('resize', onResize)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('pointerdown', onPointerDown, true)
      window.removeEventListener('keydown', onKeyDown, true)
      window.removeEventListener('resize', onResize)
    }
  }, [session, advance, close])

  if (!session) {
    return null
  }

  const step = session.steps[session.index]
  const total = session.numbering?.of ?? session.steps.length
  const position = session.numbering ? session.numbering.step : session.index + 1
  const isLast = session.index + 1 >= session.steps.length
  const kicker = total > 1 ? `Paso ${position} de ${total}` : 'Guía'
  const title = step.title ?? (step.text ? undefined : 'Pulsa aquí')

  // Kept inside the window, so a control flush with an edge still shows its whole ring.
  const ring = rect
    ? (() => {
        const left = Math.max(2, rect.x - RING_PAD)
        const top = Math.max(2, rect.y - RING_PAD)
        const right = Math.min(window.innerWidth - 2, rect.x + rect.width + RING_PAD)
        const bottom = Math.min(window.innerHeight - 2, rect.y + rect.height + RING_PAD)
        return { left, top, width: right - left, height: bottom - top }
      })()
    : null

  return createPortal(
    <div
      {...{ [GUIDE_OVERLAY_ATTRIBUTE]: '' }}
      style={{ position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 2147483000 }}
    >
      <style>{GUIDE_CSS}</style>
      {ring && (
        <div
          className="nexus-guide-ring"
          style={{
            position: 'fixed',
            left: ring.left,
            top: ring.top,
            width: ring.width,
            height: ring.height,
            border: `2px solid ${GUIDE_ACCENT}`,
            borderRadius: GUIDE_RADIUS,
            outline: `2px solid ${GUIDE_ACCENT}`
          }}
        />
      )}
      {rect && cursor && (
        <div
          className={cursorMoving ? 'nexus-guide-move' : undefined}
          style={{
            position: 'fixed',
            left: 0,
            top: 0,
            transform: `translate(${cursor.x - 3}px, ${cursor.y - 2}px)`
          }}
        >
          <CursorGlyph />
        </div>
      )}
      <GuideBalloon
        kicker={kicker}
        title={title}
        text={step.text}
        waitingFor={rect ? undefined : step.target}
        primaryLabel={isLast ? 'Entendido' : 'Siguiente'}
        onPrimary={isLast ? close : advance}
        onClose={close}
        target={rect}
        viewport={{ width: window.innerWidth, height: window.innerHeight }}
      />
    </div>,
    document.body
  )
}
