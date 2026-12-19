import { describe, it, expect, beforeAll } from 'vitest'
import { prisma, resetDatabase } from './harness'
import { issueCreditNote, issueEtymeInvoice } from '@/lib/money/etyme-books-db'
import { TAX_NOT_CALCULATED } from '@/lib/money/billing-module'
import { confirmReportedPayment, decideRefund, readStaffPayments, refuseReportedPayment, requestRefund } from '@/lib/money/staff-payments-db'

/**
 * B5, decision 189 rule 6, on a real Postgres: staff confirm a reported
 * payment against bank proof or refuse it, and a refund is asked for by one
 * staff member and approved by another. Every name is made up.
 */

const D = (iso: string) => new Date(`${iso}T00:00:00Z`)
let firm = '', owner = '', ana = '', ben = '', cleo = ''

beforeAll(async () => {
  await resetDatabase()
  const p = (name: string, email: string) => prisma.person.create({ data: { name, primaryEmail: email } }).then((x) => x.id)
  owner = await p('Rhea Okafor', 'rhea@staff-pay.example')
  ana = await p('Ana Staff', 'ana@etyme.example'); ben = await p('Ben Staff', 'ben@etyme.example'); cleo = await p('Cleo Staff', 'cleo@etyme.example')
  firm = (await prisma.company.create({ data: { name: 'Marrow Talent', slug: 'marrow-talent', kind: 'VENDOR', edition: 'STARTER', activatedAt: D('2026-01-01') } })).id
}, 300_000)

async function invoice(key: string, reportedBy: string | null = owner) {
  const r = await issueEtymeInvoice({ tenantCompanyId: firm, kind: 'SERVICE', lines: [{ kind: 'SERVICE', description: 'Setup, 2 hours', quantity: 2, unitCents: 20000, amountCents: 40000 }], taxNote: TAX_NOT_CALCULATED, sourceKey: key, now: D('2026-11-02') }, prisma)
  if (!r.ok) throw new Error(r.says)
  if (reportedBy) {
    await prisma.etymeInvoice.update({ where: { id: r.invoice.id }, data: { status: 'REPORTED', reportedByPersonId: reportedBy, reportedAt: D('2026-11-05'), reportReference: 'WIRE-881' } })
    await prisma.etymeInvoicePaymentReport.create({ data: { invoiceId: r.invoice.id, reportedByPersonId: reportedBy, reference: 'WIRE-881' } })
  }
  return r.invoice.id
}

describe('staff confirm or refuse a reported payment', () => {
  it('a reported payment confirmed against the bank’s proof reads paid, names who confirmed it, and closes the report', async () => {
    const id = await invoice('b5-confirm')
    expect(await confirmReportedPayment({ invoiceId: id, bankProof: 'BANK-STMT-1104', byPersonId: ana, now: D('2026-11-06') }, prisma)).toMatchObject({ ok: true })
    expect(await prisma.etymeInvoice.findUnique({ where: { id } })).toMatchObject({ status: 'PAID', confirmedByPersonId: ana, proofReference: 'BANK-STMT-1104' })
    expect(await prisma.etymeInvoicePaymentReport.findFirst({ where: { invoiceId: id } })).toMatchObject({ outcome: 'CONFIRMED', decidedByPersonId: ana })
  })

  it('a payment cannot be confirmed without the bank’s proof', async () => {
    const id = await invoice('b5-noproof')
    expect(await confirmReportedPayment({ invoiceId: id, bankProof: '  ', byPersonId: ana }, prisma)).toMatchObject({ ok: false })
    expect((await prisma.etymeInvoice.findUnique({ where: { id } }))?.status).toBe('REPORTED')
  })

  it('a staff member who reported a payment cannot confirm or refuse it themselves', async () => {
    const id = await invoice('b5-self', ana)
    expect(await confirmReportedPayment({ invoiceId: id, bankProof: 'BANK-1', byPersonId: ana }, prisma)).toMatchObject({ ok: false, says: expect.stringMatching(/another person/) })
    expect(await refuseReportedPayment({ invoiceId: id, reason: 'No such wire', byPersonId: ana }, prisma)).toMatchObject({ ok: false, says: expect.stringMatching(/another person/) })
  })

  it('a refused report puts the invoice back to due and keeps the reason on the report', async () => {
    const id = await invoice('b5-refuse')
    expect(await refuseReportedPayment({ invoiceId: id, reason: '', byPersonId: ana }, prisma)).toMatchObject({ ok: false })
    expect(await refuseReportedPayment({ invoiceId: id, reason: 'No wire with that reference reached the bank', byPersonId: ana }, prisma)).toMatchObject({ ok: true })
    expect((await prisma.etymeInvoice.findUnique({ where: { id } }))?.status).toBe('ISSUED')
    expect(await prisma.etymeInvoicePaymentReport.findFirst({ where: { invoiceId: id } })).toMatchObject({ outcome: 'REFUSED', decidedByPersonId: ana, proofReference: expect.stringMatching(/No wire/) })
  })

  it('confirming an invoice already paid is refused, and the second proof is not taken as a confirmation', async () => {
    const id = await invoice('b5-twice')
    expect(await confirmReportedPayment({ invoiceId: id, bankProof: 'BANK-1', byPersonId: ana }, prisma)).toMatchObject({ ok: true })
    expect(await confirmReportedPayment({ invoiceId: id, bankProof: 'BANK-2', byPersonId: ben }, prisma)).toMatchObject({ ok: false, says: expect.stringMatching(/already recorded as paid/) })
    expect(await prisma.etymeInvoice.findUnique({ where: { id } })).toMatchObject({ confirmedByPersonId: ana, proofReference: 'BANK-1' })
  })

  it('a confirm and a refuse pressed at the same moment leave one answer: paid with the report confirmed, or due with it refused', async () => {
    const id = await invoice('b5-race')
    await Promise.all([
      confirmReportedPayment({ invoiceId: id, bankProof: 'BANK-R', byPersonId: ana, seen: 'REPORTED' }, prisma),
      refuseReportedPayment({ invoiceId: id, reason: 'No wire', byPersonId: ben }, prisma),
    ])
    const inv = await prisma.etymeInvoice.findUniqueOrThrow({ where: { id } })
    const rep = await prisma.etymeInvoicePaymentReport.findFirstOrThrow({ where: { invoiceId: id } })
    expect([['PAID', 'CONFIRMED'], ['ISSUED', 'REFUSED']]).toContainEqual([inv.status, rep.outcome])
  })

  it('an invoice nobody reported cannot have a report refused', async () => {
    const id = await invoice('b5-unreported', null)
    expect(await refuseReportedPayment({ invoiceId: id, reason: 'Nothing arrived', byPersonId: ana }, prisma)).toMatchObject({ ok: false, says: 'Only a reported payment is refused.' })
  })
})

describe('a refund is asked for by one person and approved by another', () => {
  let paid = ''
  beforeAll(async () => {
    paid = await invoice('b5-refundable')
    const r = await confirmReportedPayment({ invoiceId: paid, bankProof: 'BANK-2001', byPersonId: ana, now: D('2026-11-06') }, prisma)
    if (!r.ok) throw new Error('setup')
  })

  it('only a paid invoice can have a refund asked for', async () => {
    const id = await invoice('b5-unpaid-refund')
    expect(await requestRefund({ invoiceId: id, amountCents: 1000, reason: 'Paid twice', byPersonId: ben }, prisma)).toMatchObject({ ok: false, says: 'Only a payment confirmed as paid is refunded.' })
  })

  it('a refund asks for a reason and an amount above zero no larger than the payment, and never for a bank reference that does not exist yet', async () => {
    expect(await requestRefund({ invoiceId: paid, amountCents: 1000, reason: '', byPersonId: ben }, prisma)).toMatchObject({ ok: false })
    expect(await requestRefund({ invoiceId: paid, amountCents: 0, reason: 'Billed in error', byPersonId: ben }, prisma)).toMatchObject({ ok: false })
    expect(await requestRefund({ invoiceId: paid, amountCents: 40001, reason: 'Billed in error', byPersonId: ben }, prisma)).toMatchObject({ ok: false, says: expect.stringMatching(/more than is left/) })
  })

  let asked = ''
  it('the person who asked for a refund cannot approve or refuse it', async () => {
    const r = await requestRefund({ invoiceId: paid, amountCents: 15000, reason: 'One hour billed in error', byPersonId: ben }, prisma)
    if (!r.ok) throw new Error(r.says)
    asked = r.refund.id
    expect(await decideRefund({ refundId: r.refund.id, approve: true, byPersonId: ben }, prisma)).toMatchObject({ ok: false, says: expect.stringMatching(/You asked/) })
    expect(await decideRefund({ refundId: r.refund.id, approve: false, byPersonId: ben }, prisma)).toMatchObject({ ok: false, says: expect.stringMatching(/You asked/) })
  })

  it('the person who confirmed the payment cannot approve its refund', async () => {
    expect(await decideRefund({ refundId: asked, approve: true, byPersonId: ana }, prisma)).toMatchObject({ ok: false, says: expect.stringMatching(/recorded this payment/) })
  })

  it('a third person may refuse the refund once, and a second decision is refused', async () => {
    expect(await decideRefund({ refundId: asked, approve: false, byPersonId: cleo }, prisma)).toEqual({ ok: true, status: 'REFUSED' })
    expect(await decideRefund({ refundId: asked, approve: false, byPersonId: cleo }, prisma)).toMatchObject({ ok: false, says: 'This refund was already decided.' })
  })

  it('a refused request does not stop a second request for the same payment', async () => {
    expect(await requestRefund({ invoiceId: paid, amountCents: 15000, reason: 'Asked again with the right amount', byPersonId: ben }, prisma)).toMatchObject({ ok: true })
  })

  it('a refund over the payment is refused when it is asked', async () => {
    expect(await requestRefund({ invoiceId: paid, amountCents: 40001, reason: 'Whole service disputed', byPersonId: ben }, prisma)).toMatchObject({ ok: false, says: expect.stringMatching(/more than is left/) })
  })

  it('a refund of a payment nobody is named as recording cannot be approved', async () => {
    const id = await invoice('b5-unrecorded', null)
    await prisma.etymeInvoice.update({ where: { id }, data: { status: 'PAID', paidAt: D('2026-11-04') } })
    const r = await requestRefund({ invoiceId: id, amountCents: 1000, reason: 'Old row', byPersonId: ben }, prisma)
    if (!r.ok) throw new Error(r.says)
    expect(await decideRefund({ refundId: r.refund.id, approve: true, byPersonId: cleo }, prisma)).toMatchObject({ ok: false, says: expect.stringMatching(/Nobody is named/) })
  })

  it('the staff queue lists reported payments, paid invoices and refunds by firm name', async () => {
    const q = await readStaffPayments(prisma)
    expect(q.reported.map((x) => x.firm)).toContain('Marrow Talent')
    expect(q.refunds.find((r) => r.id === asked)).toMatchObject({ status: 'REFUSED', invoice: { firm: 'Marrow Talent' } })
    expect(q.paid.some((x) => x.id === paid)).toBe(true)
  })
})

describe('an approved refund is a credit note against the original invoice, never an edit of it (Pax, Dec 12)', () => {
  let paid = '', asked = ''
  beforeAll(async () => {
    paid = await invoice('b5-approvable')
    const r = await confirmReportedPayment({ invoiceId: paid, bankProof: 'BANK-3001', byPersonId: ana, now: D('2026-11-06') }, prisma)
    if (!r.ok) throw new Error('setup')
    const q = await requestRefund({ invoiceId: paid, amountCents: 15000, reason: 'One hour billed in error', byPersonId: ben }, prisma)
    if (!q.ok) throw new Error(q.says)
    asked = q.refund.id
  })

  it('a third person’s approval turns the refund approved and issues a credit note for its amount against the original invoice, in one entry', async () => {
    const before = await prisma.etymeInvoice.findUnique({ where: { id: paid } })
    const out = await decideRefund({ refundId: asked, approve: true, byPersonId: cleo, now: D('2026-11-10') }, prisma)
    expect(out).toMatchObject({ ok: true, status: 'APPROVED', creditNote: { amountCents: 15000 } })
    expect(await prisma.paymentRefund.findUnique({ where: { id: asked } })).toMatchObject({ status: 'APPROVED', approvedByPersonId: cleo })
    const notes = await prisma.etymeCreditNote.findMany({ where: { invoiceId: paid } })
    expect(notes).toHaveLength(1)
    expect(notes[0]).toMatchObject({ amountCents: 15000, byPersonId: cleo, sourceKey: `refund:${asked}`, reason: expect.stringMatching(/One hour billed in error/) })
    // The original invoice is never edited: same total, same status, same paid date.
    expect(await prisma.etymeInvoice.findUnique({ where: { id: paid } })).toMatchObject({ totalCents: before!.totalCents, status: 'PAID', paidAt: before!.paidAt })
  })

  it('Etyme’s fee on the invoice reverses in that same entry: a negative revenue line in the month of the approval, naming the original invoice', async () => {
    const note = await prisma.etymeCreditNote.findFirstOrThrow({ where: { sourceKey: `refund:${asked}` } })
    const inv = await prisma.etymeInvoice.findUniqueOrThrow({ where: { id: paid } })
    expect(await prisma.platformLedgerEntry.findUnique({ where: { sourceKey: `cn:${note.id}` } })).toMatchObject({ month: '2026-11', kind: 'REVENUE', line: 'Services', amountCents: -15000, tenantCompanyId: firm, note: expect.stringContaining(inv.number) })
  })

  it('a service invoice earns no partner share, so its refund writes no partner entry', async () => {
    expect(await prisma.affiliateCommissionEntry.count({ where: { tenantCompanyId: firm } })).toBe(0)
  })

  it('a second approval is refused and issues no second credit note', async () => {
    expect(await decideRefund({ refundId: asked, approve: true, byPersonId: cleo, now: D('2026-11-10') }, prisma)).toMatchObject({ ok: false })
    expect(await prisma.etymeCreditNote.count({ where: { invoiceId: paid } })).toBe(1)
  })

  it('an approved refund counts against what is left: a refund for more than the rest is refused when it is asked', async () => {
    expect(await requestRefund({ invoiceId: paid, amountCents: 25001, reason: 'The rest and a cent more', byPersonId: ben }, prisma)).toMatchObject({ ok: false, says: expect.stringMatching(/more than is left/) })
  })

  it('an approval in a closed month writes nothing: the refund stays waiting and no credit note is issued', async () => {
    const q = await requestRefund({ invoiceId: paid, amountCents: 5000, reason: 'Part of an hour billed in error', byPersonId: ben }, prisma)
    if (!q.ok) throw new Error(q.says)
    await prisma.monthClose.create({ data: { month: '2026-10', lockedByPersonId: ana, report: {} } })
    const out = await decideRefund({ refundId: q.refund.id, approve: true, byPersonId: cleo, now: D('2026-10-31') }, prisma)
    expect(out).toMatchObject({ ok: false })
    expect(await prisma.paymentRefund.findUnique({ where: { id: q.refund.id } })).toMatchObject({ status: 'REQUESTED', approvedByPersonId: null })
    expect(await prisma.etymeCreditNote.count({ where: { invoiceId: paid } })).toBe(1)
  })

  it('a month invoice’s refund passes every gate and is refused in a sentence, because matching it to the partner’s receipt and the paid-through month is not ruled', async () => {
    const r = await issueEtymeInvoice({ tenantCompanyId: firm, kind: 'SUBSCRIPTION', periodStart: D('2026-11-01'), periodEnd: D('2026-11-30'), lines: [{ kind: 'SEATS', description: 'Seats, November', quantity: 1, unitCents: 9900, amountCents: 9900 }], taxNote: TAX_NOT_CALCULATED, sourceKey: 'b5-month', now: D('2026-11-02') }, prisma)
    if (!r.ok) throw new Error(r.says)
    await prisma.etymeInvoice.update({ where: { id: r.invoice.id }, data: { status: 'PAID', paidAt: D('2026-11-04'), confirmedByPersonId: ana, confirmedAt: D('2026-11-04'), proofReference: 'BANK-4001' } })
    const q = await requestRefund({ invoiceId: r.invoice.id, amountCents: 9900, reason: 'Seat removed before the month began', byPersonId: ben }, prisma)
    if (!q.ok) throw new Error(q.says)
    expect(await decideRefund({ refundId: q.refund.id, approve: true, byPersonId: cleo, now: D('2026-11-10') }, prisma)).toMatchObject({ ok: false, says: expect.stringMatching(/month invoice.*not ruled/) })
    expect(await prisma.paymentRefund.findUnique({ where: { id: q.refund.id } })).toMatchObject({ status: 'REQUESTED' })
    expect(await prisma.etymeCreditNote.count({ where: { invoiceId: r.invoice.id } })).toBe(0)
  })

  it('the staff queue names each refund’s invoice kind, so the screen offers Approve only where it is ruled', async () => {
    const q = await readStaffPayments(prisma)
    expect(q.refunds.find((x) => x.id === asked)).toMatchObject({ status: 'APPROVED', invoice: { kind: 'SERVICE' } })
  })
})

describe('a staff credit note and an approved refund share the invoice’s lock, so together they never take back more than the invoice', () => {
  const pause = (ms: number) => new Promise((r) => setTimeout(r, ms))

  it('a staff credit note waits while another decision holds the invoice’s lock, and is issued once the lock is let go', async () => {
    const id = await invoice('b5-lock-wait', null)
    let settled = false
    let note: Promise<Awaited<ReturnType<typeof issueCreditNote>>> | null = null
    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "EtymeInvoice" WHERE id = ${id} FOR UPDATE`
      note = issueCreditNote({ invoiceId: id, amountCents: 10000, reason: 'Half an hour billed in error', byPersonId: ana, now: D('2026-11-10') }, prisma).finally(() => { settled = true })
      await pause(600)
      expect(settled).toBe(false)
      expect(await prisma.etymeCreditNote.count({ where: { invoiceId: id } })).toBe(0)
    })
    expect(await note).toMatchObject({ ok: true, already: false })
    expect(await prisma.etymeCreditNote.count({ where: { invoiceId: id } })).toBe(1)
  })

  it('a refund approved and a staff credit note issued at the same moment for more than the invoice together: one is written, the other is refused, and the ledger takes back only what was written', async () => {
    for (let k = 0; k < 5; k++) {
      const id = await invoice(`b5-lock-race-${k}`)
      const c = await confirmReportedPayment({ invoiceId: id, bankProof: `BANK-5${k}`, byPersonId: ana, now: D('2026-11-06') }, prisma)
      if (!c.ok) throw new Error(c.says)
      const q = await requestRefund({ invoiceId: id, amountCents: 30000, reason: 'Ninety minutes billed in error', byPersonId: ben }, prisma)
      if (!q.ok) throw new Error(q.says)
      const [refund, staff] = await Promise.all([
        decideRefund({ refundId: q.refund.id, approve: true, byPersonId: cleo, now: D('2026-11-10') }, prisma),
        issueCreditNote({ invoiceId: id, amountCents: 30000, reason: 'Ninety minutes billed in error, corrected by staff', byPersonId: ana, now: D('2026-11-10') }, prisma),
      ])
      expect([refund.ok, staff.ok].filter(Boolean)).toHaveLength(1)
      const notes = await prisma.etymeCreditNote.findMany({ where: { invoiceId: id } })
      expect(notes.reduce((n, x) => n + x.amountCents, 0)).toBe(30000)
      const ledger = await prisma.platformLedgerEntry.findMany({ where: { sourceKey: { in: notes.map((x) => `cn:${x.id}`) } } })
      expect(ledger.reduce((n, x) => n + x.amountCents, 0)).toBe(-30000)
      expect((await prisma.paymentRefund.findUnique({ where: { id: q.refund.id } }))?.status).toBe(refund.ok ? 'APPROVED' : 'REQUESTED')
    }
  })
})
