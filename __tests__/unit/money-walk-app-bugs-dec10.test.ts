/**
 * The two app bugs the V1 money walks found (Dec 10 walk report).
 * A: a filed week of 3.8-hour days could not be saved again, because the
 *    day boxes refused anything but half hours while the route takes any
 *    number from 0 to 24. The browser refused silently: no sentence.
 * B: the pay file was a plain download link, so the route's sentence that
 *    a second file is an addition or a replacement never reached the screen.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'
import { payFileSays } from '@/lib/money/payroll-rows'

const ts = readFileSync(join(process.cwd(), 'src/app/dashboard/timesheets/page.tsx'), 'utf8')
const payroll = readFileSync(join(process.cwd(), 'src/app/dashboard/payroll/page.tsx'), 'utf8')

describe('a worker can save a week of hours the route accepts', () => {
  it('no hour box on the week refuses hours in steps finer than a half hour', () => {
    expect(ts).not.toContain('step="0.5"')
  })
  it('every hour box takes any number the route takes', () => {
    expect((ts.match(/step="any"/g) ?? []).length).toBeGreaterThanOrEqual(2)
  })
})

describe('the pay file says on screen what it is', () => {
  it('a first pay file says it was made, with its file name', () => {
    expect(payFileSays({ fileName: 'pay-2026-11-29.csv', changed: null, stubsKept: null }))
      .toBe('Pay file made: pay-2026-11-29.csv.')
  })
  it('a second pay file says the route’s own sentence about addition or replacement', () => {
    const said = 'This file replaces the one made Dec 1. Send only one of them to your bureau.'
    expect(payFileSays({ fileName: 'p.csv', changed: encodeURIComponent(said), stubsKept: null })).toBe(said)
  })
  it('stubs already issued are said as kept, with how many', () => {
    expect(payFileSays({ fileName: 'p.csv', changed: null, stubsKept: '2' }))
      .toBe('Pay file made: p.csv. 2 pay stubs already issued are kept as issued.')
  })
  it('the payroll screen reads the pay file’s headers and shows the sentence', () => {
    expect(payroll).toContain("res.headers.get('x-pay-file-changed')")
    expect(payroll).toContain('payFileSays(')
  })
})
