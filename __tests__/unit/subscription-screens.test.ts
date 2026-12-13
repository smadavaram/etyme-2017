import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import {
  subscriptionRow, receiptPayload, RECORD_PAYMENT_FIELDS, EMPTY_PAYMENT, dollars, paidThroughSays, formFieldOf, statementHref, HOW_TO_PAY,
} from '@/components/settings/plan-words'
import { parseReceiptBody } from '@/lib/money/subscription-door'

const read = (p: string) => readFileSync(p, 'utf8')

describe('the plan screens for subscriptions (records 126, 127, 138)', () => {
  it('the Superadmin subscriptions list shows firm name, paid-through date and amount due only', () => {
    const row = subscriptionRow({ id: 'c1', name: 'Corvane Packaging', paidThrough: new Date('2027-03-31T00:00:00Z'), ...({ domain: 'x.example' } as object) } as any, 2000)
    expect(Object.keys(row).sort()).toEqual(['companyId', 'dueMonthlyCents', 'firm', 'paidThrough'])
    expect(row).toEqual({ companyId: 'c1', firm: 'Corvane Packaging', paidThrough: '2027-03-30', dueMonthlyCents: 2000 })
    const route = read('src/app/api/superadmin/subscriptions/route.ts')
    expect(route).toContain("select: { id: true, name: true, paidThrough: true }")
    expect(route).toMatch(/recordRefusal/)
  })

  it('an amount due that cannot be counted reads Not known, never zero', () => {
    expect(dollars(null)).toBe('Not known')
    expect(dollars(0)).toBe('$0.00')
    expect(paidThroughSays(null)).toBe('Nothing paid yet')
  })

  it('staff record a paid receipt from the Superadmin page', () => {
    const page = read('src/app/dashboard/superadmin/page.tsx')
    expect(page).toContain('<SubscriptionsPanel />')
    const panel = read('src/app/dashboard/superadmin/subscriptions-panel.tsx')
    expect(panel).toContain("'/api/payroll/subscription-receipts'")
    expect(panel).toContain('RECORD_PAYMENT_FIELDS.map')
    const body = receiptPayload({ ...EMPTY_PAYMENT, tenantCompanyId: 'c1', periodStart: '2027-03-01', periodEnd: '2027-03-31', paidOn: '2027-03-14', contractor: '1,234.50', reason: 'Transfer arrived' })
    const parsed = parseReceiptBody(body)
    expect(parsed.ok).toBe(true)
    if (parsed.ok) { expect(parsed.body.contractorCents).toBe(123450); expect(parsed.body.platformFeeCents).toBe(0) }
  })

  it('every question the receipt route asks, the Superadmin form has a field for', () => {
    const full = { ...EMPTY_PAYMENT, tenantCompanyId: 'c1', periodStart: '2027-03-01', periodEnd: '2027-03-31', paidOn: '2027-03-14', contractor: '10', reason: 'r' }
    for (const k of ['tenantCompanyId', 'periodStart', 'periodEnd', 'paidOn', 'contractor', 'reason'] as const) {
      const r = parseReceiptBody(receiptPayload({ ...full, [k]: '' }))
      expect(r.ok).toBe(false)
      if (!r.ok) expect(RECORD_PAYMENT_FIELDS.map((f) => f.key)).toContain(formFieldOf(r.field))
    }
  })

  it('an amount typed with more than two decimals is refused by the route, never rounded', () => {
    const r = parseReceiptBody(receiptPayload({ ...EMPTY_PAYMENT, tenantCompanyId: 'c1', periodStart: '2027-03-01', periodEnd: '2027-03-31', paidOn: '2027-03-14', contractor: '10.005', reason: 'r' }))
    expect(r.ok).toBe(false)
  })

  it('an Owner sees her own plan and statement link in Settings › Plan & billing (decision 177)', () => {
    expect(read('src/app/dashboard/settings/billing/page.tsx')).toContain('<PlanPanel />')
    const panel = read('src/components/settings/plan-panel.tsx')
    expect(panel).toContain("'/api/settings/plan'")
    expect(panel).toContain('Open your statement')
    expect(panel).toContain('HOW_TO_PAY')
    expect(HOW_TO_PAY).toContain('A payment link for every charge')
    expect(HOW_TO_PAY).not.toMatch(/bank transfer|bank details/i)
    expect(statementHref('c 1')).toBe('/api/payroll/statement?companyId=c%201')
    const route = read('src/app/api/settings/plan/route.ts')
    expect(route).toContain('mayReadStatement')
    expect(route).toContain('staff: false')
  })
})

describe('the paid-through day on the two plan screens', () => {
  it('the Superadmin list shows the last paid day, not the day after', () => {
    const row = subscriptionRow({ id: 'c1', name: 'Firm', paidThrough: new Date('2026-12-01T00:00:00.000Z') }, 100)
    expect(row.paidThrough).toBe('2026-11-30')
    expect(subscriptionRow({ id: 'c1', name: 'Firm', paidThrough: null }, null).paidThrough).toBeNull()
  })
  it("the Owner's plan shows the last paid day", () => {
    const src = read('src/app/api/settings/plan/route.ts')
    expect(src).toContain('paidThroughDay(company.paidThrough)')
    expect(src).not.toContain('toISOString().slice(0, 10)')
  })
  it('the Firm choice on the payment form has a label', () => {
    expect(read('src/app/dashboard/superadmin/subscriptions-panel.tsx')).toMatch(/<select\s+aria-label=\{f\.label\}/)
  })
})
