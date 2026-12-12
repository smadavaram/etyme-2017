import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { ORDER_FORM_FIELDS } from '@/app/dashboard/contracts/order-form'
import { voidVerdict, voidBody, type VoidInput } from '@/lib/money/bill-void'

/**
 * Every question a route asks, its screen has a field for (CLAUDE.md,
 * "How work is verified" 8; owner's rule 2026-12-09: a screen is done only
 * with a unit test for every field on it). One sentence per field on each
 * screen added or changed since ac4dedb57: the field is offered, it is sent
 * under the name the route reads, and the route's refusal is shown as the
 * route's own sentence.
 */

const src = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')

describe('the order form on the contract screen, field by field', () => {
  const panel = src('src/app/dashboard/contracts/order-panel.tsx')
  const route = src('src/app/api/contracts/[id]/order/route.ts')
  for (const f of ORDER_FORM_FIELDS) {
    it(`the ${f} field shows the route’s refusal for it under the field itself`, () => {
      expect(panel).toContain(`error={err('${f}')}`)
    })
  }
  it('the order form sends every field under the name the route reads, from one list', () => {
    expect(panel).toContain('for (const f of ORDER_FORM_FIELDS) if (values[f]) body[f]')
    for (const f of ORDER_FORM_FIELDS) expect(route).toContain(`body.${f}`)
  })
  it('the amount and the net days are sent as numbers, the rest as typed', () => {
    expect(panel).toContain("f === 'amount' || f === 'paymentTerms' ? Number(values[f])")
  })
  it('a refusal that names no field is shown as the route’s own sentence above Save', () => {
    expect(panel).toContain("out?.error?.message")
    expect(panel).toContain('{error && !error.field && <FormMessage tone="error">{error.message}</FormMessage>}')
  })
})

describe('the void form on a bill, field by field', () => {
  const form = src('src/app/dashboard/invoices/void-bill.tsx')
  const route = src('src/app/api/invoices/[id]/void/route.ts')
  const bill = (over: Partial<VoidInput>): VoidInput => ({
    number: 'INV-1001', status: 'SUBMITTED', currency: 'USD', totalMinor: 10_000, paidMinor: 0, paymentCount: 0, creditNoteCount: 0,
    lines: [{ timesheetId: 'ts1', expenseId: null, milestoneId: null, sellContractId: 'sc1', amountCents: 10_000, taxAmountCents: null }],
    reasonCode: 'RATE_WRONG', note: null, ...over,
  })

  it('the reason is offered as a choice and sent as reasonCode, the name the route reads', () => {
    expect(form).toContain('id="void-reason"')
    expect(Object.keys(voidBody('GOODWILL', ''))).toContain('reasonCode')
    expect(route).toContain('body?.reasonCode')
  })
  it('the note is offered as a box and sent as note, the name the route reads', () => {
    expect(form).toContain('id="void-note"')
    expect(voidBody('OTHER_SAY_WHY', 'Billed to the wrong entity.').note).toBe('Billed to the wrong entity.')
    expect(route).toContain('body?.note')
  })
  it('a void with no reason is refused in a sentence naming reasonCode, and the form shows the route’s sentence', () => {
    const v = voidVerdict(bill({ reasonCode: '' }))
    expect(v.ok).toBe(false)
    if (!v.ok) { expect(v.field).toBe('reasonCode'); expect(v.says.length).toBeGreaterThan(10) }
    expect(form).toContain("setSaid(j?.error?.message")
    expect(form).toContain('role="alert"')
  })
  it('"something else" with no sentence in the note is refused naming the note, and the form shows the route’s sentence', () => {
    const v = voidVerdict(bill({ reasonCode: 'OTHER_SAY_WHY', note: null }))
    expect(v.ok).toBe(false)
    if (!v.ok) expect(v.field).toBe('note')
  })
})

describe('the Payments to Etyme screen, field by field', () => {
  // The queue moved into a shared component (package 3) so the Superadmin page draws it too.
  const page = src('src/components/staff/etyme-payments-queue.tsx')
  const route = src('src/app/api/billing/staff-payments/route.ts')

  it('the bank proof is offered on each reported payment and sent as bankProof, the name the route reads', () => {
    expect(page).toContain('aria-label={`Bank proof for ${x.number}`}')
    expect(page).toContain("act: 'CONFIRM', invoiceId: x.id, bankProof: val(`p-${x.id}`)")
    expect(route).toContain("bankProof: str('bankProof')")
  })
  it('the reason to refuse a report is offered and sent as reason, the name the route reads', () => {
    expect(page).toContain('aria-label={`Reason to refuse the report on ${x.number}`}')
    expect(page).toContain("act: 'REFUSE_REPORT', invoiceId: x.id, reason: val(`n-${x.id}`)")
    expect(route).toMatch(/case 'REFUSE_REPORT':[^\n]*reason: str\('reason'\)/)
  })
  it('the refund amount is offered and sent in whole cents as amountCents, the name the route reads', () => {
    expect(page).toContain('aria-label={`Refund amount for ${x.number}`}')
    expect(page).toContain('Math.round(Number(val(`a-${x.id}`)) * 100)')
    expect(page).toContain("act: 'REQUEST_REFUND', invoiceId: x.id, amountCents: cents")
    expect(route).toContain('amountCents: Number(body.amountCents)')
  })
  it('a refund amount that is not money is sent as not-a-number, so the route refuses it in its own sentence', () => {
    expect(page).toContain(': NaN')
    expect(src('src/lib/money/staff-payments-db.ts')).toContain('A refund is above zero, in whole cents.')
  })
  it('the refund reason is offered and sent as reason, the name the route reads', () => {
    expect(page).toContain('aria-label={`Refund reason for ${x.number}`}')
    expect(page).toContain("amountCents: cents, reason: val(`r-${x.id}`)")
    expect(route).toMatch(/case 'REQUEST_REFUND':[^\n]*reason: str\('reason'\)/)
    expect(src('src/lib/money/staff-payments-db.ts')).toContain('Say why this payment is refunded.')
  })
  it('every refusal from the route is shown as the route’s own sentence', () => {
    expect(route).toContain("message: r.says")
    expect(page).toContain('setFailed((e as Error).message)')
    expect(page).toContain('role="alert"')
    expect(src('src/lib/read-response.ts')).toContain('error?.message')
  })
})

describe('the pay stubs section on Payroll, field by field', () => {
  const stubs = src('src/app/dashboard/payroll/pay-stubs.tsx')
  const route = src('src/app/api/payroll/stubs/route.ts')
  it('the pay period is offered as a choice of written periods and sent as period, the name the route reads', () => {
    expect(stubs).toContain('aria-label="Pay period"')
    expect(stubs).toContain('?period=${period}')
    expect(route).toContain("searchParams.get('period')")
  })
})

describe('the client fee screen, field by field', () => {
  const page = src('src/app/dashboard/ar/client-fee/page.tsx')
  const route = src('src/app/api/settings/billing/absorb/route.ts')
  it('the reason is offered and sent as reason with the client and the choice, the names the route reads', () => {
    expect(page).toContain('aria-label="Reason (required)"')
    expect(page).toContain('clientCompanyId: row.clientCompanyId, absorb: !row.absorb, reason')
    for (const k of ['clientCompanyId', 'absorb', 'reason']) expect(route).toContain(k)
  })
})
