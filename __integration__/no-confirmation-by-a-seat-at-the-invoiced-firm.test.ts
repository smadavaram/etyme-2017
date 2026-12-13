import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { as, req, json, prisma, freshWorld } from './harness'
import { confirmReportedPayment } from '@/lib/money/staff-payments-db'
import { markEtymeInvoicePaid } from '@/lib/money/etyme-books-db'
import { POST as staffPost } from '@/app/api/billing/staff-payments/route'
import { POST as booksPost } from '@/app/api/superadmin/platform-books/route'

/**
 * Decision 218 on a real Postgres: an Etyme invoice is never confirmed paid
 * by anyone holding a live seat at the invoiced firm, on every path that
 * marks one paid. The invoice stays unpaid and the refusal row is written.
 * A confirmer with no seat there still succeeds. Every name is made up.
 */

const SEATED = 'seated.staff@etyme.localhost'
const ENDED = 'ended.staff@etyme.localhost'
const OUTSIDE = 'outside.staff@etyme.localhost'
const staffBefore = process.env.ETYME_STAFF_EMAILS
const w: { firm?: { id: string; name: string }; seated?: string; ended?: string; outside?: string; seat?: string } = {}
let n = 0

async function invoice(status: 'ISSUED' | 'REPORTED' = 'ISSUED') {
  n += 1
  const reporter = (await prisma.context.findFirstOrThrow({ where: { companyId: w.firm!.id, revokedAt: null, personId: { not: w.seated } }, orderBy: { id: 'asc' }, select: { personId: true } })).personId
  const inv = await prisma.etymeInvoice.create({ data: { number: `ETY-218-${n}`, tenantCompanyId: w.firm!.id, kind: 'SERVICE', subtotalCents: 40000, totalCents: 40000, dueAt: new Date(Date.now() + 15 * 86400000), sourceKey: `test:218:${n}`, ...(status === 'REPORTED' ? { status, reportedByPersonId: reporter, reportedAt: new Date(), reportReference: 'WIRE-218' } : {}) }, select: { id: true, number: true } })
  if (status === 'REPORTED') await prisma.etymeInvoicePaymentReport.create({ data: { invoiceId: inv.id, reportedByPersonId: reporter, reference: 'WIRE-218' } })
  return inv
}
const unpaid = async (id: string) => expect((await prisma.etymeInvoice.findUniqueOrThrow({ where: { id } })).status).not.toBe('PAID')
const refusalRows = (personId: string, action: string) => prisma.accessLog.count({ where: { actorPersonId: personId, action: action as never, allowed: false, reason: { contains: `You hold a seat at ${w.firm!.name}` } } })

beforeAll(async () => {
  await freshWorld()
  const owner = await prisma.context.findFirstOrThrow({ where: { revokedAt: null, role: { name: 'Owner' }, companyId: { not: null } }, orderBy: { id: 'asc' }, select: { companyId: true, roleId: true } })
  w.firm = await prisma.company.findUniqueOrThrow({ where: { id: owner.companyId! }, select: { id: true, name: true } })
  const role = (await prisma.context.findFirstOrThrow({ where: { companyId: w.firm.id, revokedAt: null, role: { name: { not: 'Owner' } } }, orderBy: { id: 'asc' }, select: { roleId: true } })).roleId
  const person = (email: string) => prisma.person.upsert({ where: { primaryEmail: email }, update: {}, create: { name: email.split('@')[0], primaryEmail: email, emailVerifiedAt: new Date() } }).then((p) => p.id)
  w.seated = await person(SEATED); w.ended = await person(ENDED); w.outside = await person(OUTSIDE)
  // SETUP: one staff member holds a live seat at the firm; another held one that was ended.
  w.seat = (await prisma.context.create({ data: { personId: w.seated, companyId: w.firm.id, type: 'EMPLOYEE', roleId: role, lastUsedAt: new Date() } })).id
  await prisma.context.create({ data: { personId: w.ended, companyId: w.firm.id, type: 'EMPLOYEE', roleId: role, revokedAt: new Date(Date.now() - 86400000) } })
  process.env.ETYME_STAFF_EMAILS = `${SEATED},${ENDED},${OUTSIDE}`
}, 300_000)

afterAll(() => {
  if (staffBefore === undefined) delete process.env.ETYME_STAFF_EMAILS
  else process.env.ETYME_STAFF_EMAILS = staffBefore
})

describe('decision 218: nobody seated at the invoiced firm confirms its payment', () => {
  it('confirming a reported payment refuses a confirmer seated at the invoiced firm, and the invoice stays unpaid', async () => {
    const inv = await invoice('REPORTED')
    expect(await confirmReportedPayment({ invoiceId: inv.id, bankProof: 'BANK-218', byPersonId: w.seated! }, prisma)).toEqual({ ok: false, says: `You hold a seat at ${w.firm!.name}, so someone outside it confirms its payment.` })
    await unpaid(inv.id)
    expect((await prisma.etymeInvoicePaymentReport.findFirstOrThrow({ where: { invoiceId: inv.id } })).outcome).toBeNull()
  })

  it('marking an invoice paid directly refuses a confirmer seated at the invoiced firm', async () => {
    const inv = await invoice()
    expect(await markEtymeInvoicePaid({ invoiceId: inv.id, reference: 'BANK-218', byPersonId: w.seated! }, prisma)).toMatchObject({ ok: false, says: expect.stringMatching(/You hold a seat at/) })
    await unpaid(inv.id)
  })

  it('the staff payment queue refuses a seated confirmer, the invoice stays unpaid, and the refusal row is written', async () => {
    const inv = await invoice('REPORTED')
    as(SEATED)
    const r = await json(await staffPost(req('POST', '/api/billing/staff-payments', { act: 'CONFIRM', invoiceId: inv.id, bankProof: 'BANK-218' }, { 'x-context-id': w.seat! })))
    expect(r.status).toBe(409)
    expect(JSON.stringify(r.body)).toContain(`You hold a seat at ${w.firm!.name}, so someone outside it confirms its payment.`)
    await unpaid(inv.id)
    expect(await refusalRows(w.seated!, 'SUPERADMIN_BOOKS_WRITE')).toBeGreaterThanOrEqual(1)
  })

  it('the books’ Mark paid refuses a seated confirmer, the invoice stays unpaid, and the refusal row is written', async () => {
    const inv = await invoice()
    const before = await refusalRows(w.seated!, 'SUPERADMIN_BOOKS_WRITE')
    as(SEATED)
    const r = await json(await booksPost(req('POST', '/api/superadmin/platform-books', { act: 'MARK_PAID', invoiceId: inv.id, reference: 'BANK-218' }, { 'x-context-id': w.seat! })))
    expect(r.status).toBe(409)
    await unpaid(inv.id)
    expect(await refusalRows(w.seated!, 'SUPERADMIN_BOOKS_WRITE')).toBe(before + 1)
  })

  it('the books’ Match wire refuses a seated confirmer, the invoice stays unpaid, and the refusal row is written', async () => {
    const inv = await invoice()
    const before = await refusalRows(w.seated!, 'SUPERADMIN_BOOKS_WRITE')
    as(SEATED)
    const r = await json(await booksPost(req('POST', '/api/superadmin/platform-books', { act: 'MATCH_WIRE', number: inv.number, reference: 'BANK-218' }, { 'x-context-id': w.seat! })))
    expect(r.status).toBe(409)
    await unpaid(inv.id)
    expect(await refusalRows(w.seated!, 'SUPERADMIN_BOOKS_WRITE')).toBe(before + 1)
  })

  it('a confirmer whose seat at the firm was ended may confirm', async () => {
    const inv = await invoice('REPORTED')
    expect(await confirmReportedPayment({ invoiceId: inv.id, bankProof: 'BANK-218', byPersonId: w.ended! }, prisma)).toEqual({ ok: true, already: false })
  })

  it('a confirmer with no seat at the invoiced firm still confirms on every path', async () => {
    const a = await invoice('REPORTED'), b = await invoice(), c = await invoice()
    as(OUTSIDE)
    expect((await json(await staffPost(req('POST', '/api/billing/staff-payments', { act: 'CONFIRM', invoiceId: a.id, bankProof: 'BANK-218' })))).status).toBe(200)
    expect((await json(await booksPost(req('POST', '/api/superadmin/platform-books', { act: 'MARK_PAID', invoiceId: b.id, reference: 'BANK-218' })))).status).toBe(200)
    expect((await json(await booksPost(req('POST', '/api/superadmin/platform-books', { act: 'MATCH_WIRE', number: c.number, reference: 'BANK-218' })))).status).toBe(200)
    for (const id of [a.id, b.id, c.id]) expect((await prisma.etymeInvoice.findUniqueOrThrow({ where: { id } })).status).toBe('PAID')
  })

  // The kinds of seat (review, 2026-12-13): paused and invited seats are held; a seat past its end date is not, except an Owner's.
  const staffWith = async (email: string, seat: Record<string, unknown>) => {
    const id = (await prisma.person.upsert({ where: { primaryEmail: email }, update: {}, create: { name: email.split('@')[0], primaryEmail: email, emailVerifiedAt: new Date() } })).id
    const role = (await prisma.context.findFirstOrThrow({ where: { companyId: w.firm!.id, revokedAt: null, role: { name: { not: 'Owner' } } }, orderBy: { id: 'asc' }, select: { roleId: true } })).roleId
    await prisma.context.create({ data: { personId: id, companyId: w.firm!.id, type: 'EMPLOYEE', roleId: role, ...seat } })
    return id
  }
  const refusedSentence = () => ({ ok: false, says: `You hold a seat at ${w.firm!.name}, so someone outside it confirms its payment.` })

  it('a confirmer whose seat at the invoiced firm is paused is refused', async () => {
    const who = await staffWith('paused.staff@etyme.localhost', { lastUsedAt: new Date(), suspendedAt: new Date() })
    const inv = await invoice('REPORTED')
    expect(await confirmReportedPayment({ invoiceId: inv.id, bankProof: 'BANK-218', byPersonId: who }, prisma)).toEqual(refusedSentence())
    await unpaid(inv.id)
  })

  it('a confirmer invited to a seat at the invoiced firm, who never signed in there, is refused', async () => {
    const who = await staffWith('invited.staff@etyme.localhost', { invitedAt: new Date() })
    const inv = await invoice('REPORTED')
    expect(await confirmReportedPayment({ invoiceId: inv.id, bankProof: 'BANK-218', byPersonId: who }, prisma)).toEqual(refusedSentence())
    await unpaid(inv.id)
  })

  it('a confirmer whose seat there passed its end date holds no seat and may confirm', async () => {
    const who = await staffWith('dated.staff@etyme.localhost', { lastUsedAt: new Date(), expiresAt: new Date(Date.now() - 86400000) })
    const inv = await invoice('REPORTED')
    expect(await confirmReportedPayment({ invoiceId: inv.id, bankProof: 'BANK-218', byPersonId: who }, prisma)).toEqual({ ok: true, already: false })
  })

  it('an Owner’s seat past its end date stays open, so that Owner is refused', async () => {
    const ownerRole = (await prisma.context.findFirstOrThrow({ where: { companyId: w.firm!.id, revokedAt: null, role: { name: 'Owner' } }, select: { roleId: true } })).roleId
    const who = await staffWith('owner.staff@etyme.localhost', { lastUsedAt: new Date(), expiresAt: new Date(Date.now() - 86400000) })
    await prisma.context.updateMany({ where: { personId: who, companyId: w.firm!.id }, data: { roleId: ownerRole } })
    const inv = await invoice('REPORTED')
    expect(await confirmReportedPayment({ invoiceId: inv.id, bankProof: 'BANK-218', byPersonId: who }, prisma)).toEqual(refusedSentence())
    await unpaid(inv.id)
  })

  it('a seat at another firm never refuses the confirmer', async () => {
    const other = await prisma.company.findFirstOrThrow({ where: { id: { not: w.firm!.id }, contexts: { some: { revokedAt: null } } }, orderBy: { id: 'asc' }, select: { id: true } })
    const role = (await prisma.context.findFirstOrThrow({ where: { companyId: other.id, revokedAt: null }, orderBy: { id: 'asc' }, select: { roleId: true } })).roleId
    await prisma.context.create({ data: { personId: w.outside!, companyId: other.id, type: 'EMPLOYEE', roleId: role, lastUsedAt: new Date() } })
    const inv = await invoice('REPORTED')
    expect(await confirmReportedPayment({ invoiceId: inv.id, bankProof: 'BANK-218', byPersonId: w.outside! }, prisma)).toEqual({ ok: true, already: false })
  })
})

describe('decision 219 item 7: the books’ Mark paid and Match wire go through the one locked confirmation', () => {
  it('the books’ Mark paid on an invoice already paid is refused, naming that it was recorded already, never answered as a success', async () => {
    const inv = await invoice()
    as(OUTSIDE)
    expect((await json(await booksPost(req('POST', '/api/superadmin/platform-books', { act: 'MARK_PAID', invoiceId: inv.id, reference: 'BANK-219' })))).status).toBe(200)
    const again = await json(await booksPost(req('POST', '/api/superadmin/platform-books', { act: 'MARK_PAID', invoiceId: inv.id, reference: 'BANK-219-B' })))
    expect(again.status).toBe(409)
    expect(JSON.stringify(again.body)).toContain(`${inv.number} was already recorded as paid. Nothing was changed.`)
    expect((await prisma.etymeInvoice.findUniqueOrThrow({ where: { id: inv.id } })).payReference).toBe('BANK-219')
  })

  it('the books’ Match wire on an invoice already paid is refused the same way, and the first reference stands', async () => {
    const inv = await invoice()
    as(OUTSIDE)
    expect((await json(await booksPost(req('POST', '/api/superadmin/platform-books', { act: 'MATCH_WIRE', number: inv.number, reference: 'WIRE-219' })))).status).toBe(200)
    const again = await json(await booksPost(req('POST', '/api/superadmin/platform-books', { act: 'MATCH_WIRE', number: inv.number, reference: 'WIRE-219-B' })))
    expect(again.status).toBe(409)
    expect((await prisma.etymeInvoice.findUniqueOrThrow({ where: { id: inv.id } })).payReference).toBe('WIRE-219')
  })

  it('two staff marking the same invoice paid at once are served one at a time: one is recorded, the other is told', async () => {
    const inv = await invoice('REPORTED')
    as(OUTSIDE)
    const [ra, rb] = await Promise.all([
      booksPost(req('POST', '/api/superadmin/platform-books', { act: 'MARK_PAID', invoiceId: inv.id, reference: 'BANK-219-X' })),
      booksPost(req('POST', '/api/superadmin/platform-books', { act: 'MATCH_WIRE', number: inv.number, reference: 'BANK-219-Y' })),
    ])
    const [a, b] = [await json(ra), await json(rb)]
    expect([a.status, b.status].sort()).toEqual([200, 409])
    expect(await prisma.etymeInvoicePaymentReport.count({ where: { invoiceId: inv.id, outcome: 'CONFIRMED' } })).toBe(1)
  })
})
