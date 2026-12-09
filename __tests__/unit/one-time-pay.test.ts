import { describe, it, expect } from 'vitest'
import { bonusRefusal, oneTimeStub, oneTimePayFileLines, paidInside } from '@/lib/money/one-time-pay'
import { checkOffCycle } from '@/lib/pay-model'
import { PAY_FILE_COLUMNS } from '@/lib/money/pay-periods'

const period = { periodStart: '2031-03-02', periodEnd: '2031-03-15', calcDate: '2031-03-17', payDate: '2031-03-21', frequency: 'BIWEEKLY' }
const p = { start: '2031-03-02', end: '2031-03-15', calcOn: '2031-03-17', payOn: '2031-03-21', calcOnUnmoved: '2031-03-17', payOnUnmoved: '2031-03-21' }
const offCycle = (note: string | null) => checkOffCycle({
  amountCents: 50_000, reason: 'BONUS', note, periodStart: new Date('2031-03-02T00:00:00Z'), payOn: new Date('2031-03-10T00:00:00Z'), currency: 'USD',
})

describe('one-time pay: a bonus', () => {
  it('a bonus is an off-cycle reason, posted to the period it belongs to', () => {
    const v = offCycle('For closing the year-end audit two weeks early.')
    expect(v.ok).toBe(true)
    expect(v.postedAt?.toISOString().slice(0, 10)).toBe('2031-03-02')
    expect(v.says).toMatch(/a one-off bonus\.$/)
  })

  it('a bonus with no reason, or a one-word reason, is refused in a sentence', () => {
    for (const note of [null, '', 'thanks', 'good job']) {
      const v = offCycle(note)
      expect(v.ok).toBe(false)
      expect(v.says).toMatch(/^A bonus needs its reason in a sentence/)
    }
  })

  it('a bonus may be paid on a W-2 line the firm pays by payroll', () => {
    expect(bonusRefusal({ personName: 'Amara', line: { contractType: 'W2' } })).toBeNull()
  })

  it('a bonus on a 1099 line is refused, because a 1099 worker is paid as a supplier and never through payroll', () => {
    expect(bonusRefusal({ personName: 'Tomasz', line: { contractType: 'IND_1099' } })).toBe(
      'Tomasz is an independent contractor on a 1099 line, paid as a supplier on their own invoice and never through payroll. Add the amount to their next invoice instead.'
    )
  })

  it('a bonus on a corp-to-corp line, or a line paid through a supplier, is refused with the invoice that pays it', () => {
    expect(bonusRefusal({ personName: 'Lea', line: { contractType: 'C2C' } })).toMatch(/^A bonus is paid through payroll to an employee only\. Lea is paid through their own company/)
    expect(bonusRefusal({ personName: 'Lea', line: { contractType: 'W2', vendorCompanyId: 'v1', vendorName: 'Northwind Staffing' } }))
      .toMatch(/Lea is paid through Northwind Staffing’s invoice/)
  })

  it('a bonus with no pay line in force on its day is refused, never paid on a guess', () => {
    expect(bonusRefusal({ personName: 'Amara', line: null })).toMatch(/has no pay line in force on that day/)
  })

  it('a bonus stub carries no hours, the whole amount, its own pay day and its reason', () => {
    const s = oneTimeStub({ period, personId: 'p1', buyContractId: 'b1', currency: 'USD', amountCents: -50_000, paidOn: '2031-03-10', label: 'A one-off bonus', note: 'For the audit.' })
    expect(s.hours).toBe(0)
    expect(s.grossCents).toBe(50_000)
    expect(s.lines.payDate).toBe('2031-03-10')
    expect([s.lines.periodStart, s.lines.periodEnd]).toEqual(['2031-03-02', '2031-03-15'])
    expect(s.lines.oneTime).toEqual({ reason: 'BONUS', label: 'A one-off bonus', note: 'For the audit.' })
  })

  it('a pay day on either end of the period is inside it, and a day after is not', () => {
    expect(paidInside('2031-03-02', p)).toBe(true)
    expect(paidInside('2031-03-15', p)).toBe(true)
    expect(paidInside('2031-03-16', p)).toBe(false)
  })

  it('the pay file lists a bonus paid inside the period under Paid already, with nothing left to pay, in the file’s own columns', () => {
    const lines = oneTimePayFileLines([
      { personName: 'Amara Lindqvist', amountCents: 50_000, currency: 'USD', paidOn: '2031-03-10', note: 'For the audit, early.' },
      { personName: 'Outside', amountCents: 1_000, currency: 'USD', paidOn: '2031-03-20', note: 'Not this period.' },
    ], p)
    expect(lines).toEqual([
      'Amara Lindqvist,0,,0,0.00,0.00,500.00,USD,2031-03-02,2031-03-15,2031-03-10,"One-off bonus, paid off cycle on 2031-03-10: For the audit, early.",',
    ])
    expect(lines[0].split(',').length).toBeGreaterThanOrEqual(PAY_FILE_COLUMNS.length)
  })

  it('a bonus in rupees is printed in rupees, never converted into another currency', () => {
    const [line] = oneTimePayFileLines([{ personName: 'Ravi', amountCents: 2_500_000, currency: 'INR', paidOn: '2031-03-05', note: 'For the launch.' }], p)
    expect(line).toContain(',25000.00,INR,')
  })
})
