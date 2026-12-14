import { describe, it, expect, beforeAll } from 'vitest'
import { as, req, json, prisma, freshWorld } from './harness'
import { POST as generateInvoice } from '@/app/api/invoices/generate/route'
import { GET as billPdfGet } from '@/app/api/invoices/[id]/pdf/route'
import { confirmByPhoneSays } from '@/lib/notify/bill-pdf'
import { PAY_TO_BEING_CONFIRMED } from '@/lib/money/pay-to-words'

/**
 * Duet package 1 (docs/plans/duet-brief-2026-12-12.md): a bill as a PDF,
 * through the real route on the seeded world. Only the firm that issued it
 * and the firm that pays it may print it; the payer only once it was sent;
 * every print and every refusal is on the access log; the pay-to line is
 * the checked account by four digits, with the phone sentence for a payer
 * off Etyme.
 */

const D = '@demo.etyme.local'
const CSI = `world-computer-systems${D}`
const DAY = 86_400_000
const iso = (d: Date) => d.toISOString().slice(0, 10)
const LAST4 = '6608'
const OLD_LAST4 = '3317'

const s: Record<string, any> = {}

const ownerSeat = (companyId: string) => prisma.context.findFirst({
  where: { companyId, revokedAt: null, role: { name: 'Owner' } },
  orderBy: { id: 'asc' },
  select: { id: true, person: { select: { primaryEmail: true } } },
})

const params = (id: string) => ({ params: Promise.resolve({ id }) })
const text = async (res: Response) => Buffer.from(await res.arrayBuffer()).toString('latin1')
const pdfRows = (allowed: boolean) => prisma.accessLog.count({ where: { action: 'BILL_PDF_VIEW', allowed } })
const print = (seat: { id: string; person: { primaryEmail: string } }) => {
  as(seat.person.primaryEmail)
  return billPdfGet(req('GET', `/api/invoices/${s.bill}/pdf`, undefined, { 'x-context-id': seat.id }), params(s.bill))
}

beforeAll(async () => {
  await freshWorld()
  const lines = await prisma.sellContract.findMany({
    where: { person: { name: 'Helena Marsh' }, state: 'IN_PROGRESS' },
    select: { id: true, billRate: true, engagementId: true, personId: true, clientCompanyId: true, companyId: true, company: { select: { slug: true } } },
  })
  s.top = lines.find((l) => l.company.slug === 'world-computer-systems')
  s.bottom = lines.find((l) => l.company.slug === 'world-tecwyn')
  if (!s.top || !s.bottom) throw new Error('The seeded world holds no chain for Helena Marsh.')
  s.issuer = s.top.companyId
  s.payer = s.top.clientCompanyId

  // One signed week three months ahead, clear of every seeded week.
  const ahead = new Date(Date.now() + 90 * DAY)
  const first = new Date(Date.UTC(ahead.getUTCFullYear(), ahead.getUTCMonth(), 1))
  const monday = new Date(first.getTime() + (((8 - first.getUTCDay()) % 7) * DAY))
  const signer = await prisma.person.findFirstOrThrow({ where: { name: 'Marcus Oyelaran' }, select: { id: true } })
  const days: Record<string, number> = {}
  for (let d = 0; d < 5; d++) days[iso(new Date(monday.getTime() + d * DAY))] = 8
  const ts = await prisma.timesheet.create({
    data: {
      sellContractId: s.bottom.id, personId: s.bottom.personId,
      periodStart: monday, periodEnd: new Date(monday.getTime() + 6 * DAY),
      days, totalHours: 40, status: 'APPROVED', submittedAt: monday, approvedAt: monday,
    },
  })
  await prisma.workAssertion.create({
    data: { timesheetId: ts.id, companyId: s.payer, role: 'CLIENT_APPROVAL', hours: 40, rateCents: s.top.billRate, state: 'LIVE', byId: signer.id },
  })
  s.week = monday

  // Computer Systems' payment details: an older checked account, replaced
  // by a new default that the client has checked too.
  await prisma.remitTo.updateMany({ where: { companyId: s.issuer }, data: { isDefault: false } })
  await prisma.remitTo.create({
    data: { companyId: s.issuer, legalName: 'Computer Systems LLC', addressLines: [], country: 'US', bankName: 'Bellrock Bank', accountLast4: OLD_LAST4, isDefault: false, verifiedAt: new Date(Date.now() - 30 * DAY), verifiedByCompanyId: s.payer },
  })
  s.remit = (await prisma.remitTo.create({
    data: { companyId: s.issuer, legalName: 'Computer Systems LLC', addressLines: [], country: 'US', bankName: 'Harborline Savings', accountLast4: LAST4, isDefault: true, verifiedAt: new Date(), verifiedByCompanyId: s.payer },
    select: { id: true },
  })).id

  const [issuerOwner, payerOwner, strangerOwner] = await Promise.all([ownerSeat(s.issuer), ownerSeat(s.payer), ownerSeat(s.bottom.companyId)])
  if (!issuerOwner || !payerOwner || !strangerOwner) throw new Error('The seeded world holds no Owner seat at the issuer, the payer and the firm below.')
  Object.assign(s, { issuerOwner, payerOwner, strangerOwner })

  as(CSI)
  const r = await json(await generateInvoice(req('POST', '/api/invoices/generate', {
    engagementId: s.top.engagementId, periodStart: iso(s.week), periodEnd: iso(new Date(s.week.getTime() + 6 * DAY)),
  })))
  if (r.body?.error) throw new Error(JSON.stringify(r.body))
  s.bill = r.body.data.invoice.id as string
  const bill = await prisma.invoice.findUniqueOrThrow({ where: { id: s.bill }, select: { number: true, status: true } })
  s.number = bill.number
  s.unsentStatus = bill.status
}, 600_000)

describe('a bill prints as a PDF for the two firms on it, and nobody else', () => {
  it('the firm that issued the bill gets a PDF of it, named for the bill, and the print is on the access log first', async () => {
    const before = await pdfRows(true)
    const res = await print(s.issuerOwner)
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toBe('application/pdf')
    expect(res.headers.get('content-disposition')).toContain(`Invoice-${s.number.replace(/[^A-Za-z0-9._-]+/g, '-')}.pdf`)
    const t = await text(res)
    expect(t.startsWith('%PDF-1.4')).toBe(true)
    expect(t).toContain(`Invoice ${s.number}`)
    expect(t).toContain('Helena Marsh')
    expect(await pdfRows(true)).toBeGreaterThan(before)
  })

  it('the PDF prints the checked default account by its last four digits, never the older account', async () => {
    const t = await text(await print(s.issuerOwner))
    expect(t).toContain('Pay to: Computer Systems LLC')
    expect(t).toContain(`ending ${LAST4}`)
    expect(t).not.toContain(OLD_LAST4)
  })

  it('the firm that pays it cannot print it before it is sent, and the refusal is logged before it is sent', async () => {
    const before = await pdfRows(false)
    const res = await print(s.payerOwner)
    expect(res.status).toBe(404)
    expect(await pdfRows(false)).toBe(before + 1)
  })

  it('once the bill is sent, the firm that pays it gets the same PDF, and that print is logged', async () => {
    await prisma.invoice.update({ where: { id: s.bill }, data: { status: 'SENT' } })
    const before = await pdfRows(true)
    const res = await print(s.payerOwner)
    expect(res.status).toBe(200)
    const t = await text(res)
    expect(t).toContain(`Invoice ${s.number}`)
    expect(t).toContain(`ending ${LAST4}`)
    expect(await pdfRows(true)).toBeGreaterThan(before)
  })

  it('a payer not on Etyme is told to confirm the account with the supplier by phone; a payer on Etyme is not', async () => {
    const payer = await prisma.company.findUniqueOrThrow({ where: { id: s.payer }, select: { claimedAt: true } })
    const supplier = await prisma.company.findUniqueOrThrow({ where: { id: s.issuer }, select: { name: true } })
    const phone = confirmByPhoneSays(supplier.name).replace(/[()\\]/g, (c) => `\\${c}`)

    await prisma.company.update({ where: { id: s.payer }, data: { claimedAt: null } })
    const off = await text(await print(s.issuerOwner))
    await prisma.company.update({ where: { id: s.payer }, data: { claimedAt: payer.claimedAt ?? new Date() } })
    const on = await text(await print(s.issuerOwner))
    await prisma.company.update({ where: { id: s.payer }, data: { claimedAt: payer.claimedAt } })

    expect(off).toContain(phone)
    expect(on).not.toContain(phone)
  })

  it('while the default account is unchecked, the PDF prints no account and says the details are being confirmed', async () => {
    await prisma.remitTo.update({ where: { id: s.remit }, data: { verifiedAt: null, verifiedByCompanyId: null } })
    const t = await text(await print(s.issuerOwner))
    await prisma.remitTo.update({ where: { id: s.remit }, data: { verifiedAt: new Date(), verifiedByCompanyId: s.payer } })
    expect(t).toContain(PAY_TO_BEING_CONFIRMED)
    expect(t).not.toContain(LAST4)
    expect(t).not.toContain(OLD_LAST4)
  })

  it('a firm that is neither the issuer nor the payer gets what a bill that does not exist gets, and the refusal is logged', async () => {
    const before = await pdfRows(false)
    const res = await print(s.strangerOwner)
    expect(res.status).toBe(404)
    expect(JSON.stringify(await res.json())).not.toContain(s.number)
    expect(await pdfRows(false)).toBe(before + 1)
  })

  it('a bill that does not exist is a plain not found', async () => {
    as(s.issuerOwner.person.primaryEmail)
    const res = await billPdfGet(req('GET', '/api/invoices/no-such-bill/pdf', undefined, { 'x-context-id': s.issuerOwner.id }), params('no-such-bill'))
    expect(res.status).toBe(404)
  })
})
