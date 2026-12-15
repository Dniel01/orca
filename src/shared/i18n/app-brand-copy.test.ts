import { describe, expect, it } from 'vitest'
import { brandCatalog, brandText } from './app-brand-copy'

describe('the app name in interface texts', () => {
  it.each([
    ['Restart Orca to finish.', 'Restart Corner to finish.'],
    ["Orca's settings", "Corner's settings"],
    ['Cerrar Orca', 'Cerrar Corner'],
    ['Abre Orca Mobile', 'Abre Corner Mobile'],
    ['Update Orca on {{host}}', 'Update Corner on {{host}}']
  ])('%s', (text, branded) => {
    expect(brandText(text, 'Corner')).toBe(branded)
  })

  it.each([
    'Orca v{{value0}} está lista.',
    'Orca update',
    'Actualización de Orca',
    'Orca Cloud',
    'Orca Relay requiere una cuenta de Orca.',
    'Sign in to Orca',
    'Turn on Orca Agents in System Settings',
    'Turn on Orca Computer Use',
    '~/Library/Orca/logs',
    'nexus-Orca',
    'OrcaWin',
    'run orca status'
  ])('keeps %s', (text) => {
    expect(brandText(text, 'Corner')).toBe(text)
  })

  it('brands nested catalogs and leaves builds without a name alone', () => {
    const catalog = { Orca: { a: 'Open Orca', b: ['Orca', 'x'] } }
    expect(brandCatalog(catalog, 'Corner')).toEqual({
      Orca: { a: 'Open Corner', b: ['Corner', 'x'] }
    })
    expect(brandCatalog(catalog)).toBe(catalog)
    expect(brandText('Open Orca')).toBe('Open Orca')
  })
})
