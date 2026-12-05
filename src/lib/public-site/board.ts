/**
 * The tenant page's job board, bench and feed (record 157). Pure: no
 * database, so the page, the routes and the tests read the same rules.
 *
 * - The job board lists only what the firm marked public on the record
 *   (`Requirement.openToNetwork`, default off). A pool role says it is a
 *   pool and never names a client. A client job names the client only
 *   where that client's own job request is real on the record.
 * - The bench is the inventory: skills first. A name or a photo only
 *   where her own yes for this firm allows it (`cardIdentity`, record 158).
 * - The feed is lines read from the record, each naming the row it came
 *   from (record 134: the ledger is a reader over the record).
 */

// ── Job board ───────────────────────────────────────────────────────

export type JobKind = 'POOL' | 'JOB'

export interface BoardJobRow {
  id: string
  title: string
  skills: string[]
  location: string | null
  workMode: string | null
  poolRole: boolean
  openToNetwork: boolean
  status: string
  createdAt: Date
  /** The Owner's latest yes to show it (a `requirement.published` event). Null where the record holds none. */
  publishedAt?: Date | null
  endClientVisible: boolean
  endClient: { id: string; name: string } | null
  /** The job request this was mirrored from, one hop up the chain. */
  mirroredFrom: { companyId: string; status: string } | null
}

export interface BoardJob {
  id: string
  kind: JobKind
  title: string
  skills: string[]
  location: string | null
  /** "Contract, remote": the kind of work, in the trade's words. */
  type: string
  /** Named only by `clientNamedOn`. Never on a pool role. */
  client: string | null
  /** The day of the Owner's yes, never the day the job was typed. Null where no yes is on the record. */
  postedOn: string | null
}

export const POOL_SAYS = 'We are building a pool for future work. This is not a named opening.'

/** Whether a job is on the public board: the firm's flag, and open. */
export function onBoard(r: Pick<BoardJobRow, 'openToNetwork' | 'status'>): boolean {
  return r.openToNetwork === true && r.status === 'OPEN'
}

/**
 * The client's name, only where it is real and the firm chose to say it.
 *
 * Real means the client's own job request is on the record and open: this
 * job was mirrored from a request the client itself holds. A name typed
 * onto a job with nothing behind it is never printed, and a pool role
 * never names anybody.
 */
export function clientNamedOn(r: BoardJobRow): string | null {
  if (r.poolRole) return null
  if (!r.endClientVisible || !r.endClient) return null
  if (!r.mirroredFrom) return null
  if (r.mirroredFrom.companyId !== r.endClient.id) return null
  if (r.mirroredFrom.status !== 'OPEN') return null
  return r.endClient.name
}

const MODE: Record<string, string> = { REMOTE: 'remote', HYBRID: 'hybrid', ONSITE: 'on site' }

export function typeOf(workMode: string | null): string {
  const m = workMode ? MODE[workMode] : null
  return m ? `Contract, ${m}` : 'Contract'
}

export function boardJobs(rows: BoardJobRow[]): BoardJob[] {
  return rows
    .filter(onBoard)
    .sort((a, b) => (b.publishedAt ?? b.createdAt).getTime() - (a.publishedAt ?? a.createdAt).getTime())
    .map((r) => ({
      id: r.id,
      kind: r.poolRole ? 'POOL' : 'JOB',
      title: r.title,
      skills: r.skills,
      location: r.location,
      type: typeOf(r.workMode),
      client: clientNamedOn(r),
      postedOn: r.publishedAt ? r.publishedAt.toISOString().slice(0, 10) : null,
    }))
}

export const BOARD_COPY = {
  heading: 'Jobs',
  empty: (firm: string) =>
    `${firm} has no jobs on this page today. Ask the firm what is coming, or join the bench to hear first.`,
  apply: 'Apply',
  consent: (firm: string, job: string) =>
    `I agree that ${firm} keeps my name and email to consider me for ${job}.`,
  consentMissing: 'Tick the box to say the firm may keep your name and email for this job.',
} as const

/**
 * The one reply to an application, whatever happened behind it: a stranger
 * typing an address learns nothing about it.
 */
export function applyReply(firm: string, letterCanLeave: boolean): string {
  return letterCanLeave
    ? `${firm} has your application. A letter asks for your yes before you are put forward anywhere.`
    : `${firm} has your application and will be in touch.`
}

// ── Drafting a pool role from a skill family ────────────────────────

/**
 * What Etyme drafts from a skill family: a title and the skills, and
 * nothing it cannot stand behind. No client, no rate, no place. The draft
 * is never public; only the Owner's yes puts it on the page.
 */
export function draftPoolRole(family: string, skills: string[] = []): { title: string; skills: string[] } | null {
  const f = family.trim().replace(/\s+/g, ' ')
  if (f.length < 2 || f.length > 80) return null
  const title = /consultant$|engineer$|developer$|analyst$|manager$/i.test(f) ? f : `${f} consultant`
  const all = [...new Set([f.replace(/ consultant$/i, ''), ...skills.map((s) => s.trim()).filter(Boolean)])]
  return { title, skills: all.slice(0, 12) }
}

// ── Bench ───────────────────────────────────────────────────────────

/** The bench count, said with what it counts. */
export function benchCountSays(n: number): string {
  return n === 1
    ? '1 consultant on this bench agreed to be shown here.'
    : `${n} consultants on this bench agreed to be shown here.`
}

export const BENCH_EMPTY = (firm: string) =>
  `Nobody on ${firm}’s bench has chosen to be shown here today. Ask the firm about a skill, or join the bench.`

export const ASK_ABOUT = 'Ask about this consultant'

// ── Feed ────────────────────────────────────────────────────────────

export type FeedKind = 'JOB_POSTED' | 'BENCH_ADDED' | 'PLACEMENT_MADE' | 'COURSE_COMPLETED'

export interface FeedItem {
  kind: FeedKind
  says: string
  on: string
  /** The record row this line is read from. */
  source: { type: 'Requirement' | 'BenchListing' | 'SellContract' | 'Enrollment'; id: string }
}

export function feedSays(kind: FeedKind, what: string | null): string {
  switch (kind) {
    case 'JOB_POSTED': return what ? `Job posted: ${what}` : 'Job posted'
    case 'BENCH_ADDED': return what ? `Joined the bench: ${what}` : 'A consultant joined the bench'
    case 'PLACEMENT_MADE': return 'A placement started'
    case 'COURSE_COMPLETED': return what ? `Course completed: ${what}` : 'A course was completed'
  }
}

export const JOB_PUBLISHED = 'requirement.published'
export const JOB_UNPUBLISHED = 'requirement.unpublished'

export interface JobEvent {
  type: string
  subjectId: string
  occurredAt: Date
}

/** The Owner's latest yes per job: what dates "Job posted". A take-down never re-dates it. */
export function latestYes(events: JobEvent[]): Map<string, Date> {
  const out = new Map<string, Date>()
  for (const e of events) {
    if (e.type !== JOB_PUBLISHED) continue
    const had = out.get(e.subjectId)
    if (!had || had < e.occurredAt) out.set(e.subjectId, e.occurredAt)
  }
  return out
}

/**
 * "Job posted" lines, one per job, each dated by the Owner's latest yes.
 * A job taken off the page keeps its line, because it was posted that day,
 * but no longer carries its title: the page does not keep saying what the
 * Owner took down. A job with no yes on the record has no line.
 */
export function jobPostedLines(events: JobEvent[], onBoardNow: ReadonlyMap<string, string>): FeedItem[] {
  return [...latestYes(events)].map(([id, at]) => ({
    kind: 'JOB_POSTED' as const,
    says: feedSays('JOB_POSTED', onBoardNow.get(id) ?? null),
    on: at.toISOString().slice(0, 10),
    source: { type: 'Requirement' as const, id },
  }))
}

/** Newest first, at most `limit`, and never an item without its row. */
export function newestFeed(items: FeedItem[], limit = 20): FeedItem[] {
  return items
    .filter((i) => i.source.id && i.on)
    .sort((a, b) => (a.on < b.on ? 1 : a.on > b.on ? -1 : 0))
    .slice(0, limit)
}

export const FEED_EMPTY = (firm: string) =>
  `Nothing has happened on ${firm}’s page yet. Jobs posted, consultants joining and placements show here as they happen.`

/** Words a tenant page never says: a page states what is, never what the build has not reached. */
export const INTERNAL_STATE_WORDS = [
  'not live yet', 'coming soon', 'not yet in use', 'not built', 'under construction', 'placeholder',
  'lorem ipsum', 'todo', 'stub', 'beta', 'work in progress',
] as const

export function internalStateWords(text: string): string[] {
  const t = text.toLowerCase()
  return INTERNAL_STATE_WORDS.filter((w) => new RegExp(`\\b${w.replace(/ /g, '\\s+')}\\b`).test(t))
}
