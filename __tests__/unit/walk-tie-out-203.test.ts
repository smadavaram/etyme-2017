// The hire-to-pay walk's tie-out reads the decision 203 entries off the records.
// These sentences pin what it calls "ties" and "does not tie", on hand-made entries.
import { describe, it, expect } from 'vitest'
// @ts-expect-error a plain .mjs walk script, no types
import { checks203 } from '../../scripts/walk-world/tie-out.mjs'

const L = (code: string, dr: number, cr: number, personId: string | null = 'p1') => ({ debitCents: dr, creditCents: cr, personId, account: { code } })
const E = (lines: ReturnType<typeof L>[], projectOrderId: string | null = null) => ({ projectOrderId, lines })

// 40 h at $110 bill, $70 pay.
const good = () => ({
  hrs: 40, BILL: '110', PAY: '70', personId: 'p1', buyId: 'b1', path: 'ETYME_FILE', billCents: 440000, runPaid: true,
  sell: [E([L('1150', 440000, 0), L('4000', 0, 440000)], 'po1')],
  cost: [E([L('5000', 280000, 0), L('2150', 0, 280000)])],
  costPostings: [{ buyContractId: 'b1' }],
  gr: [E([L('5050', 440000, 0, null), L('2160', 0, 440000, null)])],
  bill: [E([L('1100', 440000, 0), L('1150', 0, 440000)])],
  receipt: [E([L('2160', 440000, 0, null), L('2100', 0, 440000, null)])],
  pay: [E([L('2100', 440000, 0, null), L('1210', 0, 440000, null)]), E([L('1210', 440000, 0, null), L('1200', 0, 440000, null)])],
})
const verdict = (rows: { what: string; ok: boolean | null }[], start: string) => rows.find((r) => r.what.startsWith(start))?.ok

describe('the hire-to-pay tie-out checks decision 203', () => {
  it('a week booked exactly as decision 203 draws it ties on every row', () => {
    const rows = checks203(good())
    expect(rows.length).toBeGreaterThanOrEqual(7)
    for (const r of rows) expect([r.what, r.ok]).toEqual([r.what, true])
  })

  it('revenue credited again at the bill, instead of moving unbilled to AR, does not tie', () => {
    const g = good(); g.bill = [E([L('1100', 440000, 0), L('4000', 0, 440000)])]
    expect(verdict(checks203(g), 'Bill sent')).toBe(false)
  })

  it('nothing on unbilled revenue at approval does not tie', () => {
    const g = good(); g.sell = []
    expect(verdict(checks203(g), 'Approval, sell line')).toBe(false)
  })

  it('a W-2 cost entry without the buy line and the person on it does not tie', () => {
    const g = good(); g.costPostings = [{ buyContractId: null as unknown as string }]
    expect(verdict(checks203(g), 'Buy-line tags')).toBe(false)
    const h = good(); h.cost = [E([L('5000', 280000, 0, null), L('2150', 0, 280000, null)])]
    expect(verdict(checks203(h), 'Buy-line tags')).toBe(false)
    const k = good(); k.cost = [E([L('5000', 280000, 0), L('2150', 0, 280000)], 'po1')]
    expect(verdict(checks203(k), 'Buy-line tags')).toBe(false)
  })

  it('a receipt that leaves GR/IR open does not tie', () => {
    const g = good(); g.receipt = [E([L('5050', 440000, 0, null), L('2100', 0, 440000, null)])]
    expect(verdict(checks203(g), 'Invoice receipt')).toBe(false)
  })

  it('on the Etyme-file path a payment straight from AP to cash, skipping bank clearing, does not tie', () => {
    const g = good(); g.pay = [E([L('2100', 440000, 0, null), L('1200', 0, 440000, null)])]
    expect(verdict(checks203(g), 'Payment, Etyme bank file')).toBe(false)
  })

  it('on the own-system path a paid run with no cash entry ties', () => {
    const g = good(); g.path = 'OWN_ERP'; g.pay = []
    expect(verdict(checks203(g), 'Payment, own system')).toBe(true)
  })

  it('an entry whose debits and credits differ does not tie', () => {
    const g = good(); g.bill = [E([L('1100', 440000, 0), L('1150', 0, 439999)])]
    expect(verdict(checks203(g), 'Every entry balanced')).toBe(false)
  })

  it('a step the walk did not reach reads not reached, never ties', () => {
    const g = good(); g.runPaid = false; g.pay = []
    expect(verdict(checks203(g), 'Payment')).toBe(null)
  })
})

// Decision 198 and record 205 item 3: a week across a month end is billed by day, each line its own service period.
// Decision 175: the supplier pays 2% of each payment settled through Etyme, on its statement.
describe('the hire-to-pay tie-out checks the split, the fee and the statement', () => {
  const days = { '2026-11-30': 8, '2026-12-01': 8, '2026-12-02': 8, '2026-12-03': 8, '2026-12-04': 8 }
  const split = (lines: { hours: number; servicePeriodStart: string | null; servicePeriodEnd: string | null }[]) => ({ ...good(), split: { days, lines } })

  it('a week across a month end billed as 8 hours for Nov 30 and 32 hours for Dec 1 to 5, each its own service period, ties', () => {
    const rows = checks203(split([
      { hours: 8, servicePeriodStart: '2026-11-30', servicePeriodEnd: '2026-11-30' },
      { hours: 32, servicePeriodStart: '2026-12-01', servicePeriodEnd: '2026-12-05' },
    ]))
    expect(verdict(rows, 'Service period split')).toBe(true)
  })

  it('the whole week on one line in December does not tie', () => {
    expect(verdict(checks203(split([{ hours: 40, servicePeriodStart: '2026-12-01', servicePeriodEnd: '2026-12-05' }])), 'Service period split')).toBe(false)
  })

  it('a bill line with no service period on it does not tie', () => {
    expect(verdict(checks203(split([
      { hours: 8, servicePeriodStart: null, servicePeriodEnd: null },
      { hours: 32, servicePeriodStart: '2026-12-01', servicePeriodEnd: '2026-12-05' },
    ])), 'Service period split')).toBe(false)
  })

  it('a day billed twice, so the lines add up to more than the week, does not tie', () => {
    expect(verdict(checks203(split([
      { hours: 8, servicePeriodStart: '2026-11-30', servicePeriodEnd: '2026-11-30' },
      { hours: 40, servicePeriodStart: '2026-12-01', servicePeriodEnd: '2026-12-05' },
    ])), 'Service period split')).toBe(false)
  })

  it('a fee of 2% of the settled $4,400.00, $88.00, ties, and any other figure does not', () => {
    expect(verdict(checks203({ ...good(), fee: { settledCents: 440000, feeCents: 8800 } }), 'Etyme fee')).toBe(true)
    expect(verdict(checks203({ ...good(), fee: { settledCents: 440000, feeCents: 4400 } }), 'Etyme fee')).toBe(false)
  })

  it('no fee on the record after the run was paid does not tie, and before it is not reached', () => {
    expect(verdict(checks203({ ...good(), fee: { settledCents: 440000, feeCents: null } }), 'Etyme fee')).toBe(false)
    expect(verdict(checks203({ ...good(), runPaid: false, pay: [], fee: { settledCents: 0, feeCents: null } }), 'Etyme fee')).toBe(null)
  })

  it('a statement whose lines add to its total and carry the fee ties; one that does not add up, or is missing, does not', () => {
    const fee = { settledCents: 440000, feeCents: 8800 }
    expect(verdict(checks203({ ...good(), fee, statement: { number: 'ET-1', linesCents: [8800], totalCents: 8800 } }), 'Statement')).toBe(true)
    expect(verdict(checks203({ ...good(), fee, statement: { number: 'ET-1', linesCents: [8800], totalCents: 9000 } }), 'Statement')).toBe(false)
    expect(verdict(checks203({ ...good(), fee, statement: null }), 'Statement')).toBe(false)
  })
})
