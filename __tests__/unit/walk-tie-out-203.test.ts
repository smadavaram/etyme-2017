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
