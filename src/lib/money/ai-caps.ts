/**
 * Daily and weekly AI usage maximums (decision 175, §13). Pure: no database,
 * no clock of its own. Counted in credits.
 *
 *   person   50 a day, 200 a week by default; the Owner sets it per person or role
 *   tenant   500 a day, a safety cap
 *   trial    25 a day, 100 a week while the firm is in its trial
 *   chain    one task chain stops at 64 credits until a person approves
 *
 * At a cap the action pauses with a plain sentence, never silently, and an
 * agent stops cleanly between steps. The Owner may lift a person's cap for
 * one day with one tap, ledgered. Days reset at midnight and weeks on Monday,
 * in the tenant's own time zone.
 */

export const CAP_DEFAULTS = {
  personDaily: 50,
  personWeekly: 200,
  tenantDaily: 500,
  trialDaily: 25,
  trialWeekly: 100,
  chainBreaker: 64,
  alertAtBp: 8000,
} as const

export interface CapLimits { daily: number; weekly: number }

/** The limits for one person: the Owner's setting for them, else for their role, else the default; the trial's when in trial. */
export function limitsFor(i: { inTrial: boolean; personSetting?: CapLimits | null; roleSetting?: CapLimits | null }): CapLimits {
  if (i.inTrial) return { daily: CAP_DEFAULTS.trialDaily, weekly: CAP_DEFAULTS.trialWeekly }
  return i.personSetting ?? i.roleSetting ?? { daily: CAP_DEFAULTS.personDaily, weekly: CAP_DEFAULTS.personWeekly }
}

/** The tenant-local day (YYYY-MM-DD) and its Monday, for a moment and an IANA time zone. */
export function localDay(at: Date, timeZone: string): { day: string; weekStart: string } {
  let tz = timeZone
  try { new Intl.DateTimeFormat('en-US', { timeZone: tz }) } catch { tz = 'UTC' }
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short' }).formatToParts(at)
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? ''
  const day = `${get('year')}-${get('month')}-${get('day')}`
  const dow = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(get('weekday'))
  const d = new Date(`${day}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() - Math.max(0, dow))
  return { day, weekStart: d.toISOString().slice(0, 10) }
}

export type CapReason = 'PERSON_DAY' | 'PERSON_WEEK' | 'TENANT_DAY' | 'CHAIN'

export const CAP_SAYS: Record<CapReason, string> = {
  PERSON_DAY: 'You have used today’s AI allowance, so this action is paused. It resets at midnight, or your Owner can lift it for today.',
  PERSON_WEEK: 'You have used this week’s AI allowance, so this action is paused. It resets on Monday, or your Owner can lift it for today.',
  TENANT_DAY: 'Your firm has used today’s AI allowance, so this action is paused. It resets at midnight.',
  CHAIN: 'This task has used 64 credits, so the agent stopped. A person can approve it to carry on.',
}

/**
 * Whether the next action may run. Used is what was already drawn today and
 * this week; `cost` is this action's credits. A one-day lift opens the
 * person's day and week for today; it never opens the tenant's safety cap.
 */
export function mayRun(i: {
  cost: number; limits: CapLimits; usedToday: number; usedThisWeek: number; tenantUsedToday: number
  liftedToday: boolean; chainSoFar?: number; chainApproved?: boolean
}): { ok: true } | { ok: false; reason: CapReason; says: string } {
  const stop = (reason: CapReason) => ({ ok: false as const, reason, says: CAP_SAYS[reason] })
  if (i.tenantUsedToday + i.cost > CAP_DEFAULTS.tenantDaily) return stop('TENANT_DAY')
  if (!i.chainApproved && (i.chainSoFar ?? 0) + i.cost > CAP_DEFAULTS.chainBreaker) return stop('CHAIN')
  if (!i.liftedToday) {
    if (i.usedToday + i.cost > i.limits.daily) return stop('PERSON_DAY')
    if (i.usedThisWeek + i.cost > i.limits.weekly) return stop('PERSON_WEEK')
  }
  return { ok: true }
}

/** A bar for a screen: used of limit, its share, and whether it has crossed 80%. */
export function bar(used: number, limit: number): { used: number; limit: number; shareBp: number; alert: boolean } {
  const shareBp = limit > 0 ? Math.min(10000, Math.round((used * 10000) / limit)) : 10000
  return { used, limit, shareBp, alert: shareBp >= CAP_DEFAULTS.alertAtBp }
}
