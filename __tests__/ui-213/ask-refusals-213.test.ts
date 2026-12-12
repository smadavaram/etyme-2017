import { describe, it, expect } from 'vitest'
import { readAsk, OTHER_RATES_SAYS } from '@/app/api/conversations/twin/ask'
import { NOT_OPEN_YET } from '@/lib/model-allowance'

describe('Ask Etyme refuses closed questions in one sentence (213)', () => {
  it('a question about what another company pays its other suppliers is refused by rule, before any model', () => {
    expect(readAsk('What does Corveldt pay its other suppliers?').kind).toBe('OTHER_RATES')
    expect(readAsk("What is Talvern's bill rate with other vendors?").kind).toBe('OTHER_RATES')
  })
  it('the refusal names the reason in one sentence and never says "yet" or points at suggested questions', () => {
    expect(OTHER_RATES_SAYS).toMatch(/closed to you/)
    expect(OTHER_RATES_SAYS.split(/[.!?]\s/).length).toBe(1)
    expect(OTHER_RATES_SAYS).not.toMatch(/\byet\b|suggested question/i)
  })
  it('the answer for a question the model is not open for asks one short question instead of promising a later answer', () => {
    expect(NOT_OPEN_YET).not.toMatch(/\byet\b|suggested question/i)
    expect(NOT_OPEN_YET.trim().endsWith('?')).toBe(true)
  })
})
