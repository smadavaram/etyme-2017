import { describe, it, expect } from 'vitest'
import { HOW_TO_PAY } from '@/components/settings/plan-words'
import { HOW_TO_PAY_SAYS } from '@/lib/money/statement-document'
import { GUIDE_TEXT } from '@/lib/public-site/docs/guides-text'
import { readFileSync } from 'fs'

describe('one payment wording on /pricing, Plan & billing and the statement (decision 216)', () => {
  it('/pricing, Plan & billing and the statement all say "A payment link for every charge"', () => {
    expect(readFileSync('src/lib/public-site/pricing-words.ts', 'utf8')).toContain("'A payment link for every charge'")
    expect(HOW_TO_PAY.startsWith('A payment link for every charge.')).toBe(true)
    expect(HOW_TO_PAY_SAYS.startsWith('A payment link for every charge.')).toBe(true)
  })
  it('no billing screen, statement or published guide tells a customer to pay by bank transfer', () => {
    for (const s of [HOW_TO_PAY, HOW_TO_PAY_SAYS, ...Object.values(GUIDE_TEXT)]) expect(s).not.toMatch(/pay by bank transfer/i)
  })
  it('no published guide carries the "(Owner to confirm.)" mark on the credits refund term', () => {
    for (const s of Object.values(GUIDE_TEXT)) expect(s).not.toContain('(Owner to confirm.)')
  })
})
