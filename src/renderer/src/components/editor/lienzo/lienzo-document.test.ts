// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { applyLienzoEdits, isLienzoPath, lienzoPage, nextVersionName } from './lienzo-document'

const SOURCE = `<!DOCTYPE html>
<html><head><title>x</title><style>.hero{background:url(bg.png)}</style></head>
<body><main><h1 class="hero">Hola</h1><p style="color: red">Texto</p><img src="logo.png"></main></body></html>`

describe('lienzo document', () => {
  it('writes an edit made on the page back onto the same element of the file', async () => {
    const page = await lienzoPage(SOURCE, new Map(), async () => null)
    const id = Number(/<h1[^>]*data-nx-id="(\d+)"/.exec(page)?.[1])
    const saved = applyLienzoEdits(
      SOURCE,
      new Map([[id, { styles: { 'border-radius': '12px' }, text: 'Adiós' }]])
    )
    expect(saved).toContain('<h1 class="hero" style="border-radius: 12px;">Adiós</h1>')
    expect(saved).not.toContain('data-nx-id')
    expect(saved.startsWith('<!DOCTYPE html>')).toBe(true)
  })

  it('removes a style and drops an empty style attribute', async () => {
    const page = await lienzoPage(SOURCE, new Map(), async () => null)
    const id = Number(/<p[^>]*data-nx-id="(\d+)"/.exec(page)?.[1])
    const saved = applyLienzoEdits(SOURCE, new Map([[id, { styles: { color: null } }]]))
    expect(saved).toContain('<p>Texto</p>')
  })

  it('inlines relative assets and adds the bridge only to the shown page', async () => {
    const page = await lienzoPage(SOURCE, new Map(), async (path) =>
      path === 'logo.png' || path === 'bg.png' ? 'data:image/png;base64,AA==' : null
    )
    expect(page).toContain('src="data:image/png;base64,AA=="')
    expect(page).toContain('url("data:image/png;base64,AA==")')
    expect(page).toContain('data-nx-bridge')
  })

  it('knows which files open on the canvas and names versions in order', () => {
    expect(isLienzoPath('/p/.artefactos/landing/index.html')).toBe(true)
    expect(isLienzoPath('/p/.artefactos/landing/v3.html')).toBe(false)
    expect(isLienzoPath('/p/src/index.html')).toBe(false)
    expect(isLienzoPath('/p/home.lienzo.html')).toBe(true)
    expect(nextVersionName(['index.html', 'v1.html', 'v4.html'])).toBe('v5.html')
  })
})
