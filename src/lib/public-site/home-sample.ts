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

/**
 * What the reader returns: four tallies, nothing else. Each is counted by
 * the reader the firm's own dashboard uses, so the home page and the
 * firm's Today, Contracts, Timesheets and Jobs pages say one number.
 */
export interface TapinCounts {
  /**
   * ON_BENCH: who is on the bench today by the one bench list Today,
   * Candidates and Ask Etyme read (`benchAt`): a granted listing or the
   * firm's own employee, not placed today. INVITED: asked, no answer yet
   * (`askedAt`, as Candidates counts it).
   */
  bench: Tally
  /** The firm's sell contracts by state, scoped as its Contracts list scopes them (`payerScope`). */
  contracts: Tally
  /** Timesheets on those contracts by status, scoped as its Timesheets list scopes them. */
  timesheets: Tally
  /** Jobs on its Jobs list by status: the jobs it raised and the jobs sent to it (`requirementScope`), never another firm's open-to-network jobs. */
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
  const said = at(c.bench, 'ON_BENCH')
  const working = at(c.contracts, 'IN_PROGRESS')
  const approved = at(c.timesheets, 'APPROVED')
  const open = at(c.jobs, 'OPEN')
  const questions: SampleQuestion[] = [
    {
      key: 'bench', question: 'How many people are on Tapin’s bench?',
      lead: said === 0 ? 'Nobody' : plural(said, 'person', 'people'), rest: 'on the bench today',
      note: 'On the bench means available today: on the bench by their own yes, or employed by the firm, and not placed. Counts only: no name is shown here.',
      head: ['Bench', 'People'],
      rows: rowsOf(c.bench, [[['ON_BENCH'], 'On the bench today'], [['INVITED'], 'Asked, no answer yet']]),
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

const tally = (rows: { key: string; n: number }[]): Tally => {
  const t: Tally = {}
  for (const r of rows) t[r.key] = (t[r.key] ?? 0) + r.n
  return t
}

/**
 * The firm's four tallies, or null where the tenant is missing or the read
 * fails. Reads counts and nothing else, through the dashboard's own
 * readers and scopes, so the sample can never disagree with the firm's own
 * pages (production bug, 2026-12-03: the sample counted bench listings
 * only, so a firm whose people are its own employees read "nobody", and
 * jobs it owned only, so jobs sent to it by a client read zero).
 */
export async function readTapinCounts(slug = SAMPLE_TENANT_SLUG, now = new Date()): Promise<TapinCounts | null> {
  try {
    const { prisma } = await import('@/lib/db')
    const { benchAt, askedAt } = await import('@/app/api/today/reads')
    const { payerScope, requirementScope } = await import('@/lib/resolve-client-company')
    const firm = await prisma.company.findUnique({
      where: { slug },
      select: { id: true, kind: true, outsideAccess: true, isDemo: true },
    })
    if (!firm) return null
    // The firm reading its own book, as a company seat with no permission
    // to look outside it: the same scope its own Contracts, Timesheets and
    // Jobs lists use, without another firm's open jobs.
    const asFirm = { company: { ...firm, outsideAccess: 'CLOSED' }, context: { type: 'EMPLOYEE' }, permissions: [], person: { id: '' } } as any
    const sell = payerScope(asFirm)
    const jobsWhere = requirementScope(asFirm)
    if (!sell || !jobsWhere) return null
    const [onBench, asked, contracts, timesheets, jobs] = await Promise.all([
      benchAt(firm.id, now),
      askedAt(firm.id),
      prisma.sellContract.groupBy({ by: ['state'], where: sell as any, _count: { _all: true } }),
      prisma.timesheet.groupBy({ by: ['status'], where: { sellContract: sell as any }, _count: { _all: true } }),
      prisma.requirement.groupBy({ by: ['status'], where: jobsWhere as any, _count: { _all: true } }),
    ])
    return {
      bench: { ON_BENCH: onBench.length, INVITED: asked },
      contracts: tally(contracts.map((r) => ({ key: String(r.state), n: r._count._all }))),
      timesheets: tally(timesheets.map((r) => ({ key: String(r.status), n: r._count._all }))),
      jobs: tally(jobs.map((r) => ({ key: String(r.status), n: r._count._all }))),
    }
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
