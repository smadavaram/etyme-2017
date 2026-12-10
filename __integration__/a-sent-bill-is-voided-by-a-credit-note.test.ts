import { describe, it, expect, beforeAll } from 'vitest'
import { weekStart } from '@/lib/overtime'
import { as, req, json, prisma, freshWorld } from './harness'
import { generateBill } from '@/lib/money/bill-generate'
import { POST as sendBill } from '@/app/api/invoices/[id]/submit/route'
import { POST as voidRoute } from '@/app/api/invoices/[id]/void/route'
import { POST as recordPayment } from '@/app/api/invoices/[id]/payments/route'
import { POST as creditNote } from '@/app/api/ar/credit-notes/route'
import { POST as arPayment } from '@/app/api/ar/payments/route'

/**
 * A sent bill is voided, never deleted: one credit note for its whole
 * total, its lines released on CreditNoteLine, and the week on it can be
 * billed again on the same contract.
 */

const D = '@demo.etyme.local'
const BRIGHTMOOR = `world-brightmoor${D}`
const NORTHBEND = `world-northbend${D}`

const params = (id: string) => ({ params: Promise.resolve({ id }) })
const it_: Record<string, any> = {}

describe('voiding a sent bill', () => {
  beforeAll(async () => {
    await freshWorld()
    const contract = await prisma.sellContract.findFirstOrThrow({
      where: { person: { name: 'Omar Haddad' }, overtimeAfterHours: { not: null }, state: 'IN_PROGRESS' },
      select: { id: true, billRate: true, companyId: true, clientCompanyId: true, engagementId: true, overtimeAfterHours: true, overtimeMultiplierBps: true },
    })
    const sheet = await prisma.timesheet.findFirstOrThrow({
      where: { sellContractId: contract.id, totalHours: 45 },
      select: { id: true, days: true },
    })
    const signer = await prisma.person.findFirstOrThrow({ where: { name: 'Marcus Oyelaran' }, select: { id: true } })
    // The client's answer on the five hours over the line, so the bill matches the signed week.
    const weekOf = weekStart(Object.keys(sheet.days as Record<string, number>).sort()[0])
    await prisma.overtimeDecision.create({
      data: {
        timesheetId: sheet.id, sellContractId: contract.id, weekOf: new Date(`${weekOf}T00:00:00.000Z`),
        treatment: 'PREMIUM', overtimeHours: 5, afterHours: contract.overtimeAfterHours!,
        multiplierBps: contract.overtimeMultiplierBps, appliedBps: contract.overtimeMultiplierBps,
        decidedById: signer.id, decidedByCompanyId: contract.clientCompanyId, reason: 'Release weekend.',
      },
    })
    await prisma.timesheet.update({ where: { id: sheet.id }, data: { status: 'APPROVED', clientApprovedById: signer.id, clientApprovedAt: new Date() } })
    await prisma.workAssertion.create({
      data: { timesheetId: sheet.id, companyId: contract.clientCompanyId, role: 'CLIENT_APPROVAL', hours: 45, rateCents: contract.billRate, state: 'LIVE', byId: signer.id },
    })
    it_.contract = contract
    it_.sheet = sheet
  }, 240_000)

  const draft = async () => {
    const company = await prisma.company.findUniqueOrThrow({ where: { id: it_.contract.companyId }, select: { id: true, name: true, kind: true } })
    const made = await generateBill({ company, person: { id: null, name: 'Ask Etyme' } }, { engagementId: it_.contract.engagementId }, { status: 'DRAFT' })
    expect(made.ok && made.status === 201, JSON.stringify((made as any).body)).toBe(true)
    return (made as { invoiceId: string }).invoiceId
  }
  const voidIt = async (id: string, body: unknown) => json(await voidRoute(req('POST', `/api/invoices/${id}/void`, body), params(id)))

  it('a draft bill is refused and pointed to Withdraw', async () => {
    it_.bill = await draft()
    as(BRIGHTMOOR)
    const out = await voidIt(it_.bill, { reasonCode: 'RATE_WRONG' })
    expect(out.status).toBe(409)
    expect(out.body.error.message).toContain('Withdraw it instead')
  })

  it('a seat at the paying firm cannot void the supplier’s bill', async () => {
    as(BRIGHTMOOR)
    const sent = await json(await sendBill(req('POST', `/api/invoices/${it_.bill}/submit`, {}), params(it_.bill)))
    expect(sent.status, JSON.stringify(sent.body)).toBe(200)
    as(NORTHBEND)
    const out = await voidIt(it_.bill, { reasonCode: 'RATE_WRONG' })
    expect([403, 404]).toContain(out.status)
    expect((await prisma.invoice.findUniqueOrThrow({ where: { id: it_.bill } })).status).toBe('SUBMITTED')
  })

  it('a void with no reason is refused in a sentence and changes nothing', async () => {
    as(BRIGHTMOOR)
    const out = await voidIt(it_.bill, {})
    expect(out.status).toBe(422)
    expect(out.body.error.field).toBe('reasonCode')
    expect(await prisma.creditNote.count({ where: { invoiceId: it_.bill } })).toBe(0)
  })

  it('voiding a sent bill writes one credit note for its whole total, marks it void, and keeps its number', async () => {
    const before = await prisma.invoice.findUniqueOrThrow({ where: { id: it_.bill }, select: { number: true, total: true } })
    const lines = await prisma.invoiceLine.findMany({ where: { invoiceId: it_.bill }, select: { amountCents: true, timesheetId: true } })
    as(BRIGHTMOOR)
    const out = await voidIt(it_.bill, { reasonCode: 'RATE_WRONG', note: 'Priced at last year’s rate.' })
    expect(out.status, JSON.stringify(out.body)).toBe(200)
    const after = await prisma.invoice.findUniqueOrThrow({ where: { id: it_.bill }, select: { status: true, number: true, total: true } })
    expect(after.status).toBe('VOID')
    expect(after.number).toBe(before.number)
    expect(after.total.toString()).toBe(before.total.toString())
    const notes = await prisma.creditNote.findMany({ where: { invoiceId: it_.bill }, include: { lines: true } })
    expect(notes).toHaveLength(1)
    expect(notes[0].amount.toString()).toBe(before.total.toString())
    expect(notes[0].appliedAt).not.toBeNull()
    expect(notes[0].lines.reduce((n, l) => n + l.amountCents, 0)).toBe(lines.reduce((n, l) => n + l.amountCents, 0))
    expect(notes[0].lines.map((l) => l.timesheetId)).toContain(it_.sheet.id)
  })

  it('the voided bill’s lines are gone, and who voided it and why is on the trail', async () => {
    expect(await prisma.invoiceLine.count({ where: { invoiceId: it_.bill } })).toBe(0)
    const trail = await prisma.automationLog.findFirstOrThrow({ where: { action: 'INVOICE_VOIDED', payload: { path: ['invoiceId'], equals: it_.bill } } })
    expect(trail.reason).toContain('Priced at last year’s rate.')
  })

  it('the week on a voided bill can be billed again on the same contract', async () => {
    const again = await draft()
    expect(again).not.toBe(it_.bill)
    // Decision 198: the week's days of an earlier month, on nobody's bill, are their own line.
    const days = it_.sheet.days as Record<string, number>
    const last = Object.keys(days).sort().pop()!.slice(0, 7)
    const prior = Object.entries(days).some(([d, h]) => d.slice(0, 7) < last && Number(h) > 0)
    expect(await prisma.invoiceLine.count({ where: { invoiceId: again, timesheetId: it_.sheet.id } })).toBe(prior ? 2 : 1)
    it_.second = again
  })

  it('a void bill takes no payment, and stays void', async () => {
    as(BRIGHTMOOR)
    const pay = await json(await recordPayment(req('POST', `/api/invoices/${it_.bill}/payments`, { amount: 100, method: 'ACH', reference: 'PAY-ON-VOID' }), params(it_.bill)))
    expect(pay.status).toBeGreaterThanOrEqual(400)
    expect(JSON.stringify(pay.body)).toContain('voided')
    const after = await prisma.invoice.findUniqueOrThrow({ where: { id: it_.bill }, select: { status: true, paid: true } })
    expect(after.status).toBe('VOID')
    expect(after.paid.toString()).toBe('0')
  })

  it('voiding a bill books nothing to the journal, because the week stays earned and is billed again', async () => {
    const note = await prisma.creditNote.findFirstOrThrow({ where: { invoiceId: it_.bill }, select: { id: true } })
    expect(await prisma.journalEntry.count({ where: { sourceId: note.id } })).toBe(0)
  })

  it('a void bill takes no further credit note', async () => {
    as(BRIGHTMOOR)
    const out = await json(await creditNote(req('POST', '/api/ar/credit-notes', { invoiceId: it_.bill, amount: 50, reasonCode: 'RATE_WRONG' })))
    expect(out.status).toBeGreaterThanOrEqual(400)
    expect(await prisma.creditNote.count({ where: { invoiceId: it_.bill } })).toBe(1)
  })

  it('a receipt typed as hexadecimal or as true is refused, and no payment row is written', async () => {
    as(BRIGHTMOOR)
    const before = await prisma.payment.count()
    for (const amount of ['0x64', true, '0.004']) {
      const out = await json(await arPayment(req('POST', '/api/ar/payments', { amount, currency: 'USD' })))
      expect(out.status).toBe(422)
    }
    expect(await prisma.payment.count()).toBe(before)
  })

  it('a void bill cannot be voided twice', async () => {
    as(BRIGHTMOOR)
    const out = await voidIt(it_.bill, { reasonCode: 'RATE_WRONG' })
    expect(out.status).toBe(409)
    expect(out.body.error.message).toContain('already void')
  })

  it('a sent bill with a payment recorded against it cannot be voided', async () => {
    as(BRIGHTMOOR)
    const sent = await json(await sendBill(req('POST', `/api/invoices/${it_.second}/submit`, {}), params(it_.second)))
    expect(sent.status, JSON.stringify(sent.body)).toBe(200)
    const pay = await json(await recordPayment(req('POST', `/api/invoices/${it_.second}/payments`, { amount: 100, method: 'ACH', reference: 'PAY-VOID-1' }), params(it_.second)))
    expect(pay.status, JSON.stringify(pay.body)).toBeLessThan(300)
    const out = await voidIt(it_.second, { reasonCode: 'RATE_WRONG' })
    expect(out.status).toBe(409)
    expect(out.body.error.code).toBe('MONEY_RECEIVED')
    expect(await prisma.creditNote.count({ where: { invoiceId: it_.second } })).toBe(0)
  })

  it('a credit note with an empty amount is refused in the sentence, never a crash', async () => {
    as(BRIGHTMOOR)
    for (const amount of ['', ' ', null, false]) {
      const out = await json(await creditNote(req('POST', '/api/ar/credit-notes', { invoiceId: it_.second, amount, reasonCode: 'RATE_WRONG' })))
      expect(out.status).toBe(422)
      expect(out.body.error.message).toBe('A credit note is for a positive amount.')
    }
  })
})
