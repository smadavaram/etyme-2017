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
 * - Experience: the largest verified years on an EXPERIENCE row; claimed
 *   years open nothing. The minimum is the employer's (default 7), and the
 *   job may raise it.
 */

import { prisma } from '@/lib/db'
import { startWaitsOn, i9FormMayIssue, type StartFacts, type StartBlock } from './start-waits-on'

const EXAMINED = ['CLEAR', 'CONDITIONAL'] as const
const examined = (s: string) => (EXAMINED as readonly string[]).includes(s)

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

  const bgc = newest('BACKGROUND_CHECK').find((r) => r.status !== 'PENDING' && r.provider) ?? null
  const degrees = newest('DEGREE')
  const exp = newest('EXPERIENCE')
  const verifiedYears = Math.max(0, ...exp.filter((r) => examined(r.status)).map((r) => r.verifiedYears ?? 0))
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

export async function startWaitsOnFor(contract: { id: string; personId: string; person: { name: string } }, today = new Date()): Promise<{ blocks: StartBlock[]; card: { key: 'I9_SECTION_2_LAPSED'; says: string } | null; i9MayIssue: boolean }> {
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
  if (!line) return { blocks: [], card: null, i9MayIssue: true }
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
  return { ...startWaitsOn(facts), i9MayIssue: i9FormMayIssue(facts.backgroundCheck) }
}
