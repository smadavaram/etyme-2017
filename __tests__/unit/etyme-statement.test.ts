import { describe, it, expect, vi } from 'vitest'
import { firmStatement, lateLineDescription, lateMonthOf, type StatementInvoice } from '@/lib/money/etyme-statement'
import { creditNoteFor } from '@/lib/money/tenant-fee'

/** B3: a firm's monthly statement from Etyme, read back from its issued invoice (decisions 177, 189, 191). */

const inv = (over: Partial<StatementInvoice> = {}): StatementInvoice => ({
  number: 'ET-2027-0001', periodStart: new Date('2027-01-01T00:00:00Z'), currency: 'USD',
  subtotalCents: 66300 + 1900, taxCents: 0, totalCents: 66300 + 1900, status: 'ISSUED',
  lines: [
    { kind: 'SEATS', description: 'Seats, prorated', quantity: 1, amountCents: 1900 },
    { kind: 'FLOW_SELLER', description: 'Flow fee', quantity: 1, amountCents: 46400 },
    { kind: 'CLIENT_FEE_ABSORBED', description: 'Client fee', quantity: 1, amountCents: 19900 },
    { kind: 'TAX', description: 'Tax not yet calculated', quantity: 1, amountCents: 0 },
  ],
  creditNotes: [],
  ...over,
})

describe('a firm’s statement from Etyme', () => {
  it('the agency that absorbs a client’s fee reads it as its own line beside its 2%, as in Sharath’s worked example', () => {
    const s = firmStatement(inv())
    expect(s.ok).toBe(true)
    if (!s.ok) return
    expect(s.lines.map((l) => l.label)).toEqual(['Seats', 'Flow fee', 'Client fee you pay', 'Tax not yet calculated'])
    expect(s.lines.find((l) => l.kind === 'FLOW_SELLER')!.amountCents + s.lines.find((l) => l.kind === 'CLIENT_FEE_ABSORBED')!.amountCents).toBe(66300)
    expect(s.month).toBe('2027-01')
    expect(s.badge).toBe('Due')
  })

  it('a late payment’s difference is its own line labeled with the month it belongs to', () => {
    const late = lateLineDescription('Flow fee, late payment', '2026-11')
    expect(lateMonthOf(late)).toBe('2026-11')
    const s = firmStatement(inv({
      subtotalCents: 1900 + 500, totalCents: 1900 + 500,
      lines: [{ kind: 'SEATS', description: 'Seats', quantity: 1, amountCents: 1900 }, { kind: 'FLOW_SELLER', description: late, quantity: 1, amountCents: 500 }],
    }))
    expect(s.ok && s.lines[1].lateFor).toBe('2026-11')
    expect(s.ok && s.counts.lateLines).toBe(1)
    expect(s.ok && s.lines[0].lateFor).toBeNull()
  })

  it('a late line is never labeled with a month that is not a month', () => {
    expect(() => lateLineDescription('Flow fee', '2026-13')).toThrow()
    expect(lateMonthOf('Flow fee for November')).toBeNull()
  })

  it('credit notes are listed under the statement and the net is what it billed less them, never an edited invoice', () => {
    const s = firmStatement(inv({ creditNotes: [{ number: 'CN-1', amountCents: 4640, reason: 'Refund reversed the fee' }] }))
    expect(s.ok && s.totalCents).toBe(68200)
    expect(s.ok && s.creditedCents).toBe(4640)
    expect(s.ok && s.netCents).toBe(63560)
  })

  it('a statement whose lines do not add up to its total is refused in a sentence, never shown', () => {
    const s = firmStatement(inv({ totalCents: 70000 }))
    expect(s.ok).toBe(false)
    expect(!s.ok && s.says).toMatch(/do not add up/)
  })

  it('credit notes worth more than the statement billed are refused, never shown as money owed back', () => {
    const s = firmStatement(inv({ creditNotes: [{ number: 'CN-1', amountCents: 99999, reason: 'x' }] }))
    expect(s.ok).toBe(false)
  })

  it('a line Etyme does not bill, such as staffing money, refuses the statement', () => {
    const s = firmStatement(inv({ subtotalCents: 1000, totalCents: 1000, lines: [{ kind: 'CONTRACTOR_PAY', description: 'Gross pay', quantity: 1, amountCents: 1000 }] }))
    expect(!s.ok && s.says).toMatch(/does not bill/)
  })

  it('a statement in another currency is refused rather than shown beside dollars', () => {
    expect(firmStatement(inv({ currency: 'INR' })).ok).toBe(false)
  })

  it('a line that is not whole cents refuses the statement', () => {
    const s = firmStatement(inv({ subtotalCents: 10.5, totalCents: 10.5, lines: [{ kind: 'SEATS', description: 's', quantity: 1, amountCents: 10.5 }] }))
    expect(s.ok).toBe(false)
  })

  it('a reported payment reads as waiting for Etyme, never as paid', () => {
    expect((firmStatement(inv({ status: 'REPORTED' })) as { badge: string }).badge).toBe('Reported, waiting for Etyme')
    expect((firmStatement(inv({ status: 'PAID' })) as { badge: string }).badge).toBe('Paid')
  })

  it('a late line written by the credit-note arithmetic reads back with its month on the next statement', () => {
    const out = creditNoteFor({ invoicedFeeCents: 10000, creditedBeforeCents: 0, extraBilledBeforeCents: 0, recomputedFeeCents: 15000, partnerShareBpAtInvoice: 0, partnerPaidCents: 0, partnerReversedBeforeCents: 0, serviceMonth: '2026-11' })
    expect(out.ok && out.extraLine).toBeTruthy()
    const says = (out as { extraLine: { cents: number; says: string } }).extraLine.says
    const s = firmStatement(inv({
      subtotalCents: 1900 + 5000, totalCents: 1900 + 5000,
      lines: [{ kind: 'SEATS', description: 'Seats', quantity: 1, amountCents: 1900 }, { kind: 'FLOW_SELLER', description: says, quantity: 1, amountCents: 5000 }],
    }))
    expect(s.ok && s.lines[1].lateFor).toBe('2026-11')
    expect(s.ok && s.counts.lateLines).toBe(1)
  })

  it('each line carries its own stored words, so a rate, a client or a service is said as the invoice says it, never a fixed rate', () => {
    const s = firmStatement(inv({
      subtotalCents: 3000 + 4000, totalCents: 3000 + 4000,
      lines: [
        { kind: 'FLOW_SELLER', description: 'Flow fee, seller side, 3%', quantity: 1, amountCents: 3000 },
        { kind: 'SERVICE', description: 'Data import, 4 hours', quantity: 4, amountCents: 4000 },
      ],
    }))
    expect(s.ok && s.lines.map((l) => l.description)).toEqual(['Flow fee, seller side, 3%', 'Data import, 4 hours'])
    expect(s.ok && s.lines.some((l) => /\d%/.test(l.label))).toBe(false)
  })

  it('tax at $0 reads "Tax not yet calculated" and is not counted as a line', () => {
    const s = firmStatement(inv())
    expect(s.ok && s.taxNote).toBe('Tax not yet calculated')
    expect(s.ok && s.counts.lines).toBe(3)
  })

  it('an unpaid statement credited in full reads "Credited in full" with nothing due, never "Due"', () => {
    const s = firmStatement(inv({ creditNotes: [{ number: 'CN-1', amountCents: 68200, reason: 'Refund' }] }))
    expect(s.ok && s.badge).toBe('Credited in full')
    expect(s.ok && s.amountDueCents).toBe(0)
  })

  it('a part-credited statement names the net as the amount due', () => {
    const s = firmStatement(inv({ creditNotes: [{ number: 'CN-1', amountCents: 4640, reason: 'Refund' }] }))
    expect(s.ok && s.badge).toBe('Due')
    expect(s.ok && s.amountDueCents).toBe(63560)
  })

  it('a statement with no period names no month rather than guessing one', () => {
    expect((firmStatement(inv({ periodStart: null })) as { month: string | null }).month).toBeNull()
  })
})

const db = vi.hoisted(() => ({ role: { findUnique: vi.fn(async () => ({ name: 'Owner' })) }, billingCharge: { findMany: vi.fn(async () => []) } }))
vi.mock('@/lib/db', () => ({ prisma: db }))
vi.mock('@/lib/access-log', () => ({ accessActor: () => ({}), recordRefusal: vi.fn(async () => {}) }))
vi.mock('@/lib/money/billing-db', () => ({ readBilling: vi.fn(async () => ({})) }))
vi.mock('@/lib/money/etyme-books-db', () => ({ readFirmInvoices: vi.fn(async () => [{ ...inv(), id: 'i1', chargeId: null }]) }))
vi.mock('@/lib/api-context', () => ({
  getCallerContext: async () => ({ caller: { company: { id: 'co1' }, context: { roleId: 'r1' }, person: { id: 'p1' }, permissions: ['invoices.read'], isService: false, readOnly: false } }),
}))
vi.mock('@/lib/permissions', () => ({ hasPermission: () => true }))

describe('the Plan & billing route', () => {
  it('the Owner’s Plan & billing reads each invoice as its statement', async () => {
    const { GET } = await import('@/app/api/settings/billing/route')
    const res = await GET(new Request('http://x/api/settings/billing?month=2027-01') as never)
    const body = await res.json()
    expect(body.data.statements).toHaveLength(1)
    expect(body.data.statements[0]).toMatchObject({ ok: true, number: 'ET-2027-0001', netCents: 68200 })
  })
})

describe('the Plan & billing route, after a credit', () => {
  it('an invoice with a credit note against it shows no pay link for its original total', async () => {
    const books = await import('@/lib/money/etyme-books-db')
    ;(books.readFirmInvoices as any).mockResolvedValueOnce([{ ...inv({ creditNotes: [{ number: 'CN-1', amountCents: 4640, reason: 'Refund' }] }), id: 'i1', chargeId: 'ch1' }])
    const { GET } = await import('@/app/api/settings/billing/route')
    const body = await (await GET(new Request('http://x/api/settings/billing') as never)).json()
    expect(body.data.invoices[0].payLinkUrl).toBeNull()
    expect(body.data.statements[0].amountDueCents).toBe(63560)
  })
})
