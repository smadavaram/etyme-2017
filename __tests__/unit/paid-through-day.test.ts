import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'
import { paidThroughDay } from '@/lib/money/paid-through-day'
import { statementOf } from '@/lib/money/tenant-statement'
import { statementDocument } from '@/lib/money/statement-document'

const D = (s: string) => new Date(`${s}T00:00:00.000Z`)
const src = (p: string) => readFileSync(join(process.cwd(), 'src', p), 'utf8')

describe('the last paid day', () => {
  it('the last paid day is the day before the stored end', () => {
    expect(paidThroughDay(D('2026-12-01'))).toBe('2026-11-30')
    expect(paidThroughDay(D('2027-03-01'))).toBe('2027-02-28')
    expect(paidThroughDay(null)).toBeNull()
  })
  it('a statement for November reads paid through November 30', () => {
    const s = statementOf({ edition: 'STARTER', activatedAt: D('2026-09-01'), paidThrough: D('2026-12-01'), billingExempt: false, annualPrepaid: false, activeContractors: 15, seats: 3, placements: 3, invoices: 2, now: D('2026-11-15') })
    const doc = statementDocument({ firmName: 'X', statement: s, now: D('2026-11-15') })
    expect(doc).toContain('Paid through 2026-11-30')
    expect(doc).not.toContain('2026-12-01')
  })
  it('the statement names each price row for what it prices (Tiers, Flow; decision 210), never two rows called Price', () => {
    const s = statementOf({ edition: 'STARTER', activatedAt: D('2026-09-01'), paidThrough: null, billingExempt: false, annualPrepaid: false, activeContractors: 15, seats: 3, placements: 3, invoices: 2, now: D('2026-11-15') })
    const doc = statementDocument({ firmName: 'X', statement: s, now: D('2026-11-15') })
    // Decision 210: no per-seat price; the seat row names the tiers.
    for (const k of ['Tiers', 'Flow']) expect(doc).toContain(`<th>${k}</th>`)
    expect(doc).not.toContain('<th>Price</th>')
  })
  it('every screen showing a paid-through day reads the one helper', () => {
    const readers = ['lib/money/tenant-statement.ts', 'app/api/payroll/subscription-receipts/route.ts']
    for (const p of readers) {
      expect(src(p), p).toContain('paidThroughDay(')
      expect(src(p), p).not.toMatch(/paidThrough\??\.toISOString\(\)/)
    }
  })
})
