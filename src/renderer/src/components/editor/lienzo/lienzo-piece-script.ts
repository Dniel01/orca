// NeXus: runs inside a mockup shown in a chat reply. With a selector it keeps only that element
// visible (on the page's own background, with its own styles and behavior) and reports where it is,
// so the host can crop the frame to it. Without one it reports the first screen.
export function lienzoPieceScript(select: string | null): string {
  return `(function () {
  var SELECT = ${JSON.stringify(select)}
  var PAD = 16
  function post(message) {
    message.source = 'nx-piece'
    parent.postMessage(message, '*')
  }
  function measure() {
    if (SELECT === null) {
      post({ type: 'piece', x: 0, y: 0, width: document.documentElement.clientWidth, height: Math.min(window.innerHeight, document.documentElement.scrollHeight) })
      return
    }
    var el = null
    try { el = document.querySelector(SELECT) } catch (error) { el = null }
    if (!el) { post({ type: 'missing' }); return }
    el.setAttribute('data-nx-piece', '')
    var r = el.getBoundingClientRect()
    window.scrollTo(window.scrollX + r.left - PAD, window.scrollY + r.top - PAD)
    r = el.getBoundingClientRect()
    post({ type: 'piece', x: r.left - PAD, y: r.top - PAD, width: r.width + PAD * 2, height: r.height + PAD * 2 })
  }
  if (SELECT !== null) {
    var style = document.createElement('style')
    style.textContent = 'body * { visibility: hidden !important; } [data-nx-piece], [data-nx-piece] * { visibility: visible !important; }'
    document.head.appendChild(style)
  }
  var queued = false
  function later() {
    if (queued) return
    queued = true
    requestAnimationFrame(function () { queued = false; measure() })
  }
  window.addEventListener('load', later)
  window.addEventListener('resize', later)
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(later)
  if (window.ResizeObserver) new ResizeObserver(later).observe(document.documentElement)
  later()
})()`
}
