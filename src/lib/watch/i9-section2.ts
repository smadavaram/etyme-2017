/**
 * Decision 207 (amendment): the nightly watch over I-9 Section 2.
 *
 * - Ahead of the due day, a nudge to the employer's HR so Section 2 is done
 *   early. A nudge never moves the deadline: the due day is always three
 *   business days after the start date (`section2DueBy`).
 * - Once the due day has passed with no Section 2, a hard block (the start
 *   rule already refuses) and one decision-queue card for the seat that
 *   records the I-9, opened once per placement.
 */

import { prisma } from '@/lib/db'
import type { Finding } from '@/lib/watch'
import { formatDay } from '@/lib/format-date'
import { firmSeats, seatAtFirm, openDecision } from '@/lib/decision-items'
import { OWNER_ROLE } from '@/lib/owner-rules'
import { hasPermission } from '@/lib/permissions'
import { section2DueBy, nudgesFor, startWaitsOn } from '@/app/api/contracts/[id]/activate/start-waits-on'
import { factsFrom, type FactsRow } from '@/app/api/contracts/[id]/activate/start-facts'

const DAY = 86_400_000
const utcDay = (d: Date) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())

export interface WatchedStart {
  contractId: string
  companyId: string
  personId: string
  personName: string
  startDate: Date
  i9Rows: FactsRow[]
}

/** The record the card points at, so it is opened once per placement. */
export const SECTION2_CARD_RECORD = 'SellContract'
export const SECTION2_CARD_PREFIX = 'I-9 Section 2 late:'

/** Pure: the nudges due today and the lapses, one finding each. */
export function section2Findings(rows: WatchedStart[], now: Date): Finding[] {
  const out: Finding[] = []
  for (const r of rows) {
    const facts = factsFrom({
      personName: r.personName, startDate: r.startDate, today: now, rows: r.i9Rows,
      mode: 'NOT_REQUIRED', requiredQualification: null, companyMinimum: 0, jobMinimum: 0,
    })
    if (facts.i9.section2On) continue
    const due = section2DueBy(r.startDate)
    const days = Math.round((utcDay(due) - utcDay(now)) / DAY)
    const base = { companyId: r.companyId, subjectType: 'SELL_CONTRACT', subjectId: r.contractId, action: 'NOTIFY_ONLY' as const, daysUntil: days }
    const lapse = startWaitsOn(facts).card
    if (lapse) {
      out.push({ ...base, kind: 'I9_SECTION_2_LAPSED', urgency: 'BLOCKING', headline: lapse.says, detail: `${r.personName} cannot work until Section 2 is recorded.` })
      continue
    }
    const nudge = nudgesFor(facts).find((n) => utcDay(n.nudgeOn) === utcDay(now))
    if (nudge) {
      out.push({
        ...base, kind: 'I9_SECTION_2_DUE', urgency: 'SOON',
        headline: `${r.personName}: I-9 Section 2 is due ${formatDay(nudge.dueBy)}`,
        detail: `Record Section 2 before ${formatDay(nudge.dueBy)}. After that day ${r.personName} cannot work.`,
      })
    }
  }
  return out
}

/** Placements started in the last month, with their person's I-9 rows. */
async function startsToWatch(now: Date): Promise<WatchedStart[]> {
  const lines = await prisma.sellContract.findMany({
    where: { state: 'IN_PROGRESS', startDate: { gte: new Date(now.getTime() - 30 * DAY), lte: now } },
    select: { id: true, companyId: true, personId: true, startDate: true, person: { select: { name: true } } },
  })
  if (lines.length === 0) return []
  const rows = await prisma.verification.findMany({
    where: { personId: { in: [...new Set(lines.map((l) => l.personId))] }, type: 'I9_EVERIFY' },
    select: {
      personId: true, type: true, status: true, provider: true, referenceId: true, result: true, issuedAt: true, verifiedAt: true, createdAt: true,
      section1CompletedAt: true, section2CompletedAt: true, hrDecision: true, verifiedYears: true, claimedYears: true,
    },
  })
  return lines.map((l) => ({
    contractId: l.id, companyId: l.companyId, personId: l.personId, personName: l.person.name, startDate: l.startDate,
    i9Rows: rows.filter((v) => v.personId === l.personId),
  }))
}

/** The seat that records the I-9 at the employer, else its Owner. */
async function cardOwner(companyId: string, now: Date): Promise<string | null> {
  const seats = await firmSeats(companyId)
  const working = seats.filter((s) => seatAtFirm(s, seats, now) !== null)
  return (working.find((s) => hasPermission(s.rolePermissions, 'consultants.write')) ?? working.find((s) => s.roleName === OWNER_ROLE))?.personId ?? null
}

/** The nightly look: findings for the report, and one card per lapse (not on a dry run). */
export async function lookAtI9Section2(now: Date, dry = false): Promise<{ findings: Finding[]; couldNotOpen: string[] }> {
  const findings = section2Findings(await startsToWatch(now), now)
  const couldNotOpen: string[] = []
  if (dry) return { findings, couldNotOpen }
  for (const f of findings.filter((x) => x.kind === 'I9_SECTION_2_LAPSED')) {
    const link = { recordType: SECTION2_CARD_RECORD, recordId: f.subjectId }
    const asked = await prisma.decisionItem.count({ where: { companyId: f.companyId, question: { startsWith: SECTION2_CARD_PREFIX }, proofLinks: { array_contains: [link] } } })
    if (asked > 0) continue
    const owner = await cardOwner(f.companyId, now)
    if (!owner) { couldNotOpen.push(`${f.headline} — nobody at the firm records the I-9 or owns it.`); continue }
    await openDecision({
      companyId: f.companyId, personId: owner, heldAs: 'the nightly watch', ownerPersonId: owner, openedOn: now,
      question: `${SECTION2_CARD_PREFIX} ${f.headline}`, proof: f.detail, proofLinks: [link],
    }).catch((e: Error) => { couldNotOpen.push(`${f.headline} — ${e.message}`) })
  }
  return { findings, couldNotOpen }
}
