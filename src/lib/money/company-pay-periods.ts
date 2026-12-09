/**
 * A company's pay rhythm and its rule for a pay day on a day nobody
 * works, read once so a screen can list many periods with one query.
 *
 * The one door for a company's pay dates: `payPeriodAt` and `dayOffRuleFor`
 * in lib/payroll-settings (the Settings screen) call this, so Settings and
 * the Payroll page read the same period and pay day: the rhythm through `rhythmFrom`, the direction and days off
 * through `policyFrom`, and the company's own holiday calendar through
 * `loadCompanyHolidays`. The arithmetic is lib/money/pay-periods, which
 * walks `payPeriodHolding`. A guard test holds every caller to this door.
 *
 * Only the company's own calendar is read. A contract's pay dates in
 * lib/contract-cycles also add the client's holidays: that is the
 * generator's, and a payroll period is the company's own.
 */

import { prisma } from '@/lib/db'
import { rhythmFrom, type DayOffRule, type PayRhythm } from '@/lib/pay-dates'
import { policyFrom } from '@/lib/cycle-shift'
import { loadCompanyHolidays } from '@/lib/holidays'
import { runsByOwnPeriods, isWeekShape } from '@/lib/money/pay-periods'

export interface CompanyPayPeriods {
  rhythm: PayRhythm
  rule: DayOffRule
  /** True where payroll runs by the company's own periods, any of the four schedules (`runsByOwnPeriods`), once the company has answered. */
  byPeriod: boolean
}

/**
 * The company's rhythm and day-off rule, with holidays for every year
 * from `fromYear` to `toYear`. Default: three years either side of today,
 * which holds every period a payroll page lists.
 */
export async function companyPayPeriods(
  companyId: string,
  years: { fromYear?: number; toYear?: number } = {},
): Promise<CompanyPayPeriods> {
  const row = await prisma.company.findUnique({
    where: { id: companyId },
    select: {
      payPeriod: true, payCalcOffsetDays: true, payDayOffsetDays: true, payDaysOfMonth: true,
      payCalcDaysBefore: true, payFirstPeriodStart: true, paySettingsSetAt: true,
      cycleShiftHours: true, cycleShiftPay: true, cycleShiftBill: true, daysOff: true,
    },
  })
  const rhythm = rhythmFrom(row)
  // Twice a month and once a month run by the company's own periods once
  // somebody answered in Settings, the same mark the cycle writer reads
  // (`chosenPayroll` in lib/contract-cycles): a pay day nobody chose never
  // replaces the pay days written on a line. A weekly or two-week company
  // has answered by setting its Sunday (review, 2026-12-09).
  const byPeriod = runsByOwnPeriods(rhythm) && (isWeekShape(rhythm) || Boolean(row?.paySettingsSetAt))
  if (!byPeriod) return { rhythm, rule: ruleFrom(row, undefined), byPeriod }
  const y = new Date().getUTCFullYear()
  const holidays = await loadCompanyHolidays(companyId, years.fromYear ?? y - 3, years.toYear ?? y + 3)
  return { rhythm, rule: ruleFrom(row, holidays), byPeriod }
}

type ShiftRow = Parameters<typeof policyFrom>[0]
/** The one place a company's day-off rule is assembled: its direction, its days off, and its holidays where read. */
function ruleFrom(row: ShiftRow, holidays: Iterable<string> | undefined): DayOffRule {
  const policy = policyFrom(row)
  return { ...(holidays ? { holidays } : {}), direction: policy.pay, daysOff: policy.daysOff }
}

/**
 * The company's day-off rule with its holidays for the years given, and its
 * name, for the Settings preview of a typed Sunday (the Tapin walk,
 * 2026-11-14). Built by the same `ruleFrom` the Payroll page's rule is.
 */
export async function companyDayOffRule(companyId: string, fromYear: number, toYear: number): Promise<{ companyName: string; rule: DayOffRule }> {
  const row = await prisma.company.findUnique({
    where: { id: companyId },
    select: { name: true, cycleShiftHours: true, cycleShiftPay: true, cycleShiftBill: true, daysOff: true },
  })
  const holidays = await loadCompanyHolidays(companyId, fromYear, toYear)
  return { companyName: row?.name ?? 'This company', rule: ruleFrom(row, holidays) }
}
