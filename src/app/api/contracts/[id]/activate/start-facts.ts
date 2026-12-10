/**
 * Decision 207: the facts `startWaitsOn` judges, read from the record for
 * one placement. Kept beside the route because a route file may export
 * only its handlers.
 *
 * - I-9: Section 1 and Section 2 dates from the person's I-9 row. A row
 *   recorded before the two dates existed, and examined (CLEAR or
 *   CONDITIONAL), reads as both sections done on the day it was verified:
 *   the whole form was examined then.
 * - Background check: the requirement's mode; the provider's verdict word
 *   for word (provider, reference, result); HR's own decision.
 * - Degree: asked only where the job names a qualification; verified means
 *   a DEGREE row a person or provider confirmed.
 * - Experience: the verified years on the newest verified EXPERIENCE row; claimed
 *   years open nothing. The minimum is the employer's (default 7), and the
 *   job may raise it.
 */

import { prisma } from '@/lib/db'
import { startWaitsOn, i9FormMayIssue, type StartFacts, type StartBlock } from './start-waits-on'

const EXAMINED = ['CLEAR', 'CONDITIONAL'] as const
const examined = (s: string) => (EXAMINED as readonly string[]).includes(s)

/**
 * The statuses a screening company's answer carries (the clearance's own
 * list). A check ordered and still running (IN_PROGRESS) is not a result,
 * and neither is a row marked EXPIRED: HR decides on a verdict, never on
 * an order (P4 review, 2026-12-10).
 */
export const REPORTED_STATUSES = ['CLEAR', 'CONDITIONAL', 'FLAGGED', 'FAILED'] as const
const isReported = (s: string) => (REPORTED_STATUSES as readonly string[]).includes(s)

export interface FactsRow {
  type: string
  status: string
  provider: string | null
  referenceId: string | null
  result: unknown
  issuedAt: Date | null
  verifiedAt: Date | null
  createdAt: Date
  section1CompletedAt: Date | null
  section2CompletedAt: Date | null
  hrDecision: 'PROCEED' | 'DECLINE' | null
  verifiedYears: number | null
  claimedYears: number | null
}

/** The provider's own words, as recorded: a string, or `{ outcome }`, else the status. */
function verdictWords(r: FactsRow): string {
  if (typeof r.result === 'string' && r.result.trim()) return r.result
  const o = (r.result as { outcome?: unknown } | null)?.outcome
  return typeof o === 'string' && o ? o : r.status
}

/** Pure: the facts from the rows, so the reading is tested without a database. */
export function factsFrom(input: {
  personName: string
  startDate: Date
  today: Date
  rows: FactsRow[]
  mode: StartFacts['backgroundCheck']['mode']
  requiredQualification: string | null
  companyMinimum: number | null
  jobMinimum: number | null
}): StartFacts {
  const newest = (type: string) =>
    input.rows.filter((r) => r.type === type).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
  const i9 = newest('I9_EVERIFY')
  const whenExamined = (r: FactsRow) => (examined(r.status) ? r.verifiedAt ?? r.issuedAt ?? r.createdAt : null)
  const section1On = i9.map((r) => r.section1CompletedAt ?? whenExamined(r)).find((d) => d) ?? null
  const section2On = i9.map((r) => r.section2CompletedAt ?? whenExamined(r)).find((d) => d) ?? null

  const bgc = newest('BACKGROUND_CHECK').find((r) => isReported(r.status) && r.provider) ?? null
  const degrees = newest('DEGREE')
  const exp = newest('EXPERIENCE')
  // The newest verification is the one read, so a correction takes (P4
  // review, 2026-12-10: the largest ever typed stood, and 17 typed for 5
  // opened a seven-year start for good).
  const verifiedYears = exp.find((r) => examined(r.status) && r.verifiedYears != null)?.verifiedYears ?? 0
  const claimedYears = Math.max(0, ...exp.map((r) => r.claimedYears ?? 0))

  return {
    personName: input.personName,
    startDate: input.startDate,
    today: input.today,
    i9: { section1On, section2On },
    backgroundCheck: {
      mode: input.mode,
      verdict: bgc
        ? { provider: bgc.provider!, reference: bgc.referenceId ?? '', on: bgc.verifiedAt ?? bgc.issuedAt ?? bgc.createdAt, words: verdictWords(bgc) }
        : null,
      hrDecision: bgc?.hrDecision ?? null,
    },
    degree: {
      required: !!input.requiredQualification?.trim(),
      verified: degrees.some((r) => examined(r.status)),
      claimed: degrees.length > 0,
    },
    experience: { verifiedYears, claimedYears, companyMinimum: input.companyMinimum, jobMinimum: input.jobMinimum },
  }
}

/** What decision 207 holds this placement's start on today, read from the record. */
/**
 * SEQUENCE_AFTER_BGC: the I-9 form is not asked of her until the
 * background check result is in. Pure.
 */
export function withI9Held<A extends { key: string }>(asks: A[], i9MayIssue: boolean): A[] {
  return i9MayIssue ? asks : asks.filter((a) => a.key !== 'I9_EVERIFY')
}

export async function startWaitsOnFor(contract: { id: string; personId: string; person: { name: string } }, today = new Date()): Promise<{
  blocks: StartBlock[]; card: { key: 'I9_SECTION_2_LAPSED'; says: string } | null; i9MayIssue: boolean
  /** Section 1 is on file and Section 2 is still inside its three business days (`section2Open`). */
  i9Section2Open: boolean
}> {
  const [line, rows] = await Promise.all([
    prisma.sellContract.findUnique({
      where: { id: contract.id },
      select: {
        startDate: true,
        companyId: true,
        company: { select: { minExperienceYears: true } },
        requirement: { select: { backgroundCheckMode: true, minExperienceYears: true, requiredQualification: true } },
      },
    }),
    prisma.verification.findMany({
      where: { personId: contract.personId, type: { in: ['I9_EVERIFY', 'BACKGROUND_CHECK', 'DEGREE', 'EXPERIENCE'] } },
      select: {
        type: true, status: true, provider: true, referenceId: true, result: true, issuedAt: true, verifiedAt: true, createdAt: true,
        section1CompletedAt: true, section2CompletedAt: true, hrDecision: true, hrDecidedById: true, verifiedYears: true, claimedYears: true,
      },
    }),
  ])
  if (!line) return { blocks: [], card: null, i9MayIssue: true, i9Section2Open: false }
  // HR's decision is the employer's own (decision 207): a decision made by
  // somebody not seated at this line's firm opens nothing here.
  const deciders = [...new Set(rows.map((r) => r.hrDecidedById).filter((x): x is string => !!x))]
  const ours = new Set(
    deciders.length
      ? (await prisma.context.findMany({ where: { personId: { in: deciders }, companyId: line.companyId }, select: { personId: true } })).map((c) => c.personId)
      : [],
  )
  const scoped = rows.map((r) => (r.hrDecidedById && !ours.has(r.hrDecidedById) ? { ...r, hrDecision: null } : r))
  const facts = factsFrom({
    personName: contract.person.name,
    startDate: line.startDate,
    today,
    rows: scoped,
    mode: line.requirement?.backgroundCheckMode ?? 'NOT_REQUIRED',
    requiredQualification: line.requirement?.requiredQualification ?? null,
    companyMinimum: line.company?.minExperienceYears ?? null,
    jobMinimum: line.requirement?.minExperienceYears ?? null,
  })
  const waits = startWaitsOn(facts)
  return { ...waits, i9MayIssue: i9FormMayIssue(facts.backgroundCheck), i9Section2Open: section2Open(scoped, waits.blocks) }
}

/**
 * Decision 207, the federal rule: Section 1 by the first day opens the
 * start, and Section 2 is due three business days after it. True where
 * Section 1 is dated on her I-9, nobody has examined or refused the form
 * yet, and Section 2 is neither dated nor lapsed. An I-9 with an answer on
 * it (clear, flagged, refused) is read as that answer, never as open; and a
 * Section 2 date alone is not the examined form (an I-9 is accepted only
 * with the document shown named), so the clearance asks for it as before.
 * Pure.
 */
export function section2Open(rows: Pick<FactsRow, 'type' | 'status' | 'section1CompletedAt' | 'section2CompletedAt'>[], blocks: readonly { key: string }[]): boolean {
  const i9 = rows.filter((r) => r.type === 'I9_EVERIFY')
  return i9.some((r) => r.section1CompletedAt) && !i9.some((r) => isReported(r.status) || r.section2CompletedAt)
    && !blocks.some((b) => b.key === 'I9_SECTION_1' || b.key === 'I9_SECTION_2_LAPSED')
}
