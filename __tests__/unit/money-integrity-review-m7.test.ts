import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { appliedCreditsMinor, owedAfterCredits } from '@/lib/money/whole-cents'
import { asWritten, periodsToWrite } from '@/lib/money/stored-pay-periods'
import { periodHolding } from '@/lib/money/pay-periods'
import { DEFAULT_PAY_RHYTHM, type PayRhythm } from '@/lib/pay-dates'

/**
 * The strongest-model review of M1 to M6 (WBS M7, 2026-12-10). Each test
 * is a defect the review confirmed, failing before its fix.
 */

const ROOT = join(__dirname, '..', '..')
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8')

function filesUnder(dir: string): string[] {
  return readdirSync(join(ROOT, dir)).flatMap((n) => {
    const p = `${dir}/${n}`
    return statSync(join(ROOT, p)).isDirectory() ? filesUnder(p) : /\.tsx?$/.test(n) ? [p] : []
  })
}

describe('whole cents (M1): a payment run reads a bill in its own minor units', () => {
  it('no payables route or payment-run reader turns a bill total or a paid figure into cents by multiplying by 100, because a yen bill would enter the run at a hundred times what is owed', () => {
    const offenders = [...filesUnder('src/app/api/ap'), ...filesUnder('src/lib/money').filter((p) => /\/(run-|payment-run|keyed-payment|invoice-payment)/.test(p))]
      .filter((p) => /Number\([\w.?!]*\.(total|paid|amount)\)\s*\*\s*100/.test(read(p)))
    expect(offenders).toEqual([])
  })
})

describe('a credit note reduces the debt everywhere the debt is read (M2)', () => {
  const at = new Date('2026-12-01T00:00:00Z')

  it('only an applied credit note counts, and a held one does not', () => {
    expect(appliedCreditsMinor([{ amount: '200.00', appliedAt: at }, { amount: '50.00', appliedAt: null }], 'USD')).toBe(20000)
  })

  it('a 1,000 dollar bill with 200 dollars credited and nothing paid owes 800 dollars, not 1,000', () => {
    expect(owedAfterCredits({ totalMinor: 100000, paidMinor: 0, creditedMinor: 20000 })).toEqual({ netMinor: 80000, owedMinor: 80000, settled: false })
  })

  it('that bill is settled once 800 dollars is paid', () => {
    expect(owedAfterCredits({ totalMinor: 100000, paidMinor: 80000, creditedMinor: 20000 }).settled).toBe(true)
  })

  it('a bill credited in full owes nothing and never a negative amount', () => {
    expect(owedAfterCredits({ totalMinor: 100000, paidMinor: 0, creditedMinor: 100000 })).toEqual({ netMinor: 0, owedMinor: 0, settled: true })
  })

  it('the one payment write, a payment run line and a receipt placed on a bill all read what is owed after credits', () => {
    for (const p of [
      'src/lib/money/invoice-payment.ts',
      'src/lib/money/run-item-source.ts',
      'src/app/api/ap/payment-runs/route.ts',
      'src/app/api/ar/payments/route.ts',
    ]) expect(read(p), p).toContain('appliedCreditsMinor(')
  })
})

describe('a written pay day is read as written on every screen (M5, record 92)', () => {
  const biweekly: PayRhythm = { ...DEFAULT_PAY_RHYTHM, payFirstPeriodStart: '2026-12-27' }

  it('a holiday added on a written pay day moves the arithmetic and never the written period', () => {
    const w = periodsToWrite(biweekly, {}, '2027-01-09', [], { today: '2026-12-20' })
    if (!w.ok) throw new Error(w.message)
    const later = periodHolding('2027-01-02', biweekly, { holidays: ['2027-01-15'] })!
    expect(later.payOn).not.toBe('2027-01-15')
    expect(asWritten(later, w.periods, 'BIWEEKLY').payOn).toBe('2027-01-15')
  })

  it('a period nobody has written yet keeps the day the arithmetic gives', () => {
    const p = periodHolding('2027-01-12', biweekly, {})!
    expect(asWritten(p, [], 'BIWEEKLY')).toEqual(p)
  })

  it('a row written under another schedule is not read for this one', () => {
    const p = periodHolding('2027-01-02', biweekly, { holidays: ['2027-01-15'] })!
    const other = [{ periodStart: p.start, periodEnd: p.end, calcDate: '2027-01-13', payDate: '2027-01-15', frequency: 'WEEKLY' }]
    expect(asWritten(p, other, 'BIWEEKLY').payOn).toBe(p.payOn)
  })

  it('the Payroll period picker, the payroll run’s answer and the worker’s own page read the written period', () => {
    expect(read('src/app/api/payroll/route.ts')).toContain('asWritten(')
    expect(read('src/lib/money/payroll-run.ts')).toMatch(/storedPeriodFor\(|asWritten\(/)
    expect(read('src/app/api/me/work/route.ts')).toMatch(/storedPeriodFor\(|asWritten\(/)
  })
})

describe('a bill enters one live payment run (M6)', () => {
  it('assembling a run checks again, under a lock, that no bill in it is already in a draft or approved run', () => {
    const src = read('src/app/api/ap/payment-runs/route.ts')
    expect(src).toContain('pg_advisory_xact_lock')
    expect(src).toContain('ALREADY_IN_A_RUN')
  })
})
