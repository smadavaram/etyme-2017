import { describe, it, expect, beforeAll } from 'vitest'
import { as, req, json, prisma, freshWorld } from './harness'
import { recordPayFile, releaseStubs } from '@/lib/money/stored-pay-periods-db'
import { GET as readStubs } from '@/app/api/payroll/stubs/route'
import { GET as finalPay } from '@/app/api/payroll/final-pay/route'
import { runPayroll } from '@/lib/money/payroll-run'
import { buildTapinShapedWorld, type DryRunWorld } from '@/lib/money/dec27-dry-run-db'
import { DEC27_PERIOD } from '@/lib/money/dec27-dry-run'

/**
 * T3 on the seeded world. SETUP: one pay period row is written and the
 * pay file is recorded and the pay released through the library door the payroll route uses
 * (lib/money/stored-pay-periods-db), because making a real period's file
 * needs a seeded first Sunday the world does not carry. Every read is
 * through the real routes, as real seats.
 */

let companyId = ''
let ownerEmail = ''
let ownerCtx = ''
let line: { buyContractId: string; personId: string; name: string } = { buyContractId: '', personId: '', name: '' }

describe('pay stubs and the final pay check', () => {
  beforeAll(async () => {
    await freshWorld()
    const cands = await prisma.buyContractCandidate.findMany({
      where: { buyContract: { vendorCompanyId: null } },
      select: { buyContractId: true, personId: true, person: { select: { name: true } }, buyContract: { select: { companyId: true } } },
      orderBy: { id: 'asc' },
    })
    for (const c of cands) {
      const owner = await prisma.context.findFirst({
        where: { companyId: c.buyContract.companyId, type: 'EMPLOYEE', revokedAt: null, role: { permissions: { has: '*' } } },
        include: { person: true },
      })
      // The Owner reading is somebody else, so the read of her stub is a logged read of another person.
      if (!owner || owner.personId === c.personId) continue
      companyId = c.buyContract.companyId
      ownerEmail = owner.person.primaryEmail
      ownerCtx = owner.id
      line = { buyContractId: c.buyContractId, personId: c.personId, name: c.person.name }
      break
    }
    expect(companyId, 'a seeded W-2 pay line with an Owner seat').not.toBe('')
    await prisma.payPeriod.create({
      data: { companyId, periodStart: new Date('2031-03-02'), periodEnd: new Date('2031-03-15'), calcDate: new Date('2031-03-17'), payDate: new Date('2031-03-21'), frequency: 'BIWEEKLY' },
    })
  }, 600_000)

  const row = (grossCents: number) => ({
    buyContractId: line.buyContractId, person: { id: line.personId, name: line.name }, payCurrency: 'USD',
    hours: 80, grossCents, overtimeHours: 0, premiumCents: 0, rates: null, rateCents: grossCents / 80,
  })

  const stubNow = () => prisma.payStub.findMany({ where: { companyId, personId: line.personId, buyContractId: line.buyContractId } })

  it('a file that replaces the period’s file before release changes only the draft and writes no stub; release writes one stub with the released pay, and a repeat of the same release writes no second stub', async () => {
    const first = await recordPayFile({ companyId, periodStart: '2031-03-02', periodEnd: '2031-03-15', csv: 'a', byId: line.personId, rows: [row(410_000)], paidAlready: false })
    expect(first.recorded).toBe(true)
    const second = await recordPayFile({ companyId, periodStart: '2031-03-02', periodEnd: '2031-03-15', csv: 'b', byId: line.personId, rows: [row(400_000)], paidAlready: false })
    expect(second.notStubbed).toEqual([])
    expect(await stubNow()).toHaveLength(0)
    const period = await prisma.payPeriod.findFirstOrThrow({ where: { companyId, periodStart: new Date('2031-03-02') } })
    expect(period.fileGeneratedAt).not.toBeNull()
    const released = await releaseStubs({ companyId, periodStart: '2031-03-02', periodEnd: '2031-03-15', releaseId: 'release-one', rows: [row(400_000)] })
    expect(released.written).toBe(1)
    const stubs = await stubNow()
    expect(stubs).toHaveLength(1)
    expect(stubs[0].grossCents).toBe(400_000)
    expect(stubs[0].hours).toBe(8000)
    const again = await releaseStubs({ companyId, periodStart: '2031-03-02', periodEnd: '2031-03-15', releaseId: 'release-one', rows: [row(999_900)] })
    expect(again.written).toBe(0)
    const after = await stubNow()
    expect(after).toHaveLength(1)
    expect(after[0].grossCents).toBe(400_000)
    expect(after[0].issuedAt.getTime()).toBe(stubs[0].issuedAt.getTime())
  })

  it('a second release in a period writes a second stub, the two add up to the total paid, and a repeat of that release writes nothing', async () => {
    // The first release paid 4,000.00 (above); a late week of 1,250.00 is released after it.
    const late = await releaseStubs({ companyId, periodStart: '2031-03-02', periodEnd: '2031-03-15', releaseId: 'release-two', rows: [row(125_000)] })
    expect(late.written).toBe(1)
    const both = await stubNow()
    expect(both).toHaveLength(2)
    expect(both.map((s) => s.releaseId).sort()).toEqual(['release-one', 'release-two'])
    expect(both.reduce((n, s) => n + s.grossCents, 0)).toBe(400_000 + 125_000)
    const repeat = await releaseStubs({ companyId, periodStart: '2031-03-02', periodEnd: '2031-03-15', releaseId: 'release-two', rows: [row(125_000)] })
    expect(repeat.written).toBe(0)
    const after = await stubNow()
    expect(after.map((s) => [s.id, s.grossCents, s.issuedAt.getTime()]).sort()).toEqual(both.map((s) => [s.id, s.grossCents, s.issuedAt.getTime()]).sort())
  })

  it('a pay stub is never rewritten once pay in the period went out, and the person left on it is named back', async () => {
    const later = await recordPayFile({ companyId, periodStart: '2031-03-02', periodEnd: '2031-03-15', csv: 'c', byId: line.personId, rows: [row(999_900)], paidAlready: true })
    expect(later.notStubbed).toEqual([line.personId])
    expect((await stubNow()).find((s) => s.releaseId === 'release-one')!.grossCents).toBe(400_000)
  })

  it('a seat that reads payroll sees the issued stubs of the period, totaled per currency, and each read is logged', async () => {
    as(ownerEmail)
    const before = await prisma.accessLog.count({ where: { subjectId: line.personId, action: 'PAYROLL_VIEW' } })
    const r = await json(await readStubs(req('GET', '/api/payroll/stubs?period=2031-03-02', undefined, { 'x-context-id': ownerCtx })))
    expect(r.status, JSON.stringify(r.body)).toBe(200)
    expect(r.body.data.period.payOn).toBe('2031-03-21')
    // Every stub of the period is listed: one per release.
    const mine = r.body.data.stubs.filter((s: { personId: string }) => s.personId === line.personId)
    expect(mine.map((s: { releaseId: string; hours: number; grossCents: number }) => [s.releaseId, s.hours, s.grossCents]).sort()).toEqual([['release-one', 80, 400_000], ['release-two', 80, 125_000]])
    expect(r.body.data.totals.USD).toBeGreaterThanOrEqual(525_000)
    await new Promise((res) => setTimeout(res, 300))
    const after = await prisma.accessLog.count({ where: { subjectId: line.personId, action: 'PAYROLL_VIEW' } })
    expect(after).toBeGreaterThan(before)
  })

  it('a period nobody wrote is refused in a sentence rather than read as empty', async () => {
    as(ownerEmail)
    const r = await json(await readStubs(req('GET', '/api/payroll/stubs?period=2031-01-01', undefined, { 'x-context-id': ownerCtx })))
    expect(r.status).toBe(404)
    expect(r.body.error.message).toBe('No pay period starting 2031-01-01 is written.')
  })

  it('final pay names the regular pay day and gives no deadline, because no state rule is confirmed with a source', async () => {
    await prisma.buyContractCandidate.update({
      where: { buyContractId_personId: { buyContractId: line.buyContractId, personId: line.personId } },
      data: { endDate: new Date('2031-03-10') },
    })
    as(ownerEmail)
    const r = await json(await finalPay(req('GET', `/api/payroll/final-pay?buyContract=${line.buyContractId}&person=${line.personId}`, undefined, { 'x-context-id': ownerCtx })))
    expect(r.status, JSON.stringify(r.body)).toBe(200)
    expect(r.body.data.lastDay).toBe('2031-03-10')
    expect(r.body.data.deadline).toBeNull()
    expect(r.body.data.source).toBeNull()
    expect(r.body.data.says).toMatch(/gives no (final pay )?deadline/)
  })

  it('final pay asked on a pay line another company pays reads as not found', async () => {
    const other = await prisma.buyContractCandidate.findFirst({
      where: { buyContract: { companyId: { not: companyId } } }, select: { buyContractId: true, personId: true },
    })
    expect(other, 'a pay line another company pays').toBeTruthy()
    if (!other) return
    as(ownerEmail)
    const r = await json(await finalPay(req('GET', `/api/payroll/final-pay?buyContract=${other.buyContractId}&person=${other.personId}`, undefined, { 'x-context-id': ownerCtx })))
    expect(r.status).toBe(404)
  })

  it('a seat that does not read payroll is refused pay stubs in a sentence, and the refusal is logged first', async () => {
    const seat = await prisma.context.findFirst({
      where: { companyId, type: 'EMPLOYEE', revokedAt: null, role: { NOT: [{ permissions: { has: '*' } }, { permissions: { has: 'payroll.read' } }] } },
      include: { person: true },
    })
    expect(seat, 'a seat without payroll.read').toBeTruthy()
    if (!seat) return
    as(seat.person.primaryEmail)
    const before = await prisma.accessLog.count({ where: { actorPersonId: seat.personId, allowed: false } })
    const r = await json(await readStubs(req('GET', '/api/payroll/stubs', undefined, { 'x-context-id': seat.id })))
    expect(r.status).toBe(403)
    expect(typeof r.body.error.message).toBe('string')
    expect(await prisma.accessLog.count({ where: { actorPersonId: seat.personId, allowed: false } })).toBeGreaterThan(before)
  })
})

/**
 * The same ruling through the payroll run itself (docs/decisions/191), on
 * the Tapin-shaped firm the Dec 27 dry run builds: four W2 people paid
 * every other week. SETUP is that world; every step after it is the run's
 * own Calculate and Process, the two presses the Payroll page makes.
 */
describe('a pay stub is written when the payroll run releases the pay', () => {
  let w: DryRunWorld
  const press = (action: 'calculate' | 'process') =>
    runPayroll({ companyId: w.firmId, buyContractIds: w.buyContractIds, period: { ...DEC27_PERIOD }, action, runBy: { id: w.ownerId, name: w.ownerName } })
  const stubs = async () =>
    (await prisma.payStub.findMany({ where: { companyId: w.firmId }, select: { hours: true, grossCents: true, issuedAt: true, person: { select: { name: true } } } }))
      .sort((a, b) => a.person.name.localeCompare(b.person.name))
  const figures = async () => (await stubs()).map((s) => [s.person.name, s.hours, s.grossCents])

  beforeAll(async () => { w = await buildTapinShapedWorld() }, 600_000)

  it('working the period out writes no stub', async () => {
    const worked = await press('calculate')
    expect(worked.status, JSON.stringify(worked.body)).toBe(200)
    expect(await stubs()).toEqual([])
  })

  it('releasing the pay writes one stub per person paid, at the hours and gross pay released, even where no pay file was ever downloaded', async () => {
    // Nobody downloaded a pay file, so no pay period is written yet.
    expect(await prisma.payPeriod.count({ where: { companyId: w.firmId } })).toBe(0)
    const released = await press('process')
    expect(released.status, JSON.stringify(released.body)).toBe(200)
    expect(released.body.data.stubsWritten).toBe(4)
    expect(await figures()).toEqual([
      ['Asha Menon', 8000, 360_000],
      ['Ben Carver', 7200, 360_000],
      // His 46-hour week is held, so the stub is the week that was paid.
      ['Chen Li', 4000, 160_000],
      // Her second week was not accepted, so the stub is the week that was paid.
      ['Dana Ortiz', 4000, 168_000],
    ])
    // Each stub is exactly what the run said it paid that person.
    for (const d of released.body.data.details as Array<{ personName: string; totalHours: number; grossPay: number }>) {
      const mine = (await stubs()).find((s) => s.person.name === d.personName)!
      expect([mine.hours, mine.grossCents]).toEqual([Math.round(d.totalHours * 100), d.grossPay])
    }
    const period = await prisma.payPeriod.findFirstOrThrow({ where: { companyId: w.firmId } })
    expect([period.periodStart.toISOString().slice(0, 10), period.periodEnd.toISOString().slice(0, 10)]).toEqual([DEC27_PERIOD.start, DEC27_PERIOD.end])
  })

  it('pressing Process again on the paid period pays nothing, writes no stub and changes none', async () => {
    const before = await stubs()
    const again = await press('process')
    expect(again.status, JSON.stringify(again.body)).toBe(200)
    expect(again.body.data.stubsWritten).toBe(0)
    expect(again.body.data.totalGrossPay).toBe(0)
    expect(await stubs()).toEqual(before)
  })
})
