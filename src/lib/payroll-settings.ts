/**
 * The company's payroll: how often pay is run, when it is worked out and
 * when it is paid. One door for reading and writing all of it.
 *
 * The founder, 2026-10-07: "Give choice to businesses when they want to
 * configure payroll." The pack's rhythm is the default — every other
 * week, worked out the Wednesday and paid the Friday after the period's
 * Saturday — and a company may change it.
 *
 * The arithmetic is lib/pay-dates, which imports nothing so the settings
 * screen can preview with it. This file adds the row: the defaults where
 * a company said nothing, and who changed it and when. Money's cycle
 * generator reads a company's answers here (`paySettingsFor`) and its
 * dates from `payDatesFor`.
 *
 * Who must be paid how often is a law in some US states. The screen says
 * so as a fact beside the choice; turning it into a rule per state is
 * etyme-regulatory's, not this door's.
 */

import { prisma } from '@/lib/db'
import {
  checkPaySettings, rhythmFrom,
  firstDayChangedSays, firstDayRefusedSays, askedFirstDay, FIRST_DAY_CHANGED_REASON,
  type PayChanges, type PayRhythm, type PayPeriodOn, type DayOffRule,
} from '@/lib/pay-dates'
import { companyPayPeriods, companyDayOffRule } from '@/lib/money/company-pay-periods'
import { storedPeriods } from '@/lib/money/stored-pay-periods-db'
import { periodFor } from '@/lib/money/stored-pay-periods'

export {
  DEFAULT_PAY_RHYTHM,
  PAY_PERIODS,
  PAY_PERIOD_WORDS,
  PAY_BEFORE_WORKED_OUT,
  DAY_OF_MONTH_RANGE,
  STATE_PAY_NOTE,
  MEANS_MONTH_END,
  MAX_OFFSET_DAYS,
  checkPaySettings,
  rhythmFrom,
  payDatesFor,
  payDatesInMonth,
  payPeriodHolding,
  PAY_CHANGE_FIELDS,
  payrollBody,
  checkFirstPeriodStart,
  firstPeriodSays,
  notASundaySays,
  FIRST_PERIOD_LABEL,
  FIRST_PERIOD_HELP,
  FIRST_PERIOD_UNSET,
  FIRST_PERIOD_WHO,
  firstDayChangedSays,
  firstDayRefusedSays,
  firstDayChangeWarning,
  asksBeforeFirstDayChange,
  FIRST_DAY_CHANGED_REASON,
} from '@/lib/pay-dates'
export type { PayPeriod, PayRhythm, PayChanges, PayCheck, PayDates, PayPeriodOn, DayOffRule } from '@/lib/pay-dates'

export interface PaySettings extends PayRhythm {
  /** When somebody last answered. Null: nobody has, and the defaults stand. */
  setAt: Date | null
  setById: string | null
}

const SELECT = {
  payPeriod: true,
  payCalcOffsetDays: true,
  payDayOffsetDays: true,
  payDaysOfMonth: true,
  payCalcDaysBefore: true,
  payFirstPeriodStart: true,
  paySettingsSetAt: true,
  paySettingsSetById: true,
} as const

/** What a company row holds, with who set it. */
export function paySettingsFrom(row: {
  payPeriod?: string | null
  payCalcOffsetDays?: number | null
  payDayOffsetDays?: number | null
  payDaysOfMonth?: number[] | null
  payCalcDaysBefore?: number | null
  payFirstPeriodStart?: Date | string | null
  paySettingsSetAt?: Date | null
  paySettingsSetById?: string | null
} | null | undefined): PaySettings {
  return {
    ...rhythmFrom(row),
    setAt: row?.paySettingsSetAt ?? null,
    setById: row?.paySettingsSetById ?? null,
  }
}

/** Everything this company answered about its payroll, or the defaults. */
export async function paySettingsFor(companyId: string): Promise<PaySettings> {
  const row = await prisma.company.findUnique({ where: { id: companyId }, select: SELECT })
  return paySettingsFrom(row)
}

/**
 * Change the answers, recording who and when. Refuses in a sentence, and
 * writes nothing on a refusal.
 *
 * A first day that moves writes one row on the activity log, in the same
 * transaction, with the old day and the new day and who changed it: pay
 * dates are money, and the company row keeps only the last setter.
 */
export async function setPaySettings(
  companyId: string,
  by: { id: string; name: string },
  changes: PayChanges,
): Promise<{ ok: true; settings: PaySettings; changed: string[] } | { ok: false; field: string; message: string }> {
  const byId = by.id
  const current = await paySettingsFor(companyId)
  const check = checkPaySettings(changes, current)
  if (!check.ok) return check
  if (check.changed.length === 0) return { ok: false, field: '', message: 'Nothing to change.' }
  const r = check.rhythm
  const from = current.payFirstPeriodStart ?? null
  const to = r.payFirstPeriodStart ?? null
  return prisma.$transaction(async (tx) => {
    if (from !== to) {
      await tx.automationLog.create({
        data: {
          companyId,
          action: 'PAY_FIRST_DAY_CHANGED',
          summary: firstDayChangedSays(by.name, from, to),
          reason: FIRST_DAY_CHANGED_REASON,
          payload: { from, to, by: byId },
          // Setting the old day again in Settings puts every period back.
          reversible: true,
        },
      })
    }
    const row = await tx.company.update({
      where: { id: companyId },
      data: {
        payPeriod: r.payPeriod,
        payCalcOffsetDays: r.payCalcOffsetDays,
        payDayOffsetDays: r.payDayOffsetDays,
        payDaysOfMonth: r.payDaysOfMonth,
        payCalcDaysBefore: r.payCalcDaysBefore,
        // A calendar day, written as its own midnight UTC so no zone moves it.
        payFirstPeriodStart: r.payFirstPeriodStart ? new Date(`${r.payFirstPeriodStart}T00:00:00.000Z`) : null,
        paySettingsSetAt: new Date(),
        paySettingsSetById: byId,
      },
      select: SELECT,
    })
    return { ok: true as const, settings: paySettingsFrom(row), changed: check.changed }
  })
}

/**
 * A change of the first day asked for by a seat that may not change
 * payroll: one row on the activity log, with the day as it stands and the
 * day asked for, written before the refusal is sent. Nothing else asked
 * for is recorded here, and nothing is changed. Never throws: a row that
 * cannot be written does not turn a refusal into a failure.
 */
export async function recordFirstDayRefused(
  companyId: string,
  by: { id: string; name: string },
  asked: unknown,
  refusal: string,
): Promise<boolean> {
  if (asked === undefined) return false
  try {
    const from = (await paySettingsFor(companyId)).payFirstPeriodStart ?? null
    const to = askedFirstDay(asked)
    if (from === to) return false
    await prisma.automationLog.create({
      data: {
        companyId,
        action: 'PAY_FIRST_DAY_CHANGE_REFUSED',
        summary: firstDayRefusedSays(by.name, from, to),
        reason: refusal,
        payload: { from, asked: to, by: by.id },
        // Nothing happened, so there is nothing to put back.
        reversible: false,
      },
    })
    return true
  } catch (e) {
    console.error('[payroll-settings] a refused change of the first pay day was not logged', e)
    return false
  }
}

/** Whether this company has run payroll at all: a calculate or a pay run on the log. */
export async function hasRunPayroll(companyId: string): Promise<boolean> {
  return (await prisma.automationLog.count({ where: { companyId, action: 'PAYROLL_RUN' } })) > 0
}

/**
 * The pay period this company's day falls in, on any of the four schedules
 * (weekly, every two weeks, twice a month, once a month), with its work-out
 * day and pay day moved off a day nobody works by the company's own rule.
 *
 * A thin call to the one door the Payroll page reads (`companyPayPeriods`
 * with `periodFor`): the written period where there is one, so a holiday
 * added later moves no pay day already written (decision 92); else the
 * arithmetic. Null where the company has not said its first Sunday (weekly
 * or two-week) or has not answered its monthly schedule in Settings.
 */
export async function payPeriodAt(companyId: string, day: Date | string): Promise<PayPeriodOn | null> {
  const own = await companyPayPeriods(companyId)
  if (!own.byPeriod) return null
  return periodFor(day, await storedPeriods(companyId), own.rhythm, own.rule)
}

/**
 * The company's own rule for a pay date on a day nobody works, for the
 * years given, and its name. The same rule the Payroll page reads
 * (`companyDayOffRule` in lib/money/company-pay-periods), handed to the
 * settings screen so it can say a typed Sunday's first period and its pay
 * day before Save.
 */
export async function dayOffRuleFor(
  companyId: string,
  fromYear: number,
  toYear: number
): Promise<{ companyName: string; rule: { holidays: string[]; direction: DayOffRule['direction']; daysOff?: readonly number[] } }> {
  const { companyName, rule } = await companyDayOffRule(companyId, fromYear, toYear)
  return {
    companyName,
    rule: { holidays: [...(rule.holidays ?? [])].sort(), direction: rule.direction, ...(rule.daysOff ? { daysOff: rule.daysOff } : {}) },
  }
}
