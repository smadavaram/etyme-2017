/**
 * Pay frequency is always the company's choice (Sharath, 2026-12-08,
 * docs/decisions/191): every week, every other week, twice a month and
 * once a month. One scenario per schedule on the Tapin-shaped dry-run
 * firm, four W2 people, the weeks of Dec 27 and Jan 3:
 *
 *   - the firm's own period and its pay day, from its settings and the
 *     nearest-working-day rule (Christmas and New Year's Day are on its
 *     calendar; a pay day on a day off moves to the working day before);
 *   - the Dec 27 dry run, which writes nothing;
 *   - Calculate, then the pay file from the Payroll route, row by row;
 *   - Process, which writes the period and one stub per person paid.
 *
 * And a switch of schedule after periods were written keeps the pay days
 * written (record 92).
 *
 * SETUP: the dry-run world (`buildTapinShapedWorld`), and for the switch
 * one Settings write of the schedule through the payroll settings door.
 * Every step after that is the run's own Calculate and Process and the
 * Payroll route read as the firm's Owner seat.
 */
import { describe, it, expect, beforeAll } from 'vitest'
import { as, req, prisma, resetDatabase } from './harness'
import { GET as payroll } from '@/app/api/payroll/route'
import { runPayroll } from '@/lib/money/payroll-run'
import { buildTapinShapedWorld, dryRunDec27, dryRunPeriod, type DryRunSchedule, type DryRunWorld } from '@/lib/money/dec27-dry-run-db'
import { writePayPeriods } from '@/lib/money/stored-pay-periods-db'
import { setPaySettings } from '@/lib/payroll-settings'

const OWNER = 'owner@dry-run.etyme.invalid'
const HEAD = 'Name,Hours,Pay rate,Overtime hours,Overtime premium,Gross pay,Paid already,Currency,Period start,Period end,Pay day,Status,Held off this pay'

interface Case {
  title: string
  schedule: DryRunSchedule
  /** A day inside the period the scenario runs. */
  day: string
  period: { start: string; end: string; calcOn: string; payOn: string }
  /** Per person: hours and gross cents the run pays. */
  paid: Array<[string, number, number]>
}

const CASES: Case[] = [
  {
    title: 'every week',
    schedule: { payPeriod: 'WEEKLY' },
    day: '2026-12-27',
    // Saturday Jan 2 plus the company's offsets: worked out Wednesday, paid Friday.
    period: { start: '2026-12-27', end: '2027-01-02', calcOn: '2027-01-06', payOn: '2027-01-08' },
    paid: [['Asha Menon', 40, 180_000], ['Ben Carver', 32, 160_000], ['Chen Li', 40, 160_000], ['Dana Ortiz', 40, 168_000]],
  },
  {
    title: 'every other week',
    schedule: { payPeriod: 'BIWEEKLY' },
    day: '2026-12-27',
    period: { start: '2026-12-27', end: '2027-01-09', calcOn: '2027-01-13', payOn: '2027-01-15' },
    // Chen's 46-hour week is held; Dana's second week is not accepted.
    paid: [['Asha Menon', 80, 360_000], ['Ben Carver', 72, 360_000], ['Chen Li', 40, 160_000], ['Dana Ortiz', 40, 168_000]],
  },
  {
    title: 'twice a month, on the 15th and at month end',
    schedule: { payPeriod: 'SEMIMONTHLY', payDaysOfMonth: [15, 28], payCalcDaysBefore: 3 },
    day: '2027-01-01',
    // Jan 1 to Jan 15: Friday Jan 1 of the first week and the whole second week.
    period: { start: '2027-01-01', end: '2027-01-15', calcOn: '2027-01-12', payOn: '2027-01-15' },
    paid: [['Asha Menon', 48, 216_000], ['Ben Carver', 40, 200_000], ['Chen Li', 8, 32_000], ['Dana Ortiz', 8, 33_600]],
  },
  {
    title: 'once a month, paid on the 5th of the next month',
    schedule: { payPeriod: 'MONTHLY', payDaysOfMonth: [5], payCalcDaysBefore: 2 },
    day: '2026-12-27',
    // December, paid Tuesday Jan 5 in arrears. Worked out two days before,
    // Sunday Jan 3, moved back past New Year's Day to Thursday Dec 31.
    period: { start: '2026-12-01', end: '2026-12-31', calcOn: '2026-12-31', payOn: '2027-01-05' },
    // December holds Monday Dec 28 to Thursday Dec 31 of the first week.
    paid: [['Asha Menon', 32, 144_000], ['Ben Carver', 32, 160_000], ['Chen Li', 32, 128_000], ['Dana Ortiz', 32, 134_400]],
  },
]

const major = (cents: number) => (cents / 100).toFixed(2)

beforeAll(async () => {
  await resetDatabase()
}, 600_000)

for (const c of CASES) {
  describe(`a firm that pays ${c.title}`, () => {
    let w: DryRunWorld
    let ownerCtx = ''
    const press = (action: 'calculate' | 'process') =>
      runPayroll({ companyId: w.firmId, buyContractIds: w.buyContractIds, period: { start: c.period.start, end: c.period.end }, action, runBy: { id: w.ownerId, name: w.ownerName } })

    beforeAll(async () => {
      w = await buildTapinShapedWorld(c.schedule)
      ownerCtx = (await prisma.context.findFirstOrThrow({ where: { companyId: w.firmId, personId: w.ownerId, type: 'EMPLOYEE' } })).id
    }, 600_000)

    it(`its pay period is ${c.period.start} to ${c.period.end}, worked out ${c.period.calcOn} and paid ${c.period.payOn}`, async () => {
      expect(await dryRunPeriod(w, c.day)).toEqual(c.period)
    })

    it('the dry run of that period names its pay day, pays each person the accepted hours inside it, and writes nothing', async () => {
      const out = await dryRunDec27(w, c.period)
      expect(out.refused).toBeNull()
      const r = out.report!
      expect(r.payOn).toBe(c.period.payOn)
      expect(r.wrote).toEqual([])
      expect(r.rows.map((x) => [x.person, x.hours, x.grossPay]).sort()).toEqual([...c.paid].sort())
    })

    it('after Calculate, the pay file from the Payroll page carries one row a person, with the period’s two days and its pay day', async () => {
      expect((await press('calculate')).status).toBe(200)
      as(OWNER)
      const res = await payroll(req('GET', `/api/payroll?period=${c.period.start}&format=csv`, undefined, { 'x-context-id': ownerCtx }))
      expect(res.status, await res.clone().text()).toBe(200)
      const [head, ...body] = (await res.text()).trim().split('\n')
      expect(head).toBe(HEAD)
      const cells = body.map((l) => l.split(','))
      expect(cells.map((x) => [x[0], Number(x[1]), x[5], x[8], x[9], x[10]]).sort()).toEqual(
        c.paid.map(([n, h, g]) => [n, h, major(g), c.period.start, c.period.end, c.period.payOn]).sort())
    })

    it('Process writes the period with its pay day and one stub per person paid, at the hours and gross pay released', async () => {
      const out = await press('process')
      expect(out.status, JSON.stringify(out.body)).toBe(200)
      expect(out.body.data.stubsWritten).toBe(c.paid.length)
      // A twice-a-month or once-a-month firm also has the periods from today's on written (stored-pay-periods).
      const row = await prisma.payPeriod.findFirstOrThrow({ where: { companyId: w.firmId, periodStart: new Date(`${c.period.start}T00:00:00.000Z`) } })
      expect([row.periodStart, row.periodEnd, row.calcDate, row.payDate].map((d) => d.toISOString().slice(0, 10)))
        .toEqual([c.period.start, c.period.end, c.period.calcOn, c.period.payOn])
      expect(row.frequency).toBe(c.schedule.payPeriod)
      const stubs = await prisma.payStub.findMany({ where: { companyId: w.firmId }, select: { hours: true, grossCents: true, lines: true, person: { select: { name: true } } } })
      expect(stubs.map((s) => [s.person.name, s.hours / 100, s.grossCents]).sort()).toEqual([...c.paid].sort())
      for (const s of stubs) expect((s.lines as { payDate: string }).payDate).toBe(c.period.payOn)
    })
  })
}

describe('a switch of pay schedule after periods were written', () => {
  let w: DryRunWorld

  beforeAll(async () => {
    // The two-week firm of the scenario above, rebuilt: its first two periods written.
    w = await buildTapinShapedWorld({ payPeriod: 'BIWEEKLY' })
    const r = await writePayPeriods(w.firmId, '2027-01-23', { personId: w.ownerId, name: w.ownerName })
    expect(r).toEqual({ ok: true, written: 2 })
  }, 600_000)

  it('moving to once a month keeps every written pay day as written, and refuses a month that overlaps them in a sentence', async () => {
    const before = await prisma.payPeriod.findMany({ where: { companyId: w.firmId }, orderBy: { periodStart: 'asc' } })
    expect(before.map((p) => p.payDate.toISOString().slice(0, 10))).toEqual(['2027-01-15', '2027-01-29'])

    const saved = await setPaySettings(w.firmId, { id: w.ownerId, name: w.ownerName }, { payPeriod: 'MONTHLY', payDaysOfMonth: [5], payCalcDaysBefore: 2 })
    expect(saved.ok).toBe(true)

    const jan = await writePayPeriods(w.firmId, '2027-01-31', { personId: w.ownerId, name: w.ownerName })
    expect(jan).toEqual({
      ok: false,
      message: 'The pay period Dec 27, 2026 to Jan 9, 2027 was written under a pay rhythm the company no longer uses. ' +
        'Its pay day stays as written. A period under the new rhythm is written only where it starts after this one ends.',
    })

    const after = await prisma.payPeriod.findMany({ where: { companyId: w.firmId }, orderBy: { periodStart: 'asc' } })
    expect(after.map((p) => [p.id, p.payDate.getTime(), p.calcDate.getTime(), p.frequency]))
      .toEqual(before.map((p) => [p.id, p.payDate.getTime(), p.calcDate.getTime(), p.frequency]))
  })
})

/**
 * A stub per release, through the run itself (docs/decisions/191; review,
 * 2026-12-09). SETUP: the two-week dry-run world, and one write that
 * accepts Dana Ortiz's second week after the first release, as her
 * employer's late acceptance would. Every release is the run's own
 * Calculate and Process.
 */
describe('a late week paid by a second release in the same period', () => {
  let w: DryRunWorld
  const period = { start: '2026-12-27', end: '2027-01-09' }
  const press = (action: 'calculate' | 'process') =>
    runPayroll({ companyId: w.firmId, buyContractIds: w.buyContractIds, period, action, runBy: { id: w.ownerId, name: w.ownerName } })
  const stubs = async () => (await prisma.payStub.findMany({
    where: { companyId: w.firmId }, orderBy: { issuedAt: 'asc' },
    select: { id: true, releaseId: true, hours: true, grossCents: true, issuedAt: true, person: { select: { name: true } } },
  }))
  /** What the released runs paid each person, read off the run's own log rows. */
  const paidByRuns = async () => {
    const logs = await prisma.automationLog.findMany({ where: { companyId: w.firmId, action: 'PAYROLL_RUN' }, select: { id: true, payload: true } })
    const paid = new Map<string, number>()
    const releases: string[] = []
    for (const l of logs) {
      const pl = l.payload as { action?: string; contracts?: Array<{ person: string; grossPay: number }> }
      if (pl.action !== 'process') continue
      releases.push(l.id)
      for (const c of pl.contracts ?? []) if (c.grossPay > 0) paid.set(c.person, (paid.get(c.person) ?? 0) + c.grossPay)
    }
    return { paid, releases }
  }
  const stubbed = (rows: Awaited<ReturnType<typeof stubs>>) => {
    const by = new Map<string, number>()
    for (const s of rows) by.set(s.person.name, (by.get(s.person.name) ?? 0) + s.grossCents)
    return by
  }

  beforeAll(async () => {
    w = await buildTapinShapedWorld({ payPeriod: 'BIWEEKLY' })
    expect((await press('calculate')).status).toBe(200)
    const first = await press('process')
    expect(first.status, JSON.stringify(first.body)).toBe(200)
    expect(first.body.data.stubsWritten).toBe(4)
    // SETUP: Dana's second week is accepted after the first release.
    // By this firm's own line: the same people are on every dry-run firm in this file.
    const late = await prisma.timesheet.findFirstOrThrow({
      where: { sellContract: { companyId: w.firmId }, person: { name: 'Dana Ortiz' }, periodStart: new Date('2027-01-03T00:00:00.000Z') },
    })
    const sat = new Date('2027-01-09T00:00:00.000Z')
    await prisma.timesheet.update({ where: { id: late.id }, data: { status: 'APPROVED', approvedAt: sat, clientApprovedAt: sat, employerAcceptedAt: sat, employerAcceptedById: w.ownerId } as any })
    await prisma.workAssertion.create({ data: { timesheetId: late.id, companyId: w.firmId, role: 'EMPLOYER_ACCEPTANCE', hours: 40, rateCents: 4_200, state: 'LIVE', byId: w.ownerId } as any })
  }, 600_000)

  it('the second release writes one more stub, for the late week alone, and changes no stub already issued', async () => {
    const before = await stubs()
    expect((await press('calculate')).status).toBe(200)
    const second = await press('process')
    expect(second.status, JSON.stringify(second.body)).toBe(200)
    expect(second.body.data.stubsWritten).toBe(1)
    const after = await stubs()
    expect(after).toHaveLength(5)
    expect(after.filter((s) => s.person.name === 'Dana Ortiz').map((s) => [s.hours / 100, s.grossCents])).toEqual([[40, 168_000], [40, 168_000]])
    for (const b of before) expect(after.find((s) => s.id === b.id)).toEqual(b)
  })

  it('each person’s stubs add up to what the released runs paid them, to the cent, and every stub names the release that paid it', async () => {
    const rows = await stubs()
    const { paid, releases } = await paidByRuns()
    expect([...stubbed(rows)].sort()).toEqual([...paid].sort())
    expect(stubbed(rows).get('Dana Ortiz')).toBe(336_000)
    expect(releases).toHaveLength(2)
    for (const s of rows) expect(releases).toContain(s.releaseId)
    expect(new Set(rows.filter((s) => s.person.name === 'Dana Ortiz').map((s) => s.releaseId)).size).toBe(2)
  })

  it('a third press with nothing left to pay writes no stub and pays nothing', async () => {
    const before = await stubs()
    const third = await press('process')
    expect(third.status, JSON.stringify(third.body)).toBe(200)
    expect(third.body.data.stubsWritten).toBe(0)
    expect(await stubs()).toEqual(before)
    expect([...(await paidByRuns()).paid].sort()).toEqual([...stubbed(before)].sort())
  })
})
