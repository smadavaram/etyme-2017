import { describe, it, expect, beforeAll } from 'vitest'
import { prisma, resetDatabase } from './harness'
import { issueEtymeInvoice } from '@/lib/money/etyme-books-db'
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

  it('a third person’s approval passes every gate and is still refused, because how a refunded Etyme invoice is corrected is not ruled', async () => {
    const out = await decideRefund({ refundId: asked, approve: true, byPersonId: cleo, now: D('2026-11-10') }, prisma)
    expect(out).toMatchObject({ ok: false, says: expect.stringMatching(/not ruled/) })
    expect(await prisma.paymentRefund.findUnique({ where: { id: asked } })).toMatchObject({ status: 'REQUESTED', approvedByPersonId: null })
    expect((await prisma.etymeInvoice.findUnique({ where: { id: paid } }))?.status).toBe('PAID')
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
