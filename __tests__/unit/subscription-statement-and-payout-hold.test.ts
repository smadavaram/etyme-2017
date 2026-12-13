import { describe, it, expect } from 'vitest'
import { statementOf } from '@/lib/money/tenant-statement'
import { statementDocument, HOW_TO_PAY_SAYS } from '@/lib/money/statement-document'
import { mayRecordReceipt, mayReadStatement, parseReceiptBody } from '@/lib/money/subscription-door'
import { PAYOUT_HOLD_SAYS, PAYOUTS_AWAIT_OWNER_RULING } from '@/lib/money/payout-hold'
import { takePayoutStep } from '@/lib/money/affiliate-payout-door'
import { ADDRESS } from '@/lib/public-site/nav'
import type { PrismaClient } from '@prisma/client'

const D = (iso: string) => new Date(`${iso}T00:00:00Z`)
const NOW = D('2027-03-10')
const unpaid = statementOf({ edition: 'STARTER', activatedAt: D('2026-12-01'), paidThrough: null, billingExempt: false, annualPrepaid: false, activeContractors: 15, seats: 3, placements: 3, invoices: 2, now: NOW })
const doc = statementDocument({ firmName: 'Harlow & Pine Staffing', statement: unpaid, now: NOW })
const owner = { personId: 'p1', staff: false, companyId: 't1', roleName: 'Owner', asHerself: true }
const staff = { personId: 's1', staff: true, companyId: null, roleName: null, asHerself: true }
const recruiter = { ...owner, roleName: 'Recruiter' }

describe('the statement document', () => {
  it('the statement document names the amount due, the Tier 1 price for three seats (decision 210), and how to pay outside Etyme', () => {
    expect(doc).toContain('Amount due this month')
    expect(doc).toContain('$49.00')
    expect(doc).toContain(HOW_TO_PAY_SAYS)
  })
  it('the statement says how to pay in the one wording /pricing uses: a payment link for every charge, never a bank transfer (decision 216)', () => {
    expect(HOW_TO_PAY_SAYS).toContain('A payment link for every charge')
    expect(doc).not.toMatch(/bank transfer|bank details/i)
  })
  it('the statement document carries Etyme’s name and postal address, the period and the tier prices of decision 210', () => {
    expect(doc).toContain(ADDRESS.company)
    expect(doc).toContain(ADDRESS.street)
    expect(doc).toContain('2027-03-01 to 2027-03-31')
    expect(doc).toContain('Tier 1 $49.00 a month, up to 3 team seats')
    expect(doc).toContain('No per-seat charge.')
    expect(doc).not.toContain('per team seat a month')
    expect(doc).toContain('2% of each payment settled through Etyme')
  })
  it('AI usage on the statement reads as drawn from prepaid credits', () => {
    expect(doc).toContain('prepaid credit packages')
    expect(unpaid.usage.cents).toBeNull()
  })
  it('nothing in the statement moves money: no form, no button, no bank numbers', () => {
    expect(doc).not.toMatch(/<form|<button|<input|routing \d|account \d/i)
  })
  it('a firm name is printed as text and never as markup', () => {
    expect(statementDocument({ firmName: '<script>x</script>', statement: unpaid, now: NOW })).not.toContain('<script>x')
  })
  it('an amount due that cannot be counted says so and never prints zero', () => {
    const s = { ...unpaid, dueMonthlyCents: null, charge: null }
    const d = statementDocument({ firmName: 'X', statement: s, now: NOW })
    expect(d).toMatch(/Not known: the number of team seats could not be counted/)
  })
})

describe('who records a payment and who reads a statement', () => {
  it('staff and the firm’s own Owner may record a payment, and nobody else', () => {
    expect(mayRecordReceipt(staff, 't1').ok).toBe(true)
    expect(mayRecordReceipt(owner, 't1')).toEqual({ ok: true, ownerOfTenant: true })
    expect(mayRecordReceipt(owner, 't2').ok).toBe(false)
    expect(mayRecordReceipt(recruiter, 't1').ok).toBe(false)
  })
  it('a firm’s Owner reads her own statement and not another firm’s', () => {
    expect(mayReadStatement(owner, 't1').ok).toBe(true)
    expect(mayReadStatement(owner, 't2').ok).toBe(false)
    expect(mayReadStatement(staff, 't2').ok).toBe(true)
  })
  it('a payment with no reason is refused, naming the reason field', () => {
    const r = parseReceiptBody({ tenantCompanyId: 't1', periodStart: '2027-03-01', periodEnd: '2027-03-31', paidOn: '2027-03-05', contractorCents: 29985 })
    expect(r).toMatchObject({ ok: false, field: 'reason' })
  })
  it('a payment period written to the last day covers that whole last day', () => {
    const r = parseReceiptBody({ tenantCompanyId: 't1', periodStart: '2027-03-01', periodEnd: '2027-03-31', paidOn: '2027-03-05', contractorCents: 29985, reason: 'Wire arrived' })
    expect(r.ok && r.body.periodEnd.toISOString()).toBe('2027-04-01T00:00:00.000Z')
  })
})

describe('the payout hold', () => {
  const fakeDb = { company: { findUnique: async () => ({ id: 'etyme' }) } } as unknown as PrismaClient
  it('a payout cannot be approved while the owner’s ruling is awaited', async () => {
    expect(PAYOUTS_AWAIT_OWNER_RULING).toBe(true)
    const r = await takePayoutStep({ step: 'approve', batchId: 'b1' }, { personId: 'o1', staff: false, companyId: 'etyme', roleName: 'Owner', asHerself: true }, NOW, fakeDb)
    expect(r).toMatchObject({ status: 409, code: 'HELD', says: PAYOUT_HOLD_SAYS })
  })
  it('the hold says plainly what it waits for', () => {
    expect(PAYOUT_HOLD_SAYS).toBe('Payouts wait for the owner’s ruling on corrections, ended seats and three payout choices.')
  })
})
