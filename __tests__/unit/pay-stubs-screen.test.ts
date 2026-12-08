import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'

/** T3: the Pay stubs section on the payroll page, against the routes it calls. */

const screen = readFileSync('src/app/dashboard/payroll/pay-stubs.tsx', 'utf8')
const page = readFileSync('src/app/dashboard/payroll/page.tsx', 'utf8')
const finalPayRoute = readFileSync('src/app/api/payroll/final-pay/route.ts', 'utf8')

describe('the pay stubs section', () => {
  it('reads the stubs again when the run releases the pay, because the release is what issues them, and never on a file download', () => {
    const run = page.slice(page.indexOf('async function handleRunPayroll('), page.indexOf('// ── Period options'))
    expect(run).toContain("fetch('/api/payroll/run'")
    expect(run).toMatch(/if \(!res\.ok\) \{\s*throw[\s\S]*if \(action === 'process'\) window\.dispatchEvent\(new Event\(PAY_RELEASED\)\)/)
    expect(screen).toContain('window.addEventListener(PAY_RELEASED, again)')
    // A pay file is the draft and the bureau file is not pay at all: neither download issues a stub.
    expect(page).not.toMatch(/<a[^>]*href=[^>]*onClick=[^>]*dispatchEvent/)
    expect(screen).not.toContain('pay-file-made')
  })

  it('the release that the page presses is the act that writes the stubs, and the pay file writes none', () => {
    const run = readFileSync('src/lib/money/payroll-run.ts', 'utf8')
    const db = readFileSync('src/lib/money/stored-pay-periods-db.ts', 'utf8')
    expect(run).toMatch(/if \(action === 'process' && !dryRun && askedIsOwn[^\n]*\{[\s\S]{0,600}writePayPeriods\([\s\S]{0,300}releaseStubs\(/)
    const file = db.slice(db.indexOf('export async function recordPayFile('), db.indexOf('export async function releaseStubs('))
    expect(file).not.toMatch(/payStub\s*\.\s*create/)
    expect(db.slice(db.indexOf('export async function releaseStubs('))).toMatch(/payStub\.createMany\(\{[\s\S]*?skipDuplicates: true/)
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
