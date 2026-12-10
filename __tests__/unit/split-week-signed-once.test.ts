/**
 * The hire-to-pay walk, step 12: one 40 h week split across a month end
 * (decision 198) read "matches with exceptions: 80 h signed, 40 h billed",
 * because each of the week's two lines carried the whole week's signature.
 * A split week is signed once: each line reads the hours signed on its own days.
 */
import { describe, it, expect } from 'vitest'
import { signedOnLine } from '@/lib/money/service-period'
import { readReceipt, type ReceiptLine } from '@/lib/money/receipt-read'

const day = (s: string) => new Date(`${s}T00:00:00Z`)
const week = { periodStart: day('2026-11-29'), periodEnd: day('2026-12-05'), approvedHours: 40 }
const onDays = (from: Date, to: Date) => {
  const days: Record<string, number> = { '2026-11-30': 8, '2026-12-01': 8, '2026-12-02': 8, '2026-12-03': 8, '2026-12-04': 8 }
  const f = from.toISOString().slice(0, 10), t = to.toISOString().slice(0, 10)
  return Object.entries(days).filter(([d]) => d >= f && d <= t).reduce((n, [, h]) => n + h, 0)
}

describe('a week split across two months is signed once (decision 198)', () => {
  it('the November line of a split week reads the 8 hours signed on its own day', () => {
    expect(signedOnLine({ servicePeriodStart: day('2026-11-29'), servicePeriodEnd: day('2026-11-30') }, week, onDays)).toBe(8)
  })
  it('the December line of a split week reads the 32 hours signed on its own days', () => {
    expect(signedOnLine({ servicePeriodStart: day('2026-12-01'), servicePeriodEnd: day('2026-12-05') }, week, onDays)).toBe(32)
  })
  it('a line with no service period reads the whole week as signed', () => {
    expect(signedOnLine({ servicePeriodStart: null, servicePeriodEnd: null }, week, onDays)).toBe(40)
  })
  it('a line whose service period covers the whole week reads the whole week as signed', () => {
    expect(signedOnLine({ servicePeriodStart: day('2026-11-29'), servicePeriodEnd: day('2026-12-05') }, week, onDays)).toBe(40)
  })
  it('a 40 h week billed on two lines reads 40 h signed against 40 h billed, and matches', () => {
    const line = (id: string, from: string, to: string, billed: number): ReceiptLine => ({
      lineId: id, kind: 'HOURS', personName: 'Ada Obi', jobTitle: 'Data engineer', periodStart: '2026-11-29', periodEnd: '2026-12-05',
      hoursBilled: billed, hoursSigned: signedOnLine({ servicePeriodStart: day(from), servicePeriodEnd: day(to) }, week, onDays),
      rateCents: 11_000, contractRateCents: 11_000, amountCents: billed * 11_000,
    })
    const r = readReceipt({ matched: true, checks: [], currency: 'USD', lines: [line('l1', '2026-11-29', '2026-11-30', 8), line('l2', '2026-12-01', '2026-12-05', 32)] })
    expect(r.hoursSigned).toBe(40)
    expect(r.hoursBilled).toBe(40)
    expect(r.row).not.toContain('exceptions')
    expect(r.row).toBe('1 person · 1 week · all match')
  })
  // Decision 209, answer 11: people are counted by id, never by name.
  it('two people with the same name on one receipt are two people and two weeks', () => {
    const line = (id: string, personId: string): ReceiptLine => ({
      lineId: id, kind: 'HOURS', personId, personName: 'Ada Obi', jobTitle: 'Data engineer', periodStart: '2026-11-29', periodEnd: '2026-12-05',
      hoursBilled: 40, hoursSigned: 40, rateCents: 11_000, contractRateCents: 11_000, amountCents: 440_000,
    })
    const r = readReceipt({ matched: true, checks: [], currency: 'USD', lines: [line('l1', 'p-1'), line('l2', 'p-2')] })
    expect(r.weeks).toBe(2)
    expect(r.people).toHaveLength(2)
    expect(r.row).toBe('2 people · 2 weeks · all match')
  })
  it('one person on two lines of one week is still one person and one week', () => {
    const line = (id: string): ReceiptLine => ({
      lineId: id, kind: 'HOURS', personId: 'p-1', personName: 'Ada Obi', jobTitle: 'Data engineer', periodStart: '2026-11-29', periodEnd: '2026-12-05',
      hoursBilled: 20, hoursSigned: 20, rateCents: 11_000, contractRateCents: 11_000, amountCents: 220_000,
    })
    const r = readReceipt({ matched: true, checks: [], currency: 'USD', lines: [line('l1'), line('l2')] })
    expect(r.row).toBe('1 person · 1 week · all match')
  })
})

