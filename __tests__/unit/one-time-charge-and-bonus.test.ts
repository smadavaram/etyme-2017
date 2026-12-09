import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { chargeFrom, chargesDue, chargeLineWords, chargeState, ONE_TIME } from '@/lib/money/one-time-charge'
import { RHYTHM_CHOICES, termsFor, differencesFrom } from '@/lib/money/order-terms'
import { bonusBody, offersBonus, BONUS_FORM_FIELDS } from '@/lib/money/bonus-form'
import { bonusOnStub, oneTimeStub } from '@/lib/money/one-time-pay'
import { CHARGE_FORM_FIELDS } from '@/app/dashboard/contracts/order-form'

const src = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')
const day = (s: string) => new Date(`${s}T00:00:00Z`)

describe('a one-time charge on a sales order', () => {
  it('one time is offered as a bill plan beside the four rhythms', () => {
    expect(RHYTHM_CHOICES.map(([v]) => v)).toEqual(['WEEKLY', 'BIWEEKLY', 'SEMIMONTHLY', 'MONTHLY', 'ONE_TIME'])
    expect(RHYTHM_CHOICES.find(([v]) => v === ONE_TIME)?.[1]).toBe('One time')
  })
  it('an order on one time leaves the hours on its lines to the agreement’s rhythm, and is not called unreadable', () => {
    const t = termsFor('SELL', { billFrequency: 'WEEKLY', workOrder: { billFrequency: 'ONE_TIME' } } as any, { billFrequency: 'BIWEEKLY' } as any)
    expect(t.frequency).toBe('BIWEEKLY')
    expect(t.unreadable).toEqual([])
  })
  it('an order on one time is never a difference from the agreement that needs a reason', () => {
    expect(differencesFrom({ billFrequency: 'MONTHLY' } as any, { billFrequency: 'ONE_TIME' })).toEqual([])
  })
  it('a charge is read in whole cents from the amount typed', () => {
    expect(chargeFrom({ amount: '1250.50', chargeOn: '2026-12-15', description: 'Setup fee' }, 'USD')).toEqual({ ok: true, amountCents: 125_050, chargeOn: day('2026-12-15'), description: 'Setup fee' })
  })
  it('a charge with more decimal places than its currency holds is refused, never rounded', () => {
    expect(chargeFrom({ amount: '10.005', chargeOn: '2026-12-15', description: 'Setup fee' }, 'USD')).toMatchObject({ ok: false, field: 'chargeAmount' })
    expect(chargeFrom({ amount: '10.5', chargeOn: '2026-12-15', description: 'Setup fee' }, 'JPY')).toMatchObject({ ok: false, field: 'chargeAmount' })
  })
  it('a charge of zero or less is refused under the amount', () => {
    expect(chargeFrom({ amount: '0', chargeOn: '2026-12-15', description: 'Setup fee' }, 'USD')).toMatchObject({ ok: false, field: 'chargeAmount' })
  })
  it('a charge with no day it falls on is refused under the day', () => {
    expect(chargeFrom({ amount: '10', chargeOn: '', description: 'Setup fee' }, 'USD')).toMatchObject({ ok: false, field: 'chargeOn' })
  })
  it('a charge that does not say what it is for is refused under the description', () => {
    expect(chargeFrom({ amount: '10', chargeOn: '2026-12-15', description: '  ' }, 'USD')).toMatchObject({ ok: false, field: 'chargeDescription' })
  })
  it('a bill carries a charge that falls on or before its last day and is not billed yet, and nothing else', () => {
    const due = { id: 'a', billedAt: null, chargeOn: day('2026-12-31') }
    const later = { id: 'b', billedAt: null, chargeOn: day('2027-01-01') }
    const billed = { id: 'c', billedAt: day('2026-12-01'), chargeOn: day('2026-11-30') }
    expect(chargesDue([due, later, billed], day('2026-12-31')).map((c) => c.id)).toEqual(['a'])
  })
  it('the bill line names the order and what the charge is for', () => {
    expect(chargeLineWords('SO-77', 'Setup fee')).toBe('SO-77 — one-time charge: Setup fee')
  })
  it('a charge reads Billed once billed, else the day it bills from', () => {
    expect(chargeState({ billedAt: day('2026-12-20'), chargeOn: day('2026-12-15') })).toBe('Billed')
    expect(chargeState({ billedAt: null, chargeOn: day('2026-12-15') })).toBe('Bills from 2026-12-15')
  })
})

describe('the one-time charge fields on the contract screen, field by field', () => {
  const panel = src('src/app/dashboard/contracts/order-panel.tsx')
  const route = src('src/app/api/contracts/[id]/order/route.ts')
  for (const f of CHARGE_FORM_FIELDS) {
    it(`the ${f} field is drawn, sent under the name the route reads, and shows the route’s refusal under itself`, () => {
      expect(panel).toContain(`set('${f}')`)
      expect(panel).toContain(`error={err('${f}')}`)
      expect(route).toContain(`body.${f}`)
    })
  }
  it('a purchase order is never offered one time', () => {
    expect(panel).toContain("RHYTHMS.filter(([v]) => v !== 'ONE_TIME')")
    expect(route).toContain('One time is a plan for a sales order.')
  })
  it('a charge is added to an order the line is on with a brand-kit icon whose label shows on hover', () => {
    expect(panel).toContain('<IconAction icon="plus" label="Add a one-time charge"')
  })
  it('each charge on the order shows its amount through the one formatter and a Billed or due badge', () => {
    expect(panel).toContain('{amount(c.amountMinor, c.currency)}')
    expect(panel).toContain("c.state === 'Billed' ? 'chip chip--verified' : 'chip'")
  })
})

describe('a one-off bonus from the Payroll row', () => {
  const row = { sellContractId: 'sc', personId: 'p', currency: 'USD', periodStart: '2026-12-06' }
  it('the bonus is offered on an employee’s own W-2 line', () => {
    expect(offersBonus({ contractType: 'W2', vendorCompany: null, sellContractId: 'sc' })).toBe(true)
  })
  it('the bonus is not offered on a 1099 line or a line paid through a supplier', () => {
    expect(offersBonus({ contractType: 'IND_1099', vendorCompany: null, sellContractId: 'sc' })).toBe(false)
    expect(offersBonus({ contractType: 'W2', vendorCompany: { id: 'v' }, sellContractId: 'sc' })).toBe(false)
  })
  it('the bonus posts as the BONUS reason with its amount in cents, its pay day, its period and its reason sentence', () => {
    expect(bonusBody(row, { amount: '500', payOn: '2026-12-10', note: 'For closing the year-end audit early.' })).toEqual({
      ok: true,
      body: { sellContractId: 'sc', personId: 'p', reason: 'BONUS', amountCents: 50_000, payOn: '2026-12-10', periodStart: '2026-12-06', note: 'For closing the year-end audit early.' },
    })
  })
  it('a bonus amount with fractions of a cent is refused, never rounded', () => {
    expect(bonusBody(row, { amount: '1.234', payOn: '2026-12-10', note: 'x' })).toMatchObject({ ok: false, field: 'amountCents' })
  })
  it('a bonus with no pay day is refused under the pay day', () => {
    expect(bonusBody(row, { amount: '5', payOn: '', note: 'x' })).toMatchObject({ ok: false, field: 'payOn' })
  })
  const form = src('src/app/dashboard/payroll/bonus-pay.tsx')
  for (const f of BONUS_FORM_FIELDS) {
    it(`the bonus form’s ${f} field is drawn and shows its refusal under itself`, () => {
      expect(form).toContain(`set('${f}')`)
      expect(form).toContain(`error={err('${f}')}`)
    })
  }
  it('the route’s refusal of the reason is shown under the reason box', () => {
    expect(form).toContain("out?.error?.field === 'reason' ? 'note'")
  })
  it('the Payroll page offers the bonus only to a seat that runs payroll, on a row that offers it', () => {
    expect(src('src/app/dashboard/payroll/page.tsx')).toContain('mayRunPay && offersBonus(row)')
  })
})

describe('the bonus reason on the pay stubs', () => {
  it('a bonus stub carries its label and its reason sentence', () => {
    const s = oneTimeStub({ period: { periodStart: day('2026-12-06'), periodEnd: day('2026-12-19'), payDate: day('2026-12-24'), calcDate: day('2026-12-20'), frequency: 'BIWEEKLY' }, personId: 'p', buyContractId: 'b', currency: 'USD', amountCents: 50_000, paidOn: '2026-12-10', label: 'A one-off bonus', note: 'For closing the year-end audit early.' })
    expect(bonusOnStub(s.lines)).toEqual({ label: 'A one-off bonus', reason: 'For closing the year-end audit early.' })
  })
  it('a stub for hours carries no bonus', () => {
    expect(bonusOnStub({ rates: [] })).toBeNull()
    expect(bonusOnStub(null)).toBeNull()
  })
  it('the pay stubs screen shows the reason under the name and a Bonus badge', () => {
    const screen = src('src/app/dashboard/payroll/pay-stubs.tsx')
    expect(screen).toContain('{s.bonus && <span className="block text-etyme-muted" data-bonus-reason>{s.bonus.reason}</span>}')
    expect(screen).toContain('<Chip tone="attention" title={s.bonus.label}>Bonus</Chip>')
    expect(src('src/app/api/payroll/stubs/route.ts')).toContain('bonus: bonusOnStub(lines)')
  })
})

describe('the pay stubs screen on a firm with no written period', () => {
  it('the stubs route answers an empty list of periods, so the Payroll page never breaks before its first pay file', () => {
    expect(src('src/app/api/payroll/stubs/route.ts')).toContain('data: { period: null, periods: [], stubs: [], totals: {} }')
  })
})
