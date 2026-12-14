import { describe, expect, it } from 'vitest'
import {
  findGuideTarget,
  listGuideCandidates,
  normalizeGuideText,
  suggestGuideTargets,
  type GuideCandidate
} from './guide-target-search'

const browser: GuideCandidate = {
  guideId: 'right-panel-browser',
  ariaLabel: 'Navegador',
  text: 'Navegador',
  role: 'button',
  interactive: true
}
const artifacts: GuideCandidate = {
  guideId: 'right-panel-artifacts',
  ariaLabel: 'Artefactos',
  role: 'button',
  interactive: true
}
const settings: GuideCandidate = {
  guideId: 'settings',
  ariaLabel: 'Ajustes',
  title: 'Abrir ajustes',
  role: 'button',
  interactive: true
}
const heading: GuideCandidate = {
  text: 'Navegador del proyecto',
  role: 'element',
  interactive: false
}
const newTab: GuideCandidate = { ariaLabel: 'Nueva pestaña', role: 'button', interactive: true }

const all = [heading, browser, artifacts, settings, newTab]

describe('normalizeGuideText', () => {
  it('ignores case, accents and extra spaces', () => {
    expect(normalizeGuideText('  Nueva   PESTAÑA ')).toBe('nueva pestana')
    expect(normalizeGuideText(undefined)).toBe('')
  })
})

describe('findGuideTarget', () => {
  it('prefers an exact data-guide-id', () => {
    expect(findGuideTarget(all, 'right-panel-browser')).toEqual({
      candidate: browser,
      matchedBy: 'guide-id'
    })
  })

  it('matches aria-label or title exactly, without caring about accents or case', () => {
    expect(findGuideTarget(all, 'nueva pestana')?.matchedBy).toBe('label')
    expect(findGuideTarget(all, 'ABRIR AJUSTES')?.candidate).toBe(settings)
  })

  it('falls back to visible text, then to "contains"', () => {
    expect(findGuideTarget(all, 'Navegador del proyecto')).toEqual({
      candidate: heading,
      matchedBy: 'text'
    })
    expect(findGuideTarget(all, 'artefac')).toEqual({ candidate: artifacts, matchedBy: 'contains' })
  })

  it('picks the interactive control over a plain label when both match', () => {
    expect(findGuideTarget(all, 'navega')?.candidate).toBe(browser)
  })

  it('returns null for blank or unknown targets', () => {
    expect(findGuideTarget(all, '   ')).toBeNull()
    expect(findGuideTarget(all, 'Terminal')).toBeNull()
  })
})

describe('suggestGuideTargets', () => {
  it('suggests labels that share words with the request', () => {
    expect(suggestGuideTargets(all, 'pestaña del navegador')).toEqual(
      expect.arrayContaining(['Navegador', 'Nueva pestaña'])
    )
  })

  it('falls back to the named landmarks when nothing is alike', () => {
    expect(suggestGuideTargets(all, 'zzz')).toEqual(['Navegador', 'Artefactos', 'Ajustes'])
  })
})

describe('listGuideCandidates', () => {
  it('lists each control once and filters by label', () => {
    expect(listGuideCandidates([browser, browser, artifacts], undefined)).toHaveLength(2)
    expect(listGuideCandidates(all, 'ajust')).toEqual([settings])
  })
})
