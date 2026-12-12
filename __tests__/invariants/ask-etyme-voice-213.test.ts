import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { readAsk as askOf, rolloffSays, unpaidSays, VOICE_RULES, MODEL_SYSTEM, SOLVE_THEIR_PROBLEM } from '@/app/api/conversations/twin/ask'
import { NOT_OPEN_YET } from '@/lib/model-allowance'

describe('Ask Etyme voice: short, crisp, direct, kind (decision 213)', () => {
  it('no answer ends with "Checked just now."', () => {
    const src = readFileSync('src/app/api/conversations/twin/ask.ts', 'utf8')
    expect(src).not.toMatch(/Checked just now/)
  })
  it('a roll-off answer leads with the count, not advice', () => {
    expect(rolloffSays([{ person: 'John Martinez', endsOn: '2026-12-30', daysLeft: 18, site: null, href: '#' } as never]))
      .toBe('One person rolls off in the next 30 days. First: John Martinez, on Dec 30, 2026.')
  })
  it('an unpaid-bills answer never tells the person to chase', () => {
    const says = unpaidSays([{ number: 'B-1', customer: 'X', dueMinor: 760000, currency: 'USD', dueOn: '2026-12-01', held: false, href: '#' } as never], new Date('2026-12-11T12:00:00Z'))
    expect(says).not.toMatch(/Chase/)
    expect(says.startsWith('One bill is past due')).toBe(true)
  })
  it('"What invoices are overdue?" is answered by the unpaid-bills rule', () => {
    expect(askOf('What invoices are overdue?')).toEqual({ kind: 'UNPAID' })
  })
  it('the model is told to answer first, with no preamble and lists for several items', () => {
    expect(MODEL_SYSTEM).toMatch(/No preamble/)
    expect(VOICE_RULES[0]).toMatch(/^Lead with the answer/)
  })
  it('a question no rule answers never shows internal-state copy', () => {
    expect(NOT_OPEN_YET).not.toMatch(/once Etyme opens|rules still answer/)
  })
  it('the thread opens with no closing line and no boundary line', () => {
    const src = readFileSync('src/app/api/conversations/twin/ask.ts', 'utf8')
    expect(src).not.toMatch(/more\.push\(\{ says: closeFor/)
    expect(src).not.toMatch(/more\.push\(\{ says: boundarySays/)
  })
  it('the page draws no explainer line under the box', () => {
    const src = readFileSync('src/app/dashboard/conversations/ask-etyme.tsx', 'utf8')
    expect(src).not.toMatch(/FOOTER_LINE/)
  })
  it('the system copy tells the agent to solve the problem the person states, and to ask one short question when the ask is unclear, beside the voice rule', () => {
    expect(SOLVE_THEIR_PROBLEM).toMatch(/problem the person states/)
    expect(SOLVE_THEIR_PROBLEM).toMatch(/one short question/)
    expect(SOLVE_THEIR_PROBLEM).toMatch(/never guess a different problem/i)
    expect(MODEL_SYSTEM).toContain(SOLVE_THEIR_PROBLEM)
    expect(MODEL_SYSTEM.indexOf(SOLVE_THEIR_PROBLEM)).toBeLessThan(MODEL_SYSTEM.indexOf('The voice:'))
  })
})
