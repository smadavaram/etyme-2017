/**
 * The compliance watch agent (record 112, chain 6, "Keep it legal").
 *
 * Three jobs, each opening cards for a person and deciding nothing:
 *  1. Tenure against the client's limit, per person per client, from the
 *     one ledger every door reads (`standingAgainstLimit`, `bookedLimitDay`;
 *     a person's days at the client across every supplier, each day once).
 *     A card to the program manager, else the Owner, when a limit is 90, 60
 *     or 30 days away (the firm's own warning days; those are proposals) and
 *     when somebody is past it and still on site. The extension decision is
 *     a person's. Only a client that set a limit is watched, and only its
 *     own program's book is read.
 *  2. Notice postings: a person records a posted notice; the agent counts
 *     the required posting period (10 working days, proposed) and opens a
 *     card to HR when it ends, so a person takes the notice down and records
 *     the removal. The agent publishes and removes nothing.
 *     A notice a person entered a filing day for is also judged against it
 *     (dated after it, or over 30 days before it, both proposals): one card
 *     to HR, nothing changed.
 *  3. The public access file: for a petition with a filing day, the agent
 *     opens the tracker (due within 1 working day, proposed) and a card to
 *     HR; a person approves it. It approves and publishes nothing.
 * Rules regulatory has not confirmed with a source warn and never block;
 * none of these blocks. Same on Drafts only and On: nothing is sent.
 */

import { prisma } from '@/lib/db'
import { dayAround } from '@/lib/decision-queue'
import { endClientFilter } from '@/lib/resolve-end-client'
import { byOnePerson, onePersonAt } from '@/lib/same-person'
import { ruleSetFor } from '@/lib/twin/rule-set'
import { daysOffFor } from '@/lib/days-off'
import { loadCompanyHolidays } from '@/lib/holidays'
import { bookedLimitDay, linesCounted, standingAgainstLimit } from '@/lib/tenure-days'
import { registerAgent, type AgentContext } from './runner'
import { registerPlan } from './plans'
import { openOnce, ownerOf, cardOutcome } from './open-once'
import { runSkill } from '@/lib/skills/runner'
import {
  accessFileReadyBy, accessFileWords, crossedWarning, daysFromTo, dayStart, noticeEndsOn, noticePeriodOver, noticeTiming, noticeTimingWords, noticeWords, tenureWords,
} from './checklist-rules'

export const COMPLIANCE_WATCH_AGENT = 'compliance-watch'
export const COMPLIANCE_WATCH_RULES = 'compliance-watch-1'
/** The tenure card's own link is the placement, a record the record view opens. */
export const TENURE_RECORD = 'SellContract'
export const NOTICE_RECORD = 'NoticePosting'
export const ACCESS_FILE_RECORD = 'PublicAccessFile'
/** The kinds of card this agent opens through the card skill; each names the record its card is about. */
export const NOTICE_TIMING_KIND = 'NoticeTiming'
export const ACCESS_FILE_KIND = 'AccessFile'

// The skills this agent runs (record 123), registered where the agent is defined so every door that runs it holds the plan.
registerPlan({ agentKey: COMPLIANCE_WATCH_AGENT, skills: ['tenure.watch', 'notice.clock', 'access-file.track', 'card.open'], outputSkill: 'tenure.watch' })

export interface TenureWarning {
  personId: string
  person: string
  client: string
  capMonths: number
  limitDay: Date
  daysLeft: number
  /** The placement the card is tied to: the one the person is on now. */
  placementId: string
}

/**
 * Who is at one of the client's warning days, or past its limit and still on
 * site, from the one ledger every door reads. The agent opens its cards from
 * this and its checker reads it again. Only a client that set a limit is
 * watched; with none, nobody is.
 */
export async function tenureWarnings(companyId: string, now: Date): Promise<TenureWarning[]> {
  const rules = await prisma.governanceRule.findMany({
    where: { policy: { companyId, isActive: true }, ruleType: { in: ['TENURE_CAP', 'BREAK_IN_SERVICE'] }, isActive: true },
    orderBy: { id: 'asc' },
  })
  const cap = rules.find((r) => r.ruleType === 'TENURE_CAP')
  const capMonths = cap ? Number((cap.parameters as { maxMonths?: unknown }).maxMonths) : NaN
  // No limit set by this client, nothing to watch: a supplier never reads another firm's days.
  if (!Number.isFinite(capMonths) || capMonths <= 0) return []
  const breakRule = rules.find((r) => r.ruleType === 'BREAK_IN_SERVICE')
  const breakDays = breakRule ? Number((breakRule.parameters as { breakDays?: unknown }).breakDays) : null
  const warnAt = (await ruleSetFor(companyId)).tenureWarnAtDays
  const widest = Math.max(0, ...warnAt) || null

  const lines = await prisma.sellContract.findMany({
    where: { ...endClientFilter(companyId), state: { in: ['IN_PROGRESS', 'ENDED', 'PAUSED'] } },
    select: { id: true, personId: true, startDate: true, endDate: true, state: true, person: { select: { name: true } } },
    orderBy: { id: 'asc' },
  })
  const client = (await prisma.company.findUnique({ where: { id: companyId }, select: { name: true } }))?.name ?? 'the client'
  // By person, not by record: two records this client confirmed as one
  // person (lib/same-person) are watched once, across all their lines.
  const byPerson = byOnePerson(lines, await onePersonAt(companyId))

  const out: TenureWarning[] = []
  for (const [personId, own] of byPerson) {
    if (!own.some((l) => l.state !== 'ENDED')) continue
    const standing = standingAgainstLimit(own.map((l) => ({ startDate: l.startDate, endDate: l.endDate, live: l.state !== 'ENDED' })), { capMonths, breakDays, warnWithinDays: widest }, now)
    const counted = linesCounted(own, standing).map((l) => ({
      startDate: l.startDate,
      endDate: l.state === 'ENDED' ? new Date(Math.min((l.endDate ?? now).getTime(), now.getTime())) : l.endDate,
    }))
    const limitDay = bookedLimitDay(counted, { capMonths, breakDays }, now)
    if (!limitDay) continue
    const daysLeft = daysFromTo(now, limitDay)
    const step = daysLeft < 0 ? 0 : crossedWarning(daysLeft, warnAt)
    if (step === null) continue
    // The card is tied to the placement the person is on now (a contract the record view opens), one open card each.
    const placement = own.filter((l) => l.state !== 'ENDED').sort((a, b) => (b.endDate?.getTime() ?? Infinity) - (a.endDate?.getTime() ?? Infinity))[0]
    out.push({ personId, person: own[0].person.name, client, capMonths, limitDay, daysLeft, placementId: placement.id })
  }
  return out
}

async function tenureStep(ctx: AgentContext): Promise<void> {
  const { companyId, now } = ctx
  const warnings = await tenureWarnings(companyId, now)
  if (warnings.length === 0) return
  const owner = await ownerOf(ctx, ['Program Manager'])
  for (const t of warnings) {
    const words = tenureWords({ person: t.person, client: t.client, capMonths: t.capMonths, limitDay: t.limitDay, daysLeft: t.daysLeft })
    // One card per person, per limit day, per warning crossed.
    if (!(await ctx.mayAct())) return
    await runSkill(ctx, 'tenure.watch', { recordType: 'Person', recordId: t.personId, unitsPlanned: 1 }, async () => {
      const r = await openOnce(ctx, owner, { recordType: TENURE_RECORD, recordId: t.placementId }, words, [{ recordType: 'Person', recordId: t.personId }])
      if (r === 'OPENED') await ctx.act({ recordType: 'Person', recordId: t.personId, action: 'TENURE_WARNING_OPENED', summary: `${words.question} A decision is open. Nothing was changed.` })
      return cardOutcome(r)
    })
  }
}

async function noticeStep(ctx: AgentContext, daysOff: number[], holidays: Set<string>): Promise<void> {
  const { companyId, now } = ctx
  const open = await prisma.noticePosting.findMany({ where: { companyId, takenDownOn: null }, orderBy: { postedOn: 'asc' }, take: 500 })
  if (open.length === 0) return
  const owner = await ownerOf(ctx, ['HR'])
  const sites = await prisma.companyLocation.findMany({ where: { id: { in: [...new Set(open.map((n) => n.locationId))] } }, select: { id: true, name: true } })
  for (const n of open) {
    const endsOn = noticeEndsOn(n.postedOn, daysOff, holidays)
    if (!noticePeriodOver(endsOn, dayAround(now).from)) continue
    const site = sites.find((s) => s.id === n.locationId)?.name ?? 'the site'
    const words = noticeWords({ kind: n.kind, site, postedOn: n.postedOn, endsOn })
    if (!(await ctx.mayAct())) return
    await runSkill(ctx, 'notice.clock', { recordType: NOTICE_RECORD, recordId: n.id, unitsPlanned: 1 }, async () => {
      const r = await openOnce(ctx, owner, { recordType: NOTICE_RECORD, recordId: n.id }, words, [])
      if (r === 'OPENED') await ctx.act({ recordType: NOTICE_RECORD, recordId: n.id, action: 'NOTICE_PERIOD_ENDED', summary: `${words.question} A decision is open. Nothing was taken down.` })
      return cardOutcome(r)
    })
  }
}

/**
 * A notice with a filing day a person entered is judged against it: dated
 * after it, or more than the proposed lead before it, opens one card to HR
 * (else the Owner). Closed notices count. Its own link, so it is never the
 * same card as the period-ended one. Nothing is posted, removed or changed.
 */
async function noticeTimingStep(ctx: AgentContext): Promise<void> {
  const { companyId } = ctx
  const dated = await prisma.noticePosting.findMany({ where: { companyId, measuredFromOn: { not: null } }, orderBy: { id: 'asc' }, take: 500 })
  const off = dated.filter((n) => noticeTiming(n.postedOn, n.measuredFromOn) !== null && noticeTiming(n.postedOn, n.measuredFromOn) !== 'ON_TIME')
  if (off.length === 0) return
  const owner = await ownerOf(ctx, ['HR', 'Compliance Officer'])
  const sites = await prisma.companyLocation.findMany({ where: { id: { in: [...new Set(off.map((n) => n.locationId))] } }, select: { id: true, name: true } })
  for (const n of off) {
    const timing = noticeTiming(n.postedOn, n.measuredFromOn) as 'LATE' | 'TOO_EARLY'
    const words = noticeTimingWords({ kind: n.kind, site: sites.find((s) => s.id === n.locationId)?.name ?? 'the site', postedOn: n.postedOn, measuredFromOn: n.measuredFromOn!, timing })
    if (!(await ctx.mayAct())) return
    await runSkill(ctx, 'card.open', { recordType: NOTICE_TIMING_KIND, recordId: `${n.id}:timing`, unitsPlanned: 1 }, async () => {
      const r = await openOnce(ctx, owner, { recordType: NOTICE_RECORD, recordId: `${n.id}:timing` }, words, [{ recordType: NOTICE_RECORD, recordId: n.id }])
      if (r === 'OPENED') await ctx.act({ recordType: NOTICE_RECORD, recordId: n.id, action: 'NOTICE_TIMING_FLAGGED', summary: `${words.question} A decision is open. Nothing was posted, removed or changed.` })
      return cardOutcome(r)
    })
  }
}

async function accessFileStep(ctx: AgentContext, daysOff: number[], holidays: Set<string>): Promise<void> {
  const { companyId, now } = ctx
  const today = dayAround(now).from
  const filed = await prisma.petition.findMany({ where: { companyId, filedOn: { not: null } }, include: { accessFiles: true }, orderBy: { id: 'asc' }, take: 500 })
  if (filed.length === 0) return
  const owner = await ownerOf(ctx, ['HR'])
  const people = await prisma.person.findMany({ where: { id: { in: [...new Set(filed.map((p) => p.personId))] } }, select: { id: true, name: true } })
  for (const p of filed) {
    const person = people.find((x) => x.id === p.personId)?.name ?? 'the person'
    let file = p.accessFiles[0]
    if (!file) {
      if (!(await ctx.mayAct())) return
      file = (await runSkill(ctx, 'access-file.track', { recordType: 'Petition', recordId: p.id, unitsPlanned: 1 }, async () => {
        const made = await prisma.publicAccessFile.create({ data: { companyId, petitionId: p.id, readyBy: accessFileReadyBy(p.filedOn!, daysOff, holidays) } })
        await ctx.act({ recordType: ACCESS_FILE_RECORD, recordId: made.id, action: 'ACCESS_FILE_TRACKED', summary: `Started tracking the public access file for ${person}’s petition. It is due ${made.readyBy.toISOString().slice(0, 10)}. A person approves it.` })
        return { result: made }
      })).result
    }
    if (file.approvedById) continue
    const words = accessFileWords({ person, readyBy: file.readyBy, today })
    // Once when it is due, and once more if it passes its day unapproved: two links, so the second is its own card.
    const late = dayStart(now).getTime() > file.readyBy.getTime()
    if (!(await ctx.mayAct())) return
    const tracked = file
    await runSkill(ctx, 'card.open', { recordType: ACCESS_FILE_KIND, recordId: late ? `${tracked.id}:overdue` : tracked.id, unitsPlanned: 1 }, async () => {
      const r = await openOnce(ctx, owner, { recordType: ACCESS_FILE_RECORD, recordId: late ? `${tracked.id}:overdue` : tracked.id }, words, late ? [{ recordType: ACCESS_FILE_RECORD, recordId: tracked.id }] : [{ recordType: 'Petition', recordId: p.id }])
      if (r === 'OPENED') await ctx.act({ recordType: ACCESS_FILE_RECORD, recordId: tracked.id, action: 'ACCESS_FILE_CARD_OPENED', summary: `${words.question} A decision is open. Nothing was approved or published.` })
      return cardOutcome(r)
    })
  }
}

export async function complianceWatchStep(ctx: AgentContext): Promise<void> {
  const year = dayStart(ctx.now).getUTCFullYear()
  const daysOff = await daysOffFor(ctx.companyId)
  const holidays = await loadCompanyHolidays(ctx.companyId, year - 1, year + 1)
  await tenureStep(ctx)
  await noticeStep(ctx, daysOff, holidays)
  await noticeTimingStep(ctx)
  await accessFileStep(ctx, daysOff, holidays)
}

export function registerComplianceWatch(): void {
  registerAgent(COMPLIANCE_WATCH_AGENT, { ruleVersion: COMPLIANCE_WATCH_RULES, step: complianceWatchStep })
}
