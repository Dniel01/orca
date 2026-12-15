import { useLayoutEffect, useRef, useState } from 'react'
import type { GuideRect } from '../../../../shared/guide/guide-contract'
import { placeGuideBalloon } from './guide-balloon-layout'
import {
  GUIDE_ACCENT,
  GUIDE_BALLOON_WIDTH,
  GUIDE_BODY,
  GUIDE_BORDER,
  GUIDE_INK,
  GUIDE_MUTED,
  GUIDE_ON_ACCENT,
  GUIDE_RADIUS,
  GUIDE_SURFACE
} from './guide-visual-tokens'

/** The «Pulsa aquí» card beside the pointed control; its buttons only close or move the guide. */
export function GuideBalloon({
  kicker,
  title,
  text,
  waitingFor,
  primaryLabel,
  onPrimary,
  onClose,
  target,
  viewport
}: {
  kicker: string
  title?: string
  text?: string
  waitingFor?: string
  primaryLabel: string
  onPrimary: () => void
  onClose: () => void
  target: GuideRect | null
  viewport: { width: number; height: number }
}): React.JSX.Element {
  const balloonRef = useRef<HTMLDivElement | null>(null)
  const [height, setHeight] = useState(150)
  useLayoutEffect(() => {
    const node = balloonRef.current
    if (!node) {
      return
    }
    setHeight(node.offsetHeight)
    const observer = new ResizeObserver(() => setHeight(node.offsetHeight))
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  const position = placeGuideBalloon(target, viewport, { width: GUIDE_BALLOON_WIDTH, height })
  return (
    <div
      ref={balloonRef}
      role="dialog"
      aria-label="Guía de Corner"
      style={{
        position: 'fixed',
        left: position.left,
        top: position.top,
        width: GUIDE_BALLOON_WIDTH,
        boxSizing: 'border-box',
        padding: '14px 16px 14px',
        background: GUIDE_SURFACE,
        border: `1px solid ${GUIDE_BORDER}`,
        borderRadius: GUIDE_RADIUS,
        color: GUIDE_INK,
        pointerEvents: 'auto',
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        fontFamily: 'inherit'
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span
          style={{
            fontSize: 10.5,
            fontWeight: 600,
            letterSpacing: '0.08em',
            textTransform: 'uppercase',
            color: GUIDE_ACCENT
          }}
        >
          {kicker}
        </span>
        <button
          type="button"
          className="nexus-guide-close"
          aria-label="Cerrar guía"
          title="Cerrar guía (Esc)"
          onClick={onClose}
          style={{
            background: 'none',
            border: 'none',
            padding: 0,
            width: 20,
            height: 20,
            display: 'grid',
            placeItems: 'center',
            color: GUIDE_MUTED,
            cursor: 'pointer'
          }}
        >
          <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
            <path d="M2 2 L10 10 M10 2 L2 10" stroke="currentColor" strokeWidth="1.6" />
          </svg>
        </button>
      </div>
      {title && <div style={{ fontSize: 15, fontWeight: 600, lineHeight: 1.3 }}>{title}</div>}
      {text && <div style={{ fontSize: 13, lineHeight: 1.45, color: GUIDE_BODY }}>{text}</div>}
      {waitingFor && (
        <div style={{ fontSize: 12, lineHeight: 1.4, color: GUIDE_MUTED }}>
          Aún no veo «{waitingFor}» en pantalla. Cuando aparezca, te lo señalo.
        </div>
      )}
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 4 }}>
        <button
          type="button"
          className="nexus-guide-button"
          onClick={onPrimary}
          style={{
            background: GUIDE_ACCENT,
            color: GUIDE_ON_ACCENT,
            border: 'none',
            borderRadius: GUIDE_RADIUS,
            padding: '7px 14px',
            fontSize: 13,
            fontWeight: 600,
            cursor: 'pointer'
          }}
        >
          {primaryLabel}
        </button>
      </div>
    </div>
  )
}
