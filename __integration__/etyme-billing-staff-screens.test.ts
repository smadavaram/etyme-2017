import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { as, req, json, prisma, freshWorld } from './harness'
import { GET as absorbGet, POST as absorbPost } from '@/app/api/settings/billing/absorb/route'
import { GET as staffGet, POST as staffPost } from '@/app/api/billing/staff-payments/route'

/**
 * Duet package 3 (docs/plans/duet-brief-2026-12-12.md): the three
 * Etyme-billing screens' saves, in the order their walks press them, through
 * the real routes on the seeded world. The Owner changes who pays one client's
 * fee and changes it back; staff confirm a payment the Owner reported; staff
 * ask for a refund, the one who asked cannot decide it, and another person's
 * approval issues a credit note against the original invoice.
 */

type Seat = { id: string; companyId: string; personId: string; person: { primaryEmail: string } }
const seatSelect = { id: true, companyId: true, personId: true, person: { select: { primaryEmail: true } } } as const
const STAFF = 'walk.staff@etyme.localhost'
const SECOND = 'second.staff@etyme.localhost'
const EARLIER = 'earlier.staff@etyme.localhost'
const staffBefore = process.env.ETYME_STAFF_EMAILS
const s: { owner?: Seat; clerk?: Seat; client?: { id: string; name: string }; reported?: { id: string; number: string }; paid?: { id: string; number: string } } = {}

const ownerCall = (seat: Seat, method: 'GET' | 'POST', body?: unknown) => { as(seat.person.primaryEmail); return req(method, '/api/settings/billing/absorb', body, { 'x-context-id': seat.id }) }
/** The absorb route's types allow no response; the route always answers, so a missing one fails the test plainly. */
const answered = async (r: Promise<Response | undefined>) => { const res = await r; if (!res) throw new Error('The route gave no answer.'); return json(res) }
const staffCall = (email: string, method: 'GET' | 'POST', body?: unknown) => { as(email); return req(method, '/api/billing/staff-payments', body) }

beforeAll(async () => {
  await freshWorld()
  // A supplier and a client it bills on a sell contract, picked from the seeded world in id order.
  const sell = await prisma.sellContract.findFirstOrThrow({ where: { company: { contexts: { some: { revokedAt: null, role: { name: 'Owner' } } } }, NOT: { clientCompanyId: { equals: prisma.sellContract.fields.companyId } } }, orderBy: { id: 'asc' }, select: { companyId: true, clientCompanyId: true } })
  const tecwyn = { id: sell.companyId }
  const talvern = await prisma.company.findUniqueOrThrow({ where: { id: sell.clientCompanyId }, select: { id: true, name: true } })
  // The walk world's SETUP: both firms are on Etyme, so a client fee applies.
  await prisma.company.updateMany({ where: { id: { in: [tecwyn.id, talvern.id] }, claimedAt: null }, data: { claimedAt: new Date(Date.now() - 90 * 86400000) } })
  s.client = talvern
  s.owner = (await prisma.context.findFirstOrThrow({ where: { companyId: tecwyn.id, revokedAt: null, role: { name: 'Owner' } }, orderBy: { id: 'asc' }, select: seatSelect })) as Seat
  s.clerk = (await prisma.context.findFirstOrThrow({ where: { companyId: tecwyn.id, revokedAt: null, role: { name: { not: 'Owner' } } }, orderBy: { id: 'asc' }, select: seatSelect })) as Seat
  for (const email of [STAFF, SECOND, EARLIER]) await prisma.person.upsert({ where: { primaryEmail: email }, update: {}, create: { name: email.split('@')[0], primaryEmail: email, emailVerifiedAt: new Date() } })
  process.env.ETYME_STAFF_EMAILS = `${STAFF},${SECOND},${EARLIER}`
  const earlier = await prisma.person.findUniqueOrThrow({ where: { primaryEmail: EARLIER }, select: { id: true } })
  const inv = (suffix: string, extra: Record<string, unknown>) => ({ number: `ETY-TEST-${suffix}`, tenantCompanyId: tecwyn.id, kind: 'SERVICE', subtotalCents: 50000, totalCents: 50000, dueAt: new Date(Date.now() + 15 * 86400000), sourceKey: `test:${suffix}`, ...extra })
  s.reported = await prisma.etymeInvoice.create({ data: inv('R', { status: 'REPORTED', reportedByPersonId: s.owner.personId, reportedAt: new Date(), reportReference: 'WIRE-1' }), select: { id: true, number: true } })
  await prisma.etymeInvoicePaymentReport.create({ data: { invoiceId: s.reported.id, reportedByPersonId: s.owner.personId, reference: 'WIRE-1' } })
  s.paid = await prisma.etymeInvoice.create({ data: inv('P', { status: 'PAID', paidAt: new Date(Date.now() - 5 * 86400000), payReference: 'BANK-1', proofReference: 'BANK-1', confirmedByPersonId: earlier.id, confirmedAt: new Date(Date.now() - 5 * 86400000) }), select: { id: true, number: true } })
})

afterAll(() => {
  if (staffBefore === undefined) delete process.env.ETYME_STAFF_EMAILS
  else process.env.ETYME_STAFF_EMAILS = staffBefore
})

describe('walk-absorb: the Owner chooses who pays one client’s fee, with a reason kept', () => {
  it('the Owner reads the client, saves “we pay it”, and the record reads it with the reason', async () => {
    const before = await answered(absorbGet(ownerCall(s.owner!, 'GET')))
    expect(before.status).toBe(200)
    const row = (before.body as { data: { clients: { name: string; absorb: boolean }[] } }).data.clients.find((c) => c.name === s.client!.name)
    expect(row?.absorb).toBe(false)
    const saved = await answered(absorbPost(ownerCall(s.owner!, 'POST', { clientCompanyId: s.client!.id, absorb: true, reason: 'Agreed in the contract.' })))
    expect(saved.status).toBe(201)
    expect((saved.body as { data: { says: string } }).data.says).toContain('You pay this client’s fee')
    const after = await answered(absorbGet(ownerCall(s.owner!, 'GET')))
    const now = (after.body as { data: { clients: { name: string; absorb: boolean; reason: string | null }[] } }).data.clients.find((c) => c.name === s.client!.name)
    expect(now).toMatchObject({ absorb: true, reason: 'Agreed in the contract.' })
  })

  it('a second run changes it back the other way, so the walk passes twice', async () => {
    const saved = await answered(absorbPost(ownerCall(s.owner!, 'POST', { clientCompanyId: s.client!.id, absorb: false, reason: 'The year is over.' })))
    expect(saved.status).toBe(201)
    expect((saved.body as { data: { says: string } }).data.says).toContain('The client pays its own fee')
    expect(await prisma.clientFeeAbsorbChange.count({ where: { clientCompanyId: s.client!.id } })).toBe(2)
  })

  it('any other seat is refused, so the panel draws nothing for it', async () => {
    const got = await answered(absorbGet(ownerCall(s.clerk!, 'GET')))
    expect(got.status).toBe(403)
  })
})

describe('walk-confirm-payment: staff confirm the Owner’s report against the bank’s proof', () => {
  it('staff confirm it, and the queue reads it paid and no longer waiting', async () => {
    const r = await json(await staffPost(staffCall(STAFF, 'POST', { act: 'CONFIRM', invoiceId: s.reported!.id, bankProof: 'Bank statement line BANK-1-R', seen: 'REPORTED' })))
    expect(r.status).toBe(200)
    const q = (await json(await staffGet(staffCall(STAFF, 'GET')))).body as { data: { paid: { id: string }[]; reported: { id: string }[] } }
    expect(q.data.paid.some((x) => x.id === s.reported!.id)).toBe(true)
    expect(q.data.reported.some((x) => x.id === s.reported!.id)).toBe(false)
  })

  it('confirming it again is refused in a sentence, never answered as a success', async () => {
    const r = await json(await staffPost(staffCall(SECOND, 'POST', { act: 'CONFIRM', invoiceId: s.reported!.id, bankProof: 'Again', seen: 'REPORTED' })))
    expect(r.status).toBe(409)
    expect(JSON.stringify(r.body)).toContain('already recorded as paid')
  })
})

describe('walk-refund: staff ask for a refund, and another person decides it', () => {
  it('staff ask for $25.00 of a paid invoice, and it waits', async () => {
    const r = await json(await staffPost(staffCall(STAFF, 'POST', { act: 'REQUEST_REFUND', invoiceId: s.paid!.id, amountCents: 2500, reason: 'A seat removed before the month.' })))
    expect(r.status).toBe(200)
    const q = (await json(await staffGet(staffCall(STAFF, 'GET')))).body as { data: { refunds: { status: string; amountCents: number; requestedByPersonId: string; invoice: { id: string } | null }[]; me: string } }
    const mine = q.data.refunds.find((x) => x.invoice?.id === s.paid!.id)
    expect(mine).toMatchObject({ status: 'REQUESTED', amountCents: 2500, requestedByPersonId: q.data.me })
  })

  it('the one who asked cannot refuse or approve it; another person’s approval issues a credit note against the original invoice (Pax, Dec 12)', async () => {
    const refund = await prisma.paymentRefund.findFirstOrThrow({ where: { etymeInvoiceId: s.paid!.id } })
    const self = await json(await staffPost(staffCall(STAFF, 'POST', { act: 'REFUSE_REFUND', refundId: refund.id })))
    expect(self.status).toBe(409)
    const selfApprove = await json(await staffPost(staffCall(STAFF, 'POST', { act: 'APPROVE_REFUND', refundId: refund.id })))
    expect(selfApprove.status).toBe(409)
    const other = await json(await staffPost(staffCall(SECOND, 'POST', { act: 'APPROVE_REFUND', refundId: refund.id })))
    expect(other.status).toBe(200)
    expect((await prisma.paymentRefund.findUniqueOrThrow({ where: { id: refund.id } })).status).toBe('APPROVED')
    expect(await prisma.etymeCreditNote.findFirst({ where: { invoiceId: s.paid!.id, sourceKey: `refund:${refund.id}` } })).toMatchObject({ amountCents: 2500 })
    expect((await prisma.etymeInvoice.findUniqueOrThrow({ where: { id: s.paid!.id } })).totalCents).toBe(50000)
  })
})
