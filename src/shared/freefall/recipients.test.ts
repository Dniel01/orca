import { describe, expect, it } from 'vitest'
import { acceptShownRecipients, joinRecipients } from './recipients'

describe('acceptShownRecipients', () => {
  it('adds only the recipients that were on screen', () => {
    expect(acceptShownRecipients(['Anthropic'], ['OpenAI'], ['OpenAI'])).toEqual([
      'Anthropic',
      'OpenAI'
    ])
    expect(acceptShownRecipients(['Anthropic'], ['Anthropic'], ['Anthropic'])).toEqual([
      'Anthropic'
    ])
  })

  it('does nothing when the shown list is not the current one', () => {
    expect(acceptShownRecipients(['Anthropic'], ['OpenAI'], ['Anthropic'])).toBeNull()
    expect(acceptShownRecipients(['Anthropic'], ['Anthropic', 'OpenAI'], ['OpenAI'])).toBeNull()
  })

  it('joins names for the consent sentence', () => {
    expect(joinRecipients(['Anthropic'], 'es')).toBe('Anthropic')
    expect(joinRecipients(['Anthropic', 'OpenAI'], 'es')).toBe('Anthropic y OpenAI')
    expect(joinRecipients(['Anthropic', 'OpenAI'], 'en')).toBe('Anthropic and OpenAI')
  })
})
