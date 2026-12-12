// Adapted from Traycer's wireframe preview (clients/gui-app/src/editor-core/nodes/wireframe/wireframe-iframe.tsx).
// Copyright (c) 2026 Traycer AI. MIT License: https://github.com/traycerai/traycer/blob/main/LICENSE

/**
 * Sandboxed mockup frame. `allow-scripts` keeps the mockup's own interactions; omitting
 * `allow-same-origin` gives it an opaque origin, so its scripts cannot reach NeXus' DOM,
 * storage or cookies, navigate the window, submit forms or open popups.
 */
export function MaquetaFrame({
  html,
  title,
  width,
  height
}: {
  html: string
  title: string
  width: number | '100%'
  height: number | '100%'
}): React.JSX.Element {
  return (
    <iframe
      title={title}
      sandbox="allow-scripts"
      srcDoc={html}
      className="block border-0 bg-white"
      style={{
        width: width === '100%' ? '100%' : `${width}px`,
        height: height === '100%' ? '100%' : `${height}px`
      }}
    />
  )
}
