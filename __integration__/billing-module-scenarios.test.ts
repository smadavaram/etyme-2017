import { describe, it, expect, beforeAll } from 'vitest'
import { prisma, resetDatabase } from './harness'
import type { SpentCheck } from '@/lib/identity/second-check'
import { proratedSeats, monthInvoiceLines, TAX_NOT_CALCULATED } from '@/lib/money/billing-module'
import { closeMonth, issueCreditNote, issueEtymeInvoice, markEtymeInvoicePaid, postLedger } from '@/lib/money/etyme-books-db'
import { tenantIsReadOnly } from '@/lib/tenant-state'
import { activateTenant, createAffiliate, setPayoutDetails } from '@/lib/money/affiliate-registry'
import { markSubscriptionPaid } from '@/lib/money/affiliate-receipts'
import { approvePayout, closeStatement, confirmPayout, draftPayout, issuePayoutFile, AFFILIATE_PAYOUT_ACT } from '@/lib/money/affiliate-payout'

/**
 * Decision 177, gate 3: five scenarios on a real Postgres through the
 * billing module and Etyme's books. Every name is made up. Nothing is
 * charged: there is no payment key, and Etyme never pulls money.
 */

const D = (iso: string) => new Date(`${iso}T00:00:00Z`)
const ENV = { ETYME_DATA_SEAL_KEY: 'a'.repeat(64) }
let firm = '', staffId = '', ownerId = ''

beforeAll(async () => {
  await resetDatabase()
  staffId = (await prisma.person.create({ data: { name: 'Books Staff', primaryEmail: 'books-staff@etyme.example' } })).id
  ownerId = (await prisma.person.create({ data: { name: 'Lena Varga', primaryEmail: 'lena@billing-scenario.example' } })).id
  firm = (await prisma.company.create({ data: { name: 'Halden Staffing', slug: 'halden-staffing', kind: 'VENDOR', edition: 'STARTER', activatedAt: D('2026-01-01') } })).id
}, 300_000)

async function invoiceFor(key: string, now: Date, periodEnd: Date | null = null) {
  const seats = proratedSeats({ monthStart: D('2026-12-01'), startSeats: 2, changes: [{ day: 16, delta: 1 }] })
  if (!seats.ok) throw new Error(seats.says)
  const l = monthInvoiceLines({ seats })
  if (!l.ok) throw new Error(l.says)
  const r = await issueEtymeInvoice({ tenantCompanyId: firm, kind: 'SUBSCRIPTION', lines: l.lines, taxNote: TAX_NOT_CALCULATED, periodStart: D('2026-12-01'), periodEnd, sourceKey: key, now }, prisma)
  if (!r.ok) throw new Error(r.says)
  return r.invoice
}

describe('the billing module on the record (decision 177)', () => {
  // Decision 210 supersedes the $19 seat: the month is the tier's price for the seat count, never a per-seat sum.
  it('a third seat added on December 16 stays inside Tier 1: the month is $49.00, never 78 seat-days at a seat price, with a $0.00 tax line', async () => {
    const inv = await invoiceFor('scn-prorate', D('2026-12-31'))
    expect(inv.lines.map((x) => [x.kind, x.amountCents])).toEqual([['SEATS', 4900], ['TAX', 0]])
    expect(inv).toMatchObject({ totalCents: 4900, taxCents: 0, taxNote: 'Tax not yet calculated', currency: 'USD', status: 'ISSUED' })
    expect(await prisma.platformLedgerEntry.findFirst({ where: { sourceKey: `inv:${inv.id}:0` } })).toMatchObject({ kind: 'REVENUE', line: 'Seats', amountCents: 4900, month: '2026-12' })
  })

  it('a credit note is the only correction to an invoice: the invoice is unchanged and the ledger takes the negative', async () => {
    const inv = await invoiceFor('scn-credit', D('2026-12-31'))
    expect(await issueCreditNote({ invoiceId: inv.id, amountCents: 1000, reason: '', byPersonId: staffId }, prisma)).toMatchObject({ ok: false })
    expect(await issueCreditNote({ invoiceId: inv.id, amountCents: 5000, reason: 'More than billed' , byPersonId: staffId }, prisma)).toMatchObject({ ok: false })
    const cn = await issueCreditNote({ invoiceId: inv.id, amountCents: 1900, reason: 'One seat billed in error.', byPersonId: staffId, now: D('2026-12-31') }, prisma)
    expect(cn).toMatchObject({ ok: true })
    const after = await prisma.etymeInvoice.findUniqueOrThrow({ where: { id: inv.id } })
    expect([after.totalCents, after.subtotalCents]).toEqual([4900, 4900])
    expect(await prisma.platformLedgerEntry.findFirst({ where: { note: { contains: inv.number }, amountCents: -1900 } })).toMatchObject({ kind: 'REVENUE' })
  })

  it('a credit note for one refund, asked for twice, is issued once', async () => {
    const inv = await invoiceFor('scn-credit-once', D('2026-12-31'))
    const one = await issueCreditNote({ invoiceId: inv.id, amountCents: 900, reason: 'Refund of a settled payment.', byPersonId: staffId, sourceKey: 'refund:scn-1', now: D('2026-12-31') }, prisma)
    const two = await issueCreditNote({ invoiceId: inv.id, amountCents: 900, reason: 'Refund of a settled payment.', byPersonId: staffId, sourceKey: 'refund:scn-1', now: D('2026-12-31') }, prisma)
    expect([one.ok && one.already, two.ok && two.already]).toEqual([false, true])
    expect(await prisma.etymeCreditNote.count({ where: { invoiceId: inv.id } })).toBe(1)
  })

  it('a firm goes read-only on day 61 unpaid, and an invoice paid with its reference brings it back', async () => {
    await prisma.company.update({ where: { id: firm }, data: { paidThrough: null } })
    expect(await tenantIsReadOnly(firm, D('2026-03-03'), {})).toBe(true)
    const inv = await invoiceFor('scn-lifecycle', D('2026-03-03'), D('2026-04-03'))
    expect(await markEtymeInvoicePaid({ invoiceId: inv.id, reference: '', byPersonId: staffId, now: D('2026-03-04') }, prisma)).toMatchObject({ ok: false })
    expect(await markEtymeInvoicePaid({ invoiceId: inv.id, reference: 'BANK-55120', byPersonId: staffId, now: D('2026-03-04') }, prisma)).toMatchObject({ ok: true })
    // Rule 6: the row names who confirmed it, when, and against which proof.
    expect(await prisma.etymeInvoice.findUniqueOrThrow({ where: { id: inv.id } })).toMatchObject({ status: 'PAID', confirmedByPersonId: staffId, proofReference: 'BANK-55120' })
    expect(await tenantIsReadOnly(firm, D('2026-03-05'), {})).toBe(false)
  })

  it('the month close locks the month and refuses a late entry in a sentence', async () => {
    expect(await closeMonth({ month: '2026-12', byPersonId: staffId, now: D('2027-01-02') }, prisma)).toMatchObject({ ok: true })
    expect(await postLedger({ month: '2026-12', kind: 'REVENUE', line: 'Seats', amountCents: 100, sourceKey: 'scn-late' }, prisma)).toEqual({ ok: false, says: '2026-12 is closed. Post it to the current month with a note.' })
    expect(await closeMonth({ month: '2026-12', byPersonId: staffId }, prisma)).toMatchObject({ ok: false })
  })

  it('a partner payout is approved once, leaves as a file, and is paid only with the bank’s reference', async () => {
    const staff = { personId: staffId, staff: true as const }
    const owner = { personId: ownerId, staff: false as const }
    const a = await createAffiliate({ kind: 'PERSON', name: 'Ravi Ostrander', contactEmail: 'ravi@referrer.example' }, staff)
    if (!a.ok) throw new Error(a.says)
    await setPayoutDetails(a.affiliateId, { bankName: 'Example Bank', accountName: 'Ravi Ostrander', accountNumber: '000123456789' }, staff, ENV)
    const tenant = (await prisma.company.create({ data: { name: 'Corlett Logistics', slug: 'corlett-logistics', kind: 'CLIENT' } })).id
    await activateTenant({ tenantCompanyId: tenant, code: a.code, activatedAt: D('2026-12-15') }, staff)
    await markSubscriptionPaid({ tenantCompanyId: tenant, periodStart: D('2027-02-14'), periodEnd: D('2027-03-14'), contractorCents: 20000, platformFeeCents: 0, paidAt: D('2027-03-01'), reason: 'Bank file matched' }, staff, D('2027-03-10'))
    await closeStatement({ affiliateId: a.affiliateId, month: '2027-03' }, staff, D('2027-04-02'))
    const d = await draftPayout({ month: '2027-03' }, staff)
    if (!d.ok) throw new Error(d.says)
    const now = D('2027-04-03')
    const id = `chk_${Math.random().toString(36).slice(2)}`
    await prisma.securityEvent.create({ data: { id, at: now, event: 'SECOND_CHECK_PASSED', surface: 'WEB', actorPersonId: ownerId, targetKind: AFFILIATE_PAYOUT_ACT, targetId: d.batchId, says: 'passed' } })
    await prisma.securityEvent.create({ data: { id: `used_${id}`, at: now, event: 'SECOND_CHECK_USED', surface: 'WEB', actorPersonId: ownerId, targetKind: AFFILIATE_PAYOUT_ACT, targetId: d.batchId, says: 'used' } })
    const check = { passedId: id, act: AFFILIATE_PAYOUT_ACT, subjectId: d.batchId, method: 'AUTHENTICATOR_APP' } as unknown as SpentCheck
    expect((await approvePayout({ batchId: d.batchId, gate: { ok: true }, check }, owner, now)).ok).toBe(true)
    expect((await approvePayout({ batchId: d.batchId, gate: { ok: true }, check }, owner, now)).ok).toBe(false)
    expect((await issuePayoutFile(d.batchId, staff, now)).ok).toBe(true)
    expect(await confirmPayout({ batchId: d.batchId, paidOn: now, payerReference: ' ' }, staff, now)).toMatchObject({ ok: false })
    expect((await confirmPayout({ batchId: d.batchId, paidOn: now, payerReference: 'WIRE-88231' }, staff, now)).ok).toBe(true)
  })
})
