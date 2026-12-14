import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'

/**
 * UI defect R5, "two filled buttons per page" and "extra filled buttons"
 * (2026-12-13). Decision 213 keeps one filled button on a screen, the
 * next step; Today already fills only its first card. These screens drew
 * a filled button on every row or card, or two at once:
 * - Invoices: a filled Pay and a filled Send on every row, beside the
 *   page's own filled Generate.
 * - Companies, asks to link; Identity, possible duplicates; Onboarding,
 *   assignments: a filled Yes on every card.
 * - Payroll: Calculate and Process both filled while both are drawn.
 */
const read = (f: string) => readFileSync(f, 'utf8')

describe('one filled button on a screen', () => {
  it('an invoice row draws its Pay and its Send outlined', () => {
    const s = read('src/app/dashboard/invoices/page.tsx')
    expect(s).toContain('className="btn-secondary text-[12px] px-3 py-1">\n            Pay')
    expect(s).toContain('className="btn-secondary px-3 py-1 text-[12px] disabled:opacity-50">')
    expect(s).not.toContain('className="btn-primary text-[12px] px-3 py-1"')
  })
  it('a list of asks, matches or assignments fills only its first card', () => {
    for (const f of ['src/app/dashboard/companies/page.tsx', 'src/app/dashboard/identity/page.tsx', 'src/app/dashboard/onboarding/page.tsx']) {
      expect(read(f), f).toContain("${i === 0 ? 'btn-primary' : 'btn-secondary'}")
    }
  })
  it('payroll fills Calculate while it is drawn, and Process only once nothing waits to be calculated', () => {
    const s = read('src/app/dashboard/payroll/page.tsx')
    expect(s).toContain("className={`${runsHere && stats.pending > 0 ? 'btn-secondary' : 'btn-primary'} disabled:opacity-50`}")
  })
})
