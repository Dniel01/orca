import { describe, expect, it } from 'vitest'
import { parseGuideListFlags, parseGuideShowFlags, parseGuideStepsJson } from './guide-args'

const flags = (entries: Record<string, string | boolean>): Map<string, string | boolean> =>
  new Map(Object.entries(entries))

describe('parseGuideShowFlags', () => {
  it('builds one step from --target, --title and --text', () => {
    expect(
      parseGuideShowFlags(
        flags({ target: 'Navegador', title: ' El navegador ', text: 'Pulsa aquí' })
      )
    ).toEqual({ steps: [{ target: 'Navegador', title: 'El navegador', text: 'Pulsa aquí' }] })
  })

  it('adds numbering only when --step and --of come together', () => {
    expect(parseGuideShowFlags(flags({ target: 'Ajustes', step: '2', of: '3' }))).toEqual({
      steps: [{ target: 'Ajustes' }],
      numbering: { step: 2, of: 3 }
    })
    expect(() => parseGuideShowFlags(flags({ target: 'Ajustes', step: '2' }))).toThrow(
      /--step and --of together/
    )
    expect(() => parseGuideShowFlags(flags({ target: 'Ajustes', step: '4', of: '3' }))).toThrow(
      /cannot be greater/
    )
  })

  it('requires a target', () => {
    expect(() => parseGuideShowFlags(flags({ text: 'Pulsa aquí' }))).toThrow(/--target/)
  })
})

describe('parseGuideStepsJson', () => {
  it('accepts a list, a {steps} object and bare targets', () => {
    expect(parseGuideStepsJson('[{"target":"Navegador","text":"Ábrelo"},"Ajustes"]')).toEqual([
      { target: 'Navegador', text: 'Ábrelo' },
      { target: 'Ajustes' }
    ])
    expect(parseGuideStepsJson('{"steps":[{"target":"Artefactos"}]}')).toEqual([
      { target: 'Artefactos' }
    ])
  })

  it('rejects bad JSON, empty lists, missing targets and too many steps', () => {
    expect(() => parseGuideStepsJson('{nope')).toThrow(/not valid JSON/)
    expect(() => parseGuideStepsJson('[]')).toThrow(/non-empty/)
    expect(() => parseGuideStepsJson('[{"text":"hola"}]')).toThrow(/no "target"/)
    expect(() => parseGuideStepsJson(JSON.stringify(Array(13).fill('x')))).toThrow(/at most/)
  })
})

describe('parseGuideListFlags', () => {
  it('passes a filter and a positive limit', () => {
    expect(parseGuideListFlags(flags({ filter: ' nav ', limit: '5' }))).toEqual({
      filter: 'nav',
      limit: 5
    })
    expect(parseGuideListFlags(flags({}))).toEqual({})
    expect(() => parseGuideListFlags(flags({ limit: '0' }))).toThrow()
  })
})
