import { describe, it, expect, beforeAll } from 'vitest'
import { as, req, json, prisma, freshWorld } from './harness'
import { POST as offCycle } from '@/app/api/payroll/off-cycle/route'
import { oneTimePaidIn } from '@/lib/money/one-time-pay-db'

/**
 * A one-off bonus, paid off cycle through the real route as the firm's
 * Owner. SETUP: two lines are written for the test, a W-2 line and a 1099
 * line, and one pay period row, because the seeded world carries neither
 * a bonus nor a written period in 2031.
 */

const d = (s: string) => new Date(`${s}T00:00:00Z`)
type Seat = { id: string; email: string }

let firmId = ''
let owner: Seat
let w2Sell = ''
let w2Buy = ''
let w2Person = ''
let indSell = ''
let indPerson = ''
let c2cSell = ''
let c2cPerson = ''
let movedSell = ''
let movedPerson = ''

async function post(body: unknown) {
  as(owner.email)
  return json(await offCycle(req('POST', '/api/payroll/off-cycle', body, { 'x-context-id': owner.id })))
}

describe('a one-off bonus paid off cycle', () => {
  beforeAll(async () => {
    await freshWorld()
    const direct = await prisma.buyContract.findFirstOrThrow({
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      where: { contractType: 'W2', supplierSellContractId: null, sellLinks: { some: {} } },
      include: { sellLinks: { include: { sellContract: true } } },
    })
    const theirSell = direct.sellLinks.find((l) => l.sellContract.companyId === direct.companyId)!.sellContract
    firmId = direct.companyId
    const o = (await prisma.context.findMany({
      where: { companyId: firmId, type: 'EMPLOYEE', role: { isNot: null } },
      include: { role: true, person: true },
    })).find((c) => c.role!.permissions.includes('*'))!
    owner = { id: o.id, email: o.person.primaryEmail }

    const start = d('2031-01-05')
    const line = async (name: string, email: string, contractType: 'W2' | 'IND_1099' | 'C2C') => {
      const p = await prisma.person.create({ data: { name, primaryEmail: email } })
      const sell = await prisma.sellContract.create({
        data: { companyId: firmId, clientCompanyId: theirSell.clientCompanyId, personId: p.id, billRate: 10_000, startDate: start, state: 'IN_PROGRESS' },
      })
      const buy = await prisma.buyContract.create({
        data: {
          companyId: firmId, contractType, state: 'IN_PROGRESS', startDate: start, payCurrency: 'USD',
          candidates: { create: { personId: p.id, payRate: 6_000, startDate: start } },
        },
      })
      await prisma.contractLink.create({ data: { sellContractId: sell.id, buyContractId: buy.id, effectiveFrom: start } })
      return { personId: p.id, sellId: sell.id, buyId: buy.id }
    }
    const w2 = await line('Amara Lindqvist', 'amara@one-time-pay.etyme.invalid', 'W2')
    w2Sell = w2.sellId; w2Buy = w2.buyId; w2Person = w2.personId
    const ind = await line('Tomasz Achebe', 'tomasz@one-time-pay.etyme.invalid', 'IND_1099')
    indSell = ind.sellId; indPerson = ind.personId
    // A corp-to-corp line (money review, 2026-12-09): her own company bills, and payroll never pays it.
    const c2c = await line('Renata Okafor', 'renata@one-time-pay.etyme.invalid', 'C2C')
    c2cSell = c2c.sellId; c2cPerson = c2c.personId
    // A worker who was an employee and became a 1099 contractor on Feb 1: one sell line, two pay lines.
    const moved = await line('Dmitri Vance', 'dmitri@one-time-pay.etyme.invalid', 'W2')
    movedSell = moved.sellId; movedPerson = moved.personId
    await prisma.contractLink.updateMany({ where: { sellContractId: moved.sellId, buyContractId: moved.buyId }, data: { effectiveTo: d('2031-01-31') } })
    const now1099 = await prisma.buyContract.create({
      data: {
        companyId: firmId, contractType: 'IND_1099', state: 'IN_PROGRESS', startDate: d('2031-02-01'), payCurrency: 'USD',
        candidates: { create: { personId: moved.personId, payRate: 6_000, startDate: d('2031-02-01') } },
      },
    })
    await prisma.contractLink.create({ data: { sellContractId: moved.sellId, buyContractId: now1099.id, effectiveFrom: d('2031-02-01') } })

    await prisma.payPeriod.create({
      data: { companyId: firmId, periodStart: d('2031-03-02'), periodEnd: d('2031-03-15'), calcDate: d('2031-03-17'), payDate: d('2031-03-21'), frequency: 'BIWEEKLY' },
    })
  }, 600_000)

  const bonus = (over: Record<string, unknown> = {}) => ({
    sellContractId: w2Sell, personId: w2Person, amountCents: 50_000, reason: 'BONUS',
    note: 'For closing the year-end audit two weeks early.', periodStart: '2031-03-02', payOn: '2031-03-10', ...over,
  })

  it('a bonus without its reason in a sentence is refused, and nothing is paid', async () => {
    const r = await post(bonus({ note: 'thanks' }))
    expect(r.status).toBe(422)
    expect(r.body.error.message).toMatch(/A bonus needs its reason in a sentence/)
    expect(await prisma.orderPosting.count({ where: { sellContractId: w2Sell } })).toBe(0)
  })

  it('a bonus on a 1099 line is refused in a sentence, because a 1099 worker is paid as a supplier and never through payroll', async () => {
    const r = await post(bonus({ sellContractId: indSell, personId: indPerson }))
    expect(r.status).toBe(422)
    expect(r.body.error.message).toBe(
      'Tomasz Achebe is an independent contractor on a 1099 line, paid as a supplier on their own invoice and never through payroll. Add the amount to their next invoice instead.'
    )
    expect(await prisma.orderPosting.count({ where: { sellContractId: indSell } })).toBe(0)
  })

  it('a bonus on a corp-to-corp line is refused in a sentence, and nothing is paid or stubbed', async () => {
    const r = await post(bonus({ sellContractId: c2cSell, personId: c2cPerson }))
    expect(r.status).toBe(422)
    expect(r.body.error.code).toBe('NOT_PAYROLL')
    expect(r.body.error.message).toBe(
      'A bonus is paid through payroll to an employee only. Renata Okafor is paid through their own company’s invoice — see Invoice receipts.'
    )
    expect(await prisma.orderPosting.count({ where: { sellContractId: c2cSell } })).toBe(0)
    expect(await prisma.payStub.count({ where: { personId: c2cPerson } })).toBe(0)
  })

  it('a bonus for a worker who has become a 1099 contractor is refused on a pay day after the change, whatever period it names', async () => {
    const r = await post(bonus({ sellContractId: movedSell, personId: movedPerson, periodStart: '2031-01-05' }))
    expect(r.status).toBe(422)
    expect(r.body.error.message).toMatch(/^Dmitri Vance is an independent contractor on a 1099 line/)
    expect(await prisma.orderPosting.count({ where: { sellContractId: movedSell } })).toBe(0)
    expect(await prisma.payStub.count({ where: { personId: movedPerson } })).toBe(0)
  })

  it('a bonus named for a person who is not the one on the assignment is refused, and nothing is paid or stubbed in that person’s name', async () => {
    // Tomasz is on a 1099 line; Amara's W-2 assignment is named with his id.
    const r = await post(bonus({ personId: indPerson }))
    expect(r.status).toBe(422)
    expect(r.body.error.message).toBe('That person is not the one on this assignment. Pick the assignment of the person being paid.')
    expect(await prisma.orderPosting.count({ where: { personId: indPerson } })).toBe(0)
    expect(await prisma.payStub.count({ where: { personId: indPerson } })).toBe(0)
  })

  it('a bonus on a W-2 line is paid once, posted to its period, and writes one pay stub with no hours and the whole amount', async () => {
    const r = await post(bonus())
    expect(r.status, JSON.stringify(r.body)).toBe(201)
    const postings = await prisma.orderPosting.findMany({ where: { sellContractId: w2Sell, kind: 'PAY' } })
    expect(postings).toHaveLength(1)
    expect(postings[0].amountCents).toBe(-50_000)
    expect(postings[0].postedAt.toISOString().slice(0, 10)).toBe('2031-03-02')
    const stubs = await prisma.payStub.findMany({ where: { companyId: firmId, personId: w2Person, buyContractId: w2Buy } })
    expect(stubs).toHaveLength(1)
    expect(stubs[0].hours).toBe(0)
    expect(stubs[0].grossCents).toBe(50_000)
    expect((stubs[0].lines as { oneTime: { reason: string; note: string } }).oneTime).toEqual({
      reason: 'BONUS', label: 'A one-off bonus', note: 'For closing the year-end audit two weeks early.',
    })
  })

  it('the same bonus sent twice is said to be recorded already, and is neither paid nor stubbed a second time', async () => {
    const r = await post(bonus())
    expect(r.status).toBe(200)
    expect(r.body.data.alreadyRecorded).toBe(true)
    expect(await prisma.orderPosting.count({ where: { sellContractId: w2Sell, kind: 'PAY' } })).toBe(1)
    expect(await prisma.payStub.count({ where: { companyId: firmId, personId: w2Person } })).toBe(1)
  })

  it('the period’s pay file lists the bonus paid inside it, with its reason, and no bonus paid outside it', async () => {
    const inside = await oneTimePaidIn(firmId, { start: '2031-03-02', end: '2031-03-15' })
    expect(inside.map((b) => [b.personName, b.amountCents, b.paidOn, b.note])).toEqual([
      ['Amara Lindqvist', 50_000, '2031-03-10', 'For closing the year-end audit two weeks early.'],
    ])
    expect(await oneTimePaidIn(firmId, { start: '2031-03-16', end: '2031-03-29' })).toEqual([])
  })

  it('a bonus paid on a day whose pay period is not written yet has the period written first, so the stub is not lost', async () => {
    // SETUP: the firm counts two-week periods from the Sunday that starts
    // the period holding today, on the same count as the period written
    // above (Sunday Mar 2, 2031), and a W-2 line in force today. No pay
    // period is written for today.
    const today = new Date().toISOString().slice(0, 10)
    const fortnight = 14 * 86_400_000
    const sunday = new Date(d('2031-03-02').getTime() - Math.ceil((d('2031-03-02').getTime() - d(today).getTime()) / fortnight) * fortnight)
    await prisma.company.update({ where: { id: firmId }, data: { payPeriod: 'BIWEEKLY', payFirstPeriodStart: sunday, paySettingsSetAt: new Date() } })
    const theirSell = await prisma.sellContract.findUniqueOrThrow({ where: { id: w2Sell } })
    const p = await prisma.person.create({ data: { name: 'Ines Okafor', primaryEmail: 'ines@one-time-pay.etyme.invalid' } })
    const sell = await prisma.sellContract.create({
      data: { companyId: firmId, clientCompanyId: theirSell.clientCompanyId, personId: p.id, billRate: 10_000, startDate: sunday, state: 'IN_PROGRESS' },
    })
    const buy = await prisma.buyContract.create({
      data: { companyId: firmId, contractType: 'W2', state: 'IN_PROGRESS', startDate: sunday, payCurrency: 'USD', candidates: { create: { personId: p.id, payRate: 6_000, startDate: sunday } } },
    })
    await prisma.contractLink.create({ data: { sellContractId: sell.id, buyContractId: buy.id, effectiveFrom: sunday } })
    expect(await prisma.payPeriod.count({ where: { companyId: firmId, periodStart: { lte: d(today) }, periodEnd: { gte: d(today) } } })).toBe(0)

    const r = await post({ sellContractId: sell.id, personId: p.id, amountCents: 25_000, reason: 'BONUS', note: 'For covering the holiday week on short notice.', periodStart: today, payOn: today })
    expect(r.status, JSON.stringify(r.body)).toBe(201)
    const stubs = await prisma.payStub.findMany({ where: { companyId: firmId, personId: p.id }, include: { payPeriod: true } })
    expect(stubs.map((x) => [x.hours, x.grossCents]), JSON.stringify(r.body)).toEqual([[0, 25_000]])
    expect(stubs[0].payPeriod.periodStart.toISOString().slice(0, 10)).toBe(sunday.toISOString().slice(0, 10))
    expect(r.body.data.note).toMatch(/A pay stub was written for the period /)
  })

  it('the same bonus sent twice at the same moment is paid once and writes one pay stub', async () => {
    const both = await Promise.all([post(bonus({ payOn: '2031-03-12' })), post(bonus({ payOn: '2031-03-12' }))])
    expect(both.map((r) => r.status).sort()).toEqual([200, 201])
    const postings = await prisma.orderPosting.findMany({ where: { sellContractId: w2Sell, kind: 'PAY', sourceId: { contains: ':2031-03-12:' } } })
    expect(postings).toHaveLength(1)
    const stubs = await prisma.payStub.findMany({ where: { companyId: firmId, personId: w2Person } })
    // One for the bonus of Mar 10 above and one for this one: her stubs equal what she was paid.
    expect(stubs.map((s) => s.grossCents)).toEqual([50_000, 50_000])
    expect(await prisma.automationLog.count({ where: { companyId: firmId, action: 'PAYROLL_OFF_CYCLE', payload: { path: ['payOn'], equals: '2031-03-12T00:00:00.000Z' } } })).toBe(1)
  })
})
