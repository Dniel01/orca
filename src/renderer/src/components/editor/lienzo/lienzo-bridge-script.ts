// NeXus canvas: the small script the canvas adds to a mockup's page. It draws the hover and
// selection frames and the note pins, reports the picked element's styles, and applies the owner's
// edits live. It never changes the page's own markup but for those edits; the frames and pins live
// in their own layer, which the save never sees (the save rewrites the file, not this page).
export const LIENZO_BRIDGE_SCRIPT = `(function () {
  var ID = 'data-nx-id'
  var mode = 'off'
  var props = []
  var selected = null
  var editing = null
  var pins = []
  var layer = document.createElement('div')
  layer.setAttribute('data-nx-ui', '')
  layer.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483647'
  function box(color, width) {
    var el = document.createElement('div')
    el.style.cssText = 'position:fixed;display:none;box-sizing:border-box;border:' + width + 'px solid ' + color + ';border-radius:2px'
    layer.appendChild(el)
    return el
  }
  var hoverBox = box('rgba(6,182,212,0.55)', 1)
  var selectBox = box('rgb(6,182,212)', 2)
  var tag = document.createElement('div')
  tag.style.cssText = 'position:fixed;display:none;padding:2px 6px;font:600 11px/16px ui-sans-serif,system-ui;color:#04232a;background:rgb(6,182,212);border-radius:4px'
  layer.appendChild(tag)
  var pinLayer = document.createElement('div')
  layer.appendChild(pinLayer)
  function attach() {
    if (!layer.isConnected) document.documentElement.appendChild(layer)
  }
  function post(message) {
    message.source = 'nx-lienzo'
    parent.postMessage(message, '*')
  }
  function owner(node) {
    while (node && node.nodeType === 1) {
      if (node.hasAttribute(ID) && node !== document.documentElement) return node
      node = node.parentElement
    }
    return null
  }
  function bySelector(selector) {
    try { return document.querySelector(selector) } catch (error) { return null }
  }
  function byId(id) {
    return document.querySelector('[' + ID + '="' + id + '"]')
  }
  function place(frame, el) {
    if (!el || !el.isConnected) { frame.style.display = 'none'; return }
    var r = el.getBoundingClientRect()
    frame.style.display = 'block'
    frame.style.left = r.left + 'px'
    frame.style.top = r.top + 'px'
    frame.style.width = Math.max(r.width, 1) + 'px'
    frame.style.height = Math.max(r.height, 1) + 'px'
  }
  function name(el) {
    var label = el.tagName.toLowerCase()
    if (el.id) label += '#' + el.id
    else if (typeof el.className === 'string' && el.className.trim()) label += '.' + el.className.trim().split(/\\s+/)[0]
    return label
  }
  function leaf(el) {
    return el.children.length === 0 && (el.textContent || '').trim().length > 0
  }
  function report(el) {
    var cs = getComputedStyle(el)
    var values = {}
    var inline = {}
    props.forEach(function (prop) {
      values[prop] = cs.getPropertyValue(prop)
      if (el.style && el.style.getPropertyValue(prop)) inline[prop] = el.style.getPropertyValue(prop)
    })
    var parentEl = owner(el.parentElement)
    post({
      type: 'select',
      id: Number(el.getAttribute(ID)),
      parentId: parentEl ? Number(parentEl.getAttribute(ID)) : null,
      label: name(el),
      text: leaf(el) ? (el.textContent || '').trim().slice(0, 200) : null,
      values: values,
      inline: inline
    })
  }
  function select(el) {
    selected = el
    place(selectBox, el)
    if (el) {
      var r = el.getBoundingClientRect()
      tag.textContent = name(el)
      tag.style.display = 'block'
      tag.style.left = r.left + 'px'
      tag.style.top = Math.max(r.top - 20, 0) + 'px'
      report(el)
    } else {
      tag.style.display = 'none'
    }
  }
  function drawPins() {
    pinLayer.textContent = ''
    pins.forEach(function (pin) {
      var el = pin.selector ? bySelector(pin.selector) : byId(pin.id)
      if (!el) return
      var r = el.getBoundingClientRect()
      var dot = document.createElement('div')
      dot.textContent = String(pin.n)
      dot.style.cssText = 'position:fixed;width:22px;height:22px;border-radius:11px 11px 11px 2px;background:' + (pin.client ? '#f59e0b' : '#facc15') + ';color:#1c1917;font:700 11px/22px ui-sans-serif,system-ui;text-align:center;box-shadow:0 1px 2px rgba(0,0,0,0.35)'
      dot.style.left = Math.max(r.right - 11, 0) + 'px'
      dot.style.top = Math.max(r.top - 11, 0) + 'px'
      pinLayer.appendChild(dot)
    })
  }
  function refresh() {
    if (selected) select(selected)
    if (pins.length) drawPins()
  }
  document.addEventListener('mousemove', function (event) {
    if (mode === 'off' || editing) { hoverBox.style.display = 'none'; return }
    var el = owner(event.target)
    place(hoverBox, el === selected ? null : el)
  }, true)
  document.addEventListener('click', function (event) {
    if (mode === 'off' || (editing && editing.contains(event.target))) return
    event.preventDefault()
    event.stopPropagation()
    var el = owner(event.target)
    if (!el) return
    select(el)
    if (mode === 'comment') {
      var r = el.getBoundingClientRect()
      post({ type: 'comment', id: Number(el.getAttribute(ID)), label: name(el), x: r.left + r.width / 2, y: r.bottom })
    }
  }, true)
  document.addEventListener('dblclick', function (event) {
    if (mode !== 'edit') return
    var el = owner(event.target)
    if (!el || !leaf(el)) return
    event.preventDefault()
    editing = el
    el.contentEditable = 'true'
    el.focus()
    el.addEventListener('blur', function done() {
      el.removeEventListener('blur', done)
      el.removeAttribute('contenteditable')
      editing = null
      post({ type: 'text', id: Number(el.getAttribute(ID)), text: el.textContent || '' })
      report(el)
    })
  }, true)
  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && !editing && mode !== 'off') { select(null); post({ type: 'deselect' }) }
    var key = (event.key || '').toLowerCase()
    if ((event.metaKey || event.ctrlKey) && !event.altKey && (key === 's' || (key === 'z' && !editing && !event.shiftKey))) {
      event.preventDefault()
      post({ type: key === 's' ? 'save' : 'undo' })
    }
  }, true)
  function matchScrollTrack() {
    var root = document.documentElement
    var color = 'transparent'
    for (var el = document.elementFromPoint(root.clientWidth - 1, innerHeight / 2); el; el = el.parentElement) {
      var style = getComputedStyle(el)
      if (style.backgroundImage !== 'none') break
      if (style.backgroundColor.indexOf('rgba') !== 0 && style.backgroundColor.indexOf('/') < 0) { color = style.backgroundColor; break }
    }
    root.style.setProperty('--nx-scroll-track', color)
  }
  matchScrollTrack()
  window.addEventListener('load', matchScrollTrack)
  window.addEventListener('resize', matchScrollTrack)
  window.addEventListener('scroll', refresh, true)
  window.addEventListener('resize', refresh)
  window.addEventListener('message', function (event) {
    var data = event.data
    if (!data || data.source !== 'nx-lienzo-host') return
    attach()
    if (data.type === 'mode') {
      mode = data.mode
      document.documentElement.style.cursor = mode === 'off' ? '' : (mode === 'comment' ? 'copy' : 'default')
      if (mode === 'off') { hoverBox.style.display = 'none'; select(null) }
    } else if (data.type === 'props') {
      props = data.props
    } else if (data.type === 'style') {
      var target = byId(data.id)
      if (!target) return
      if (data.value === null) target.style.removeProperty(data.property)
      else target.style.setProperty(data.property, data.value)
      if (target === selected) select(target)
    } else if (data.type === 'select') {
      select(data.selector ? bySelector(data.selector) : data.id === null ? null : byId(data.id))
    } else if (data.type === 'pins') {
      pins = data.pins
      drawPins()
    }
  })
  attach()
  post({ type: 'ready' })
})()`
