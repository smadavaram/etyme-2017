import { describe, it, expect } from 'vitest'
import { balance, DEFAULT_ACCOUNTS } from '@/lib/gl'
import {
  STARTING_EXPENSE_TYPES,
  typeForCategory,
  claimWarnings,
  mayProceed,
  onExpenseApproved,
  payBackRule,
  payBackStatus,
} from '@/lib/money/expense-types'

const D = (s: string) => new Date(`${s}T12:00:00Z`)
const type = (name: string) => STARTING_EXPENSE_TYPES.find((t) => t.name === name)!

describe('the company expense type list (decisions 203 and 205)', () => {
  it('the starting list holds the fifteen types in the order drawn', () => {
    expect(STARTING_EXPENSE_TYPES.map((t) => t.name)).toEqual([
      'Airfare', 'Lodging', 'Meals', 'Per diem', 'Mileage', 'Car rental', 'Fuel',
      'Parking and tolls', 'Taxi and rideshare', 'Equipment', 'Software', 'Training',
      'Relocation', 'Immigration and legal', 'Other',
    ])
  })

  it('every starting type posts to an account that is on the chart of accounts', () => {
    const codes = new Set(DEFAULT_ACCOUNTS.map((a) => a.code))
    for (const t of STARTING_EXPENSE_TYPES) expect(codes.has(t.glAccount)).toBe(true)
  })

  it('a travel type posts to reimbursed expenses 5200 by default', () => {
    expect(type('Airfare').glAccount).toBe('5200')
  })

  it('mileage and per diem are claimed at a rate, not at cost', () => {
    expect(type('Mileage').rateCents).toBeGreaterThan(0)
    expect(type('Per diem').rateCents).toBeGreaterThan(0)
    expect(type('Lodging').rateCents).toBeNull()
  })

  it('the chart holds 2430 Expenses owed to workers as a liability', () => {
    const a = DEFAULT_ACCOUNTS.find((x) => x.code === '2430')
    expect(a?.type).toBe('LIABILITY')
    expect(a?.name).toBe('Expenses owed to workers')
  })

  it('each old free-text category maps onto a type on the list', () => {
    expect(typeForCategory('MEALS')).toBe('Meals')
    expect(typeForCategory('TRAINING')).toBe('Training')
    expect(typeForCategory('RELOCATION')).toBe('Relocation')
    expect(typeForCategory('EQUIPMENT')).toBe('Equipment')
    expect(typeForCategory('TRAVEL')).toBe('Airfare')
    expect(typeForCategory('OTHER')).toBe('Other')
  })

  it('a category already named like a type keeps that type, whatever its case', () => {
    expect(typeForCategory('parking and tolls')).toBe('Parking and tolls')
  })

  it('a category nobody recognises falls to Other, never refused', () => {
    expect(typeForCategory('snacks for the team')).toBe('Other')
  })
})

describe('the type rules warn with a reason and never block (decision 202)', () => {
  const lodging = { ...type('Lodging'), capCents: 20000, receiptRequiredAboveCents: 2500 }

  it('a claim inside the rules raises no warning', () => {
    expect(claimWarnings(lodging, { amountCents: 15000, hasReceipt: true, billable: true })).toEqual([])
  })

  it('a claim over the cap warns in a sentence that names the cap', () => {
    const w = claimWarnings(lodging, { amountCents: 25000, hasReceipt: true, billable: true })
    expect(w).toHaveLength(1)
    expect(w[0]).toContain('$200.00')
  })

  it('a claim above the receipt amount with no receipt warns', () => {
    const w = claimWarnings(lodging, { amountCents: 3000, hasReceipt: false, billable: true })
    expect(w.join(' ')).toMatch(/receipt/i)
  })

  it('a claim marked billable against a non-billable type warns', () => {
    const t = { ...type('Software'), billableDefault: false }
    const w = claimWarnings(t, { amountCents: 1000, hasReceipt: true, billable: true })
    expect(w.join(' ')).toMatch(/not billed/i)
  })

  it('a rate type claimed at a different amount than quantity times rate warns', () => {
    const t = { ...type('Mileage'), rateCents: 70 }
    const w = claimWarnings(t, { amountCents: 10000, hasReceipt: true, billable: true, quantity: 100 })
    expect(w.join(' ')).toContain('$70.00')
  })

  it('a taxable type warns that it is paid inside taxable pay', () => {
    const t = { ...type('Relocation'), taxable: true }
    const w = claimWarnings(t, { amountCents: 1000, hasReceipt: true, billable: false })
    expect(w.join(' ')).toMatch(/taxable/i)
  })

  it('a claim with a warning proceeds once a reason is captured', () => {
    expect(mayProceed(['over the cap'], 'client agreed the hotel')).toEqual({ ok: true })
  })

  it('a claim with a warning and no reason is asked for a reason, not refused for good', () => {
    const r = mayProceed(['over the cap'], '  ')
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.says).toMatch(/reason/i)
  })
})

describe('approval posts the expense (decision 203 amendment)', () => {
  it('approving a non-billable expense posts Dr its type account and Cr 2430', () => {
    const e = onExpenseApproved({ glAccount: '5200', amountCents: 12345, billable: false, postedAt: D('2026-12-03'), ref: 'EXP-1' })
    expect(e.lines.map((l) => [l.accountCode, l.debitCents, l.creditCents])).toEqual([
      ['5200', 12345, 0],
      ['2430', 0, 12345],
    ])
    expect(balance(e).balanced).toBe(true)
  })

  it('approving a billable expense also posts Dr 1150 unbilled and Cr 4100 expenses rebilled', () => {
    const e = onExpenseApproved({ glAccount: '5200', amountCents: 5000, billable: true, postedAt: D('2026-12-03'), ref: 'EXP-2' })
    expect(e.lines.map((l) => [l.accountCode, l.debitCents, l.creditCents])).toEqual([
      ['5200', 5000, 0],
      ['2430', 0, 5000],
      ['1150', 5000, 0],
      ['4100', 0, 5000],
    ])
    expect(balance(e).balanced).toBe(true)
  })

  it('an immigration expense posts to its own type account', () => {
    const e = onExpenseApproved({ glAccount: type('Immigration and legal').glAccount, amountCents: 100, billable: false, postedAt: D('2026-12-03'), ref: 'EXP-3' })
    expect(e.lines[0].accountCode).toBe('5400')
  })
})

describe('when an expense is paid back (decision 203 setting)', () => {
  const settings = { expenseRepayBillable: 'WHEN_CLIENT_PAYS', expenseRepayNonBillable: 'ON_APPROVAL' }

  it('a billable expense waits for the client by default', () => {
    expect(payBackRule(true, settings)).toBe('WHEN_CLIENT_PAYS')
  })

  it('a non-billable expense is paid back on approval by default', () => {
    expect(payBackRule(false, settings)).toBe('ON_APPROVAL')
  })

  it('an expense billed to nobody is paid on approval even if the company set "when the client pays"', () => {
    expect(payBackRule(false, { ...settings, expenseRepayNonBillable: 'WHEN_CLIENT_PAYS' })).toBe('ON_APPROVAL')
  })

  it('a W-2 worker is paid back in the salary run, outside taxable pay', () => {
    const s = payBackStatus({ billable: false, workerKind: 'W2', approvedAt: D('2026-12-01'), settings, now: D('2026-12-04') })
    expect(s.ready).toBe(true)
    expect(s.run).toBe('SALARY_RUN')
  })

  it('a 1099 or C2C worker is paid back in the payment run', () => {
    const s = payBackStatus({ billable: false, workerKind: 'C2C', approvedAt: D('2026-12-01'), settings, now: D('2026-12-04') })
    expect(s.run).toBe('PAYMENT_RUN')
  })

  it('a billable expense whose bill is unpaid waits, names the client and the bill, and counts the days', () => {
    const s = payBackStatus({
      billable: true, workerKind: 'W2', approvedAt: D('2026-12-01'), settings, now: D('2026-12-09'),
      bill: { clientName: 'Corvane Packaging', number: '1042', lineSettled: false },
    })
    expect(s.ready).toBe(false)
    expect(s.waitingOn).toBe('Waiting for Corvane Packaging to pay bill 1042')
    expect(s.daysWaited).toBe(8)
  })

  it('a billable expense not yet on any bill waits for the bill to be sent', () => {
    const s = payBackStatus({ billable: true, workerKind: 'W2', approvedAt: D('2026-12-01'), settings, now: D('2026-12-02') })
    expect(s.ready).toBe(false)
    expect(s.waitingOn).toMatch(/bill/i)
    expect(s.daysWaited).toBe(1)
  })

  it('a billable expense is ready once the client has paid its line', () => {
    const s = payBackStatus({
      billable: true, workerKind: 'W2', approvedAt: D('2026-12-01'), settings, now: D('2026-12-09'),
      bill: { clientName: 'Corvane Packaging', number: '1042', lineSettled: true },
    })
    expect(s.ready).toBe(true)
    expect(s.waitingOn).toBeNull()
  })

  it('an expense not yet approved waits for approval', () => {
    const s = payBackStatus({ billable: false, workerKind: 'W2', approvedAt: null, settings, now: D('2026-12-09') })
    expect(s.ready).toBe(false)
    expect(s.waitingOn).toMatch(/approv/i)
  })
})
