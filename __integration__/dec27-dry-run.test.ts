/**
 * The dry run of Tapin's first pay period, Dec 27 to Jan 9 (WBS T4), on a
 * Tapin-shaped world written on an empty database: four W2 people paid every
 * other week from Sunday Dec 27, 2026. The run is the payroll run's own
 * `calculate`, in the mode that writes nothing.
 */
import { describe, it, expect, beforeAll } from 'vitest'
import { prisma, resetDatabase } from './harness'
import { buildTapinShapedWorld, dryRunDec27, type DryRunWorld } from '@/lib/money/dec27-dry-run-db'
import { DEC27_EXPECTED_DATES, type DryRunReport } from '@/lib/money/dec27-dry-run'

let world: DryRunWorld
let report: DryRunReport
const row = (name: string) => report.rows.find((r) => r.person === name)!

beforeAll(async () => {
  await resetDatabase()
  world = await buildTapinShapedWorld()
  const out = await dryRunDec27(world)
  expect(out.refused).toBeNull()
  report = out.report!
}, 600_000)

describe('the Dec 27 payroll dry run on a Tapin-shaped world', () => {
  it('names Jan 15, 2027 as the pay day of the period that starts Sunday Dec 27', () => {
    expect(report.payOn).toBe(DEC27_EXPECTED_DATES.payOn)
  })

  it('pays a worker with two full accepted weeks 80 hours at her rate', () => {
    expect([row('Asha Menon').hours, row('Asha Menon').grossPay, row('Asha Menon').currency]).toEqual([80, 360_000, 'USD'])
  })

  it('pays a worker who took New Year’s Day off only the 72 hours he filed', () => {
    expect([row('Ben Carver').hours, row('Ben Carver').grossPay]).toEqual([72, 360_000])
  })

  it('holds a 46-hour week for a worker nobody has said is exempt, and pays the other week', () => {
    const chen = row('Chen Li')
    expect([chen.hours, chen.grossPay]).toEqual([40, 160_000])
    expect(chen.held.length).toBeGreaterThan(0)
  })

  it('leaves out a week that was filed and not accepted', () => {
    expect([row('Dana Ortiz').hours, row('Dana Ortiz').grossPay]).toEqual([40, 168_000])
  })

  it('totals the period in dollars only, never across currencies', () => {
    expect(report.grossByCurrency).toEqual({ USD: 1_048_000 })
    expect(report.totalHours).toBe(232)
  })

  it('writes nothing: no pay day marked, no activity row, no pay period, no draft', async () => {
    expect(report.wrote).toEqual([])
    expect(await prisma.automationLog.count({ where: { companyId: world.firmId, action: 'PAYROLL_RUN' } })).toBe(0)
  })

  it('can be run again on the same database and gives the same figures', async () => {
    const again = await dryRunDec27(await buildTapinShapedWorld())
    expect(again.report!.grossByCurrency).toEqual(report.grossByCurrency)
  })
})
