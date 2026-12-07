/**
 * The AI caps against the record (decision 175, §13). Reads what a person
 * and the firm drew today and this week (tenant-local days, weeks from
 * Monday), the Owner's settings and one-day lifts, and answers whether the
 * next action may run. Writes only the Owner's settings and lifts, ledgered.
 */

import type { PrismaClient } from '@prisma/client'
import { prisma as defaultDb } from '@/lib/db'
import { emit } from '@/lib/events'
import { ACTION_CREDITS, freeUntil, type ActionClass } from './pricing-flow'
import { bar, CAP_DEFAULTS, limitsFor, localDay, mayRun, type CapLimits } from './ai-caps'

type Db = PrismaClient
const DAY_MS = 86_400_000

/** The firm's time zone: its first site's, else UTC (a firm keeps no time zone of its own; its sites do). */
async function tenantTz(companyId: string, db: Db): Promise<string> {
  const site = await db.companyLocation.findFirst({ where: { companyId, timeZone: { not: null } }, orderBy: { id: 'asc' }, select: { timeZone: true } })
  return site?.timeZone || 'UTC'
}

/** Whether the firm is in its trial: inside its free days with no package bought. */
export async function inTrial(companyId: string, now: Date, db: Db = defaultDb): Promise<boolean> {
  const c = await db.company.findUnique({ where: { id: companyId }, select: { activatedAt: true, createdAt: true } })
  if (!c) return false
  if (now.getTime() >= freeUntil(c.activatedAt ?? c.createdAt).getTime()) return false
  const bought = await db.creditLedgerEntry.count({ where: { tenantCompanyId: companyId, kind: 'PACKAGE' } })
  return bought === 0
}

/** Credits drawn today and this week, by person and for the whole firm, in the firm's own time zone. */
export async function usageNow(companyId: string, now: Date, db: Db = defaultDb) {
  const tz = await tenantTz(companyId, db)
  const { day, weekStart } = localDay(now, tz)
  const draws = await db.creditLedgerEntry.findMany({
    where: { tenantCompanyId: companyId, kind: 'DRAW', createdAt: { gte: new Date(now.getTime() - 8 * DAY_MS) } },
    select: { credits: true, actorPersonId: true, createdAt: true },
  })
  const person = new Map<string, { today: number; week: number }>()
  let tenantToday = 0
  for (const d of draws) {
    const used = -(d.credits ?? 0)
    if (used <= 0) continue
    const at = localDay(d.createdAt, tz)
    const today = at.day === day
    const week = at.day >= weekStart && at.day <= day
    if (today) tenantToday += used
    if (!d.actorPersonId) continue
    const p = person.get(d.actorPersonId) ?? { today: 0, week: 0 }
    if (today) p.today += used
    if (week) p.week += used
    person.set(d.actorPersonId, p)
  }
  return { tz, day, weekStart, tenantToday, person }
}

/** The Owner's limits for a person: their own setting, else their role's, else the default; the trial's in trial. */
export async function limitsOf(companyId: string, personId: string, trial: boolean, db: Db = defaultDb): Promise<CapLimits> {
  if (trial) return limitsFor({ inTrial: true })
  const own = await db.aiCapSetting.findFirst({ where: { tenantCompanyId: companyId, personId }, orderBy: { setAt: 'desc' } })
  let role: CapLimits | null = null
  if (!own) {
    const ctx = await db.context.findFirst({ where: { companyId, personId, revokedAt: null }, select: { role: { select: { name: true } } } })
    const roleKey = ctx?.role?.name ?? null
    const r = roleKey ? await db.aiCapSetting.findFirst({ where: { tenantCompanyId: companyId, roleKey }, orderBy: { setAt: 'desc' } }) : null
    role = r ? { daily: r.dailyCredits, weekly: r.weeklyCredits } : null
  }
  return limitsFor({ inTrial: false, personSetting: own ? { daily: own.dailyCredits, weekly: own.weeklyCredits } : null, roleSetting: role })
}

/**
 * Whether the next AI action of this class may run for this person now. A
 * firm's own key draws nothing and is never capped. The 64-credit breaker
 * applies to one task chain the caller counts.
 */
export async function capGate(
  i: { companyId: string; personId: string | null; actionClass: ActionClass; ownKey?: boolean; chainSoFar?: number; chainApproved?: boolean; now?: Date },
  db: Db = defaultDb,
) {
  if (i.ownKey) return { ok: true as const }
  const now = i.now ?? new Date()
  const u = await usageNow(i.companyId, now, db)
  const trial = await inTrial(i.companyId, now, db)
  const limits = i.personId ? await limitsOf(i.companyId, i.personId, trial, db) : limitsFor({ inTrial: trial })
  const mine = (i.personId && u.person.get(i.personId)) || { today: 0, week: 0 }
  const lifted = i.personId
    ? (await db.aiCapLift.findUnique({ where: { tenantCompanyId_personId_day: { tenantCompanyId: i.companyId, personId: i.personId, day: u.day } } })) !== null
    : false
  return mayRun({
    cost: ACTION_CREDITS[i.actionClass], limits, usedToday: mine.today, usedThisWeek: mine.week, tenantUsedToday: u.tenantToday,
    liftedToday: lifted, chainSoFar: i.chainSoFar, chainApproved: i.chainApproved,
  })
}

/** The Owner sets a cap for one person or one role, ledgered. */
export async function setCap(i: { companyId: string; byPersonId: string; personId?: string | null; roleKey?: string | null; daily: unknown; weekly: unknown }, db: Db = defaultDb) {
  const ok = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= 100_000
  if (!ok(i.daily) || !ok(i.weekly)) return { ok: false as const, says: 'A cap is a whole number of credits.' }
  if (i.daily > i.weekly) return { ok: false as const, says: 'A day’s cap cannot be more than the week’s.' }
  if (!i.personId === !i.roleKey) return { ok: false as const, says: 'Set a cap for one person or one role.' }
  const row = await db.aiCapSetting.create({ data: { tenantCompanyId: i.companyId, personId: i.personId ?? null, roleKey: i.roleKey ?? null, dailyCredits: i.daily, weeklyCredits: i.weekly, setByPersonId: i.byPersonId } })
  void emit({ type: 'billing.ai_cap_set', companyId: i.companyId, subjectType: 'AiCapSetting', subjectId: row.id, actorPersonId: i.byPersonId, payload: { personId: i.personId ?? null, roleKey: i.roleKey ?? null, daily: i.daily, weekly: i.weekly } })
  return { ok: true as const, row }
}

/** The Owner lifts a person's cap for today, one tap, ledgered. A second tap the same day changes nothing. */
export async function liftToday(i: { companyId: string; personId: string; byPersonId: string; now?: Date }, db: Db = defaultDb) {
  const now = i.now ?? new Date()
  const { day } = localDay(now, await tenantTz(i.companyId, db))
  const key = { tenantCompanyId_personId_day: { tenantCompanyId: i.companyId, personId: i.personId, day } }
  const found = await db.aiCapLift.findUnique({ where: key })
  if (found) return { ok: true as const, already: true, day }
  const row = await db.aiCapLift.create({ data: { tenantCompanyId: i.companyId, personId: i.personId, day, byPersonId: i.byPersonId, at: now } })
  void emit({ type: 'billing.ai_cap_lifted', companyId: i.companyId, subjectType: 'AiCapLift', subjectId: row.id, actorPersonId: i.byPersonId, payload: { personId: i.personId, day } })
  return { ok: true as const, already: false, day }
}

/** The bars for the usage page: each person's day and week against their limits, and the firm's day. */
export async function capView(companyId: string, now: Date = new Date(), db: Db = defaultDb) {
  const u = await usageNow(companyId, now, db)
  const trial = await inTrial(companyId, now, db)
  const people = await db.context.findMany({ where: { companyId, revokedAt: null, type: { notIn: ['CONSULTANT', 'CLIENT_CONTACT'] } }, select: { personId: true, person: { select: { name: true } } } })
  const lifts = await db.aiCapLift.findMany({ where: { tenantCompanyId: companyId, day: u.day }, select: { personId: true } })
  const lifted = new Set(lifts.map((l) => l.personId))
  const rows = []
  for (const p of people) {
    const limits = await limitsOf(companyId, p.personId, trial, db)
    const used = u.person.get(p.personId) ?? { today: 0, week: 0 }
    rows.push({ personId: p.personId, name: p.person.name, day: bar(used.today, limits.daily), week: bar(used.week, limits.weekly), liftedToday: lifted.has(p.personId) })
  }
  return { trial, day: u.day, weekStart: u.weekStart, tz: u.tz, tenantDay: bar(u.tenantToday, CAP_DEFAULTS.tenantDaily), people: rows }
}
