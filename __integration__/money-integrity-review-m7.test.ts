import { describe, it, expect, beforeAll } from 'vitest'
import { weekStart } from '@/lib/overtime'
import { as, req, json, prisma, freshWorld } from './harness'
import { generateBill } from '@/lib/money/bill-generate'
import { fromPrismaDecimal, wholeForColumn } from '@/lib/money'
import { POST as sendBill } from '@/app/api/invoices/[id]/submit/route'
import { POST as recordPayment } from '@/app/api/invoices/[id]/payments/route'
import { POST as creditNote } from '@/app/api/ar/credit-notes/route'
import { POST as arPayment } from '@/app/api/ar/payments/route'
import { POST as assembleRun } from '@/app/api/ap/payment-runs/route'
import { GET as payrollPage } from '@/app/api/payroll/route'
import { writePayPeriods, storedPeriods } from '@/lib/money/stored-pay-periods-db'

/**
 * The strongest-model review of M1 to M6 (WBS M7, 2026-12-10): each test is
 * a confirmed defect, on the seeded world through the real routes.
 */

const D = '@demo.etyme.local'
const BRIGHTMOOR = `world-brightmoor${D}`
const FINANCE = `world-brightmoor-finance${D}`

const params = (id: string) => ({ params: Promise.resolve({ id }) })
const s: Record<string, any> = {}

describe('money integrity, reviewed (M7)', () => {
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
    const company = await prisma.company.findUniqueOrThrow({ where: { id: contract.companyId }, select: { id: true, name: true, kind: true } })
    const made = await generateBill({ company, person: { id: null, name: 'Ask Etyme' } }, { engagementId: contract.engagementId }, { status: 'DRAFT' })
    expect(made.ok && made.status === 201, JSON.stringify((made as any).body)).toBe(true)
    s.bill = (made as { invoiceId: string }).invoiceId
    as(BRIGHTMOOR)
    const sent = await json(await sendBill(req('POST', `/api/invoices/${s.bill}/submit`, {}), params(s.bill)))
    expect(sent.status, JSON.stringify(sent.body)).toBe(200)
    const inv = await prisma.invoice.findUniqueOrThrow({ where: { id: s.bill }, select: { total: true, currency: true } })
    s.currency = inv.currency
    s.totalMinor = fromPrismaDecimal(inv.total, inv.currency).minor
  }, 240_000)

  const whole = (minor: number) => wholeForColumn(minor, s.currency)

  it('a bill with 50 dollars credited cannot take a payment of its whole total: the 50 dollars is no longer owed', async () => {
    as(BRIGHTMOOR)
    const credit = await json(await creditNote(req('POST', '/api/ar/credit-notes', { invoiceId: s.bill, amount: '50.00', reasonCode: 'GOODWILL' })))
    expect(credit.status, JSON.stringify(credit.body)).toBe(201)
    const pay = await json(await recordPayment(req('POST', `/api/invoices/${s.bill}/payments`, { amount: Number(whole(s.totalMinor)), method: 'ACH', reference: 'M7-FULL' }), params(s.bill)))
    expect(pay.status, JSON.stringify(pay.body)).toBe(422)
    expect(pay.body.error.code).toBe('OVERPAYMENT')
    expect(await prisma.payment.count({ where: { invoiceId: s.bill } })).toBe(0)
  })

  it('the same receipt recorded twice at the same moment is written once, and the bill is paid at what was owed after the credit', async () => {
    as(BRIGHTMOOR)
    const net = s.totalMinor - 5000
    const body = { amount: whole(net), currency: s.currency, invoiceId: s.bill, reference: 'M7-TWICE' }
    const both = await Promise.all([
      arPayment(req('POST', '/api/ar/payments', body)).then(json),
      arPayment(req('POST', '/api/ar/payments', body)).then(json),
    ])
    expect(both.map((r) => r.status).sort()).toEqual([201, 422])
    const inv = await prisma.invoice.findUniqueOrThrow({ where: { id: s.bill }, select: { paid: true, status: true } })
    expect(fromPrismaDecimal(inv.paid, s.currency).minor).toBe(net)
    expect(inv.status).toBe('PAID')
    expect(await prisma.payment.count({ where: { invoiceId: s.bill } })).toBe(1)
    expect(await prisma.journalEntry.count({ where: { source: 'PAYMENT', memo: { contains: 'M7' } } })).toBeLessThanOrEqual(1)
  })

  it('two payment runs assembled at the same moment never hold the same invoice receipt', async () => {
    as(FINANCE)
    const far = new Date(Date.now() + 400 * 86_400_000).toISOString()
    const body = { currency: 'USD', scheduledFor: new Date().toISOString(), nextRunDate: far }
    const both = await Promise.all([
      assembleRun(req('POST', '/api/ap/payment-runs', body)).then(json),
      assembleRun(req('POST', '/api/ap/payment-runs', body)).then(json),
    ])
    expect(both.some((r) => r.status === 201), JSON.stringify(both.map((r) => r.body))).toBe(true)
    const live = await prisma.paymentRunItem.findMany({
      where: { run: { status: { in: ['DRAFT', 'APPROVED'] } } },
      select: { vendorBillId: true, invoiceId: true },
    })
    const keys = live.map((i) => i.vendorBillId ?? i.invoiceId)
    expect(keys.length).toBeGreaterThan(0)
    expect(new Set(keys).size).toBe(keys.length)
    const second = both.find((r) => r.status !== 201)
    expect(second?.status).toBe(422)
  })

  it('a holiday added on a written pay day leaves that pay day on the Payroll page’s list of periods', async () => {
    const ctx = await prisma.context.findFirstOrThrow({
      orderBy: { id: 'asc' },
      where: { type: 'EMPLOYEE', company: { kind: 'VENDOR' }, role: { permissions: { has: '*' } } }, include: { person: true },
    })
    const companyId = ctx.companyId!
    const today = new Date().toISOString().slice(0, 10)
    // Every other week from a Sunday 28 days back, so today sits inside a written period.
    const t = new Date(`${today}T00:00:00.000Z`)
    const firstSunday = new Date(t.getTime() - (t.getUTCDay() + 28) * 86_400_000)
    await prisma.company.update({ where: { id: companyId }, data: { payPeriod: 'BIWEEKLY', payFirstPeriodStart: firstSunday } })
    const wrote = await writePayPeriods(companyId, today, { personId: ctx.personId, name: ctx.person.name })
    expect(wrote.ok, JSON.stringify(wrote)).toBe(true)
    const key = (d: Date | string) => new Date(d).toISOString().slice(0, 10)
    const row = (await storedPeriods(companyId)).find((r) => key(r.periodStart) <= today && today <= key(r.periodEnd))!
    const writtenPayDay = key(row.payDate)
    const payDate = new Date(row.payDate)
    await prisma.holiday.deleteMany({ where: { companyId, date: payDate } })
    await prisma.holiday.create({ data: { companyId, date: payDate, name: 'Founders Day' } })

    as(ctx.person.primaryEmail)
    const r = await json(await payrollPage(req('GET', '/api/payroll', undefined, { 'x-context-id': ctx.id })))
    expect(r.status, JSON.stringify(r.body).slice(0, 400)).toBe(200)
    const listed = r.body.data.payPeriods.periods.find((p: { start: string }) => p.start === key(row.periodStart))
    expect(listed, 'the written period is on the list').toBeTruthy()
    expect(listed.payOn).toBe(writtenPayDay)
  })
})
