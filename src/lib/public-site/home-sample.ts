/**
 * The home page's Ask Etyme sample: Tapin, Etyme's own staffing firm,
 * running on Etyme (tenant slug `tapin`), read from its own record when the page
 * renders. Sharath's order of 2026-12-02 replaced the invented sample
 * company with a real tenant's record; Pax's ruling of the same day labels
 * it as our own firm, on its live record.
 *
 * Counts only. Never a person's name, a rate, a client's name or anything
 * else about a person: a count of rows by their state is all that leaves
 * the database. No figure is typed here; every number is a count the
 * reader returned. Where a count is zero the answer says "none yet", and
 * where the tenant is missing or the database cannot be read the whole
 * panel says the sample is not available, never a stand-in figure.
 *
 * The arithmetic (`homeSampleFrom`) is pure; the reader
 * (`readTapinCounts`) is the only part that touches the database.
 */

export const SAMPLE_TENANT_SLUG = 'tapin'
export const SAMPLE_FIRM = 'Tapin, our own staffing firm, running on Etyme'
export const SAMPLE_NOT_AVAILABLE = 'The sample is not available right now. It reads our own firm’s record, and that record could not be read, so no figure is shown.'

/** A count of rows by their state, as the database returned it. */
export type Tally = Record<string, number>

/** What the reader returns: four tallies, nothing else. */
export interface TapinCounts {
  /** Bench listings by state (GRANTED, INVITED, DECLINED), revoked ones left out. */
  bench: Tally
  /** Tapin's sell contracts by state. */
  contracts: Tally
  /** Timesheets on Tapin's sell contracts by status. */
  timesheets: Tally
  /** Job requests Tapin owns, by status. */
  jobs: Tally
}

export type SampleKey = 'bench' | 'working' | 'timesheets' | 'jobs'

export interface SampleQuestion {
  key: SampleKey
  question: string
  lead: string
  rest: string
  note: string
  head: [string, string]
  rows: [string, string][]
}

export type HomeSample =
  | { available: true; context: string; questions: SampleQuestion[] }
  | { available: false; context: string; questions: [] }

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
const sum = (t: Tally) => Object.values(t).reduce((n, v) => n + v, 0)
const at = (t: Tally, ...states: string[]) => states.reduce((n, s) => n + (t[s] ?? 0), 0)

/** The rows of a table: one per state, in the trade's words, then anything not named, so nothing is dropped. */
function rowsOf(t: Tally, words: [string[], string][]): [string, string][] {
  const named = new Set(words.flatMap(([s]) => s))
  const other = Object.entries(t).filter(([s]) => !named.has(s)).reduce((n, [, v]) => n + v, 0)
  return [
    ...words.map(([s, w]) => [w, String(at(t, ...s))] as [string, string]),
    ...(other > 0 ? [['Other', String(other)] as [string, string]] : []),
  ]
}

/** The lead of an answer: the count, or "none yet" where the record holds none. */
function lead(n: number, one: string, many?: string): string {
  return n === 0 ? `No ${many ?? `${one}s`} yet` : plural(n, one, many)
}

export function homeSampleFrom(c: TapinCounts | null): HomeSample {
  if (!c) return { available: false, context: SAMPLE_NOT_AVAILABLE, questions: [] }
  const said = at(c.bench, 'GRANTED')
  const working = at(c.contracts, 'IN_PROGRESS')
  const approved = at(c.timesheets, 'APPROVED')
  const open = at(c.jobs, 'OPEN')
  const questions: SampleQuestion[] = [
    {
      key: 'bench', question: 'How many people are on Tapin’s bench?',
      lead: said === 0 ? 'Nobody yet' : plural(said, 'person', 'people'), rest: said > 1 ? 'have said yes to the bench' : 'has said yes to the bench',
      note: 'Each person is on the bench by their own yes. Counts only: no name is shown here.',
      head: ['Bench answer', 'People'],
      rows: rowsOf(c.bench, [[['GRANTED'], 'Said yes'], [['INVITED'], 'Asked, no answer yet'], [['DECLINED'], 'Said no']]),
    },
    {
      key: 'working', question: 'How many contracts are in progress?',
      lead: lead(working, 'contract'), rest: 'in progress today',
      note: 'A contract is in progress once work has started and hours are being filed.',
      head: ['Contract', 'Count'],
      rows: rowsOf(c.contracts, [[['IN_PROGRESS'], 'In progress'], [['DRAFT', 'PENDING_VERIFICATION', 'VERIFIED'], 'Not started yet'], [['PAUSED'], 'On hold'], [['ENDED'], 'Ended'], [['CANCELLED'], 'Called off']]),
    },
    {
      key: 'timesheets', question: 'How many timesheets have been approved?',
      lead: lead(approved, 'timesheet'), rest: 'approved',
      note: 'Only the worker files hours. A week counts as approved once it is signed.',
      head: ['Timesheet', 'Count'],
      rows: rowsOf(c.timesheets, [[['APPROVED'], 'Approved'], [['SUBMITTED'], 'Waiting for approval'], [['OPEN'], 'Not filed yet'], [['REJECTED'], 'Sent back']]),
    },
    {
      key: 'jobs', question: 'How many jobs are open?',
      lead: lead(open, 'open job'), rest: open === 0 ? 'on the record' : 'on the record today',
      note: 'Jobs this firm has on its own record. Counts only: no client is named here.',
      head: ['Job', 'Count'],
      rows: rowsOf(c.jobs, [[['OPEN'], 'Open'], [['DRAFT'], 'Draft'], [['FILLED'], 'Filled'], [['CLOSED', 'CANCELLED'], 'Closed']]),
    },
  ]
  return {
    available: true,
    context: `${SAMPLE_FIRM}. Counts read from its record when this page loaded: ${plural(sum(c.contracts), 'contract')}, ${plural(sum(c.timesheets), 'timesheet')}, ${plural(sum(c.jobs), 'job')}.`,
    questions,
  }
}

/** The minimum the reader needs from a database client, so a test can hand it one. */
export interface CountsDb {
  company: { findUnique(a: { where: { slug: string }; select: { id: true } }): Promise<{ id: string } | null> }
  benchListing: { groupBy(a: any): Promise<any[]> }
  sellContract: { groupBy(a: any): Promise<any[]> }
  timesheet: { groupBy(a: any): Promise<any[]> }
  requirement: { groupBy(a: any): Promise<any[]> }
}

const tally = (rows: any[], key: string): Tally =>
  Object.fromEntries(rows.map((r) => [String(r[key]), Number(r._count?._all ?? 0)]))

/** Tapin's four tallies, or null where the tenant is missing or the read fails. Reads counts and nothing else. */
export async function readTapinCounts(db: CountsDb, slug = SAMPLE_TENANT_SLUG): Promise<TapinCounts | null> {
  try {
    const firm = await db.company.findUnique({ where: { slug }, select: { id: true } })
    if (!firm) return null
    const companyId = firm.id
    const [bench, contracts, timesheets, jobs] = await Promise.all([
      db.benchListing.groupBy({ by: ['state'], where: { companyId, revokedAt: null }, _count: { _all: true } }),
      db.sellContract.groupBy({ by: ['state'], where: { companyId }, _count: { _all: true } }),
      db.timesheet.groupBy({ by: ['status'], where: { sellContract: { companyId } }, _count: { _all: true } }),
      db.requirement.groupBy({ by: ['status'], where: { companyId }, _count: { _all: true } }),
    ])
    return { bench: tally(bench, 'state'), contracts: tally(contracts, 'state'), timesheets: tally(timesheets, 'status'), jobs: tally(jobs, 'status') }
  } catch {
    return null
  }
}

/** Every line the sample shows, for the guards. */
export function homeSampleLines(s: HomeSample): string[] {
  return [
    s.context,
    ...s.questions.flatMap((q) => [q.question, `${q.lead} ${q.rest}`, q.note, ...q.head, ...q.rows.flat()]),
  ]
}
