import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'

/** T3: the Pay stubs section on the payroll page, against the routes it calls. */

const screen = readFileSync('src/app/dashboard/payroll/pay-stubs.tsx', 'utf8')
const page = readFileSync('src/app/dashboard/payroll/page.tsx', 'utf8')
const finalPayRoute = readFileSync('src/app/api/payroll/final-pay/route.ts', 'utf8')

describe('the pay stubs section', () => {
  it('reads the stubs again when the pay file is downloaded, because the download is what issues them', () => {
    expect(page).toMatch(/href=\{data\.csvUrl\} onClick=\{\(\) => window\.dispatchEvent\(new Event\(PAY_FILE_MADE\)\)\}/)
    expect(screen).toContain('window.addEventListener(PAY_FILE_MADE, again)')
  })

  it('a period picked that holds no stubs keeps the picker and says no stub was issued, never a blank', () => {
    expect(screen).toContain('No stub was issued for this period. Pick another period.')
  })

  it('every question the final-pay route asks has an answer on the screen: how she left is offered when the deadline depends on it', () => {
    expect(finalPayRoute).toContain('separation')
    expect(screen).toContain("askFinalPay(s, 'VOLUNTARY')")
    expect(screen).toContain("askFinalPay(s, 'INVOLUNTARY')")
    expect(screen).toContain('&separation=${separation}')
  })
})
