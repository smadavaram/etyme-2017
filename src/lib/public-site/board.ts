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

// ── The job feed and search-engine job data (parity B12) ───────────

/** Where one job sits on the firm's page: the card carries this id. */
export const jobAnchor = (id: string): string => `job-${id}`

const EMPLOYMENT: Record<string, string> = { 'Contract': 'CONTRACTOR' }
const REMOTE_MODE = 'Contract, remote'

/**
 * The firm's public jobs as a plain list a job board or another site can
 * read (parity B12). Exactly what the page shows, from the same reader: a
 * pool role says it is a pool, a client is named only where the page names
 * it, and no rate, person or private field is ever added here.
 */
export function jobFeed(jobs: readonly BoardJob[], firm: { name: string; slug: string }, origin: string) {
  const page = `${origin}/site/${encodeURIComponent(firm.slug)}`
  return {
    firm: firm.name,
    page,
    jobs: jobs.map((j) => ({
      id: j.id,
      title: j.title,
      kind: j.kind,
      says: j.kind === 'POOL' ? POOL_SAYS : null,
      type: j.type,
      location: j.location,
      client: j.client,
      skills: j.skills,
      postedOn: j.postedOn,
      url: `${page}#${jobAnchor(j.id)}`,
    })),
  }
}

/**
 * Search-engine job data (schema.org JobPosting) for the jobs a search
 * engine may list: named openings only, and only with the day of the
 * Owner's yes. A pool role is not an opening, and a job with no yes on the
 * record has no posting day, so neither is offered as one.
 */
export function jobPostingsLd(jobs: readonly BoardJob[], firm: { name: string; slug: string }, origin: string): Record<string, unknown>[] {
  const page = `${origin}/site/${encodeURIComponent(firm.slug)}`
  return jobs
    .filter((j) => j.kind === 'JOB' && j.postedOn != null)
    .map((j) => {
      const remote = j.type === REMOTE_MODE
      const skills = j.skills.slice(0, 12)
      const said = [`${j.type} role at ${firm.name}`, j.client ? `for ${j.client}` : null, j.location ? `in ${j.location}` : null].filter(Boolean).join(' ')
      return {
        '@context': 'https://schema.org',
        '@type': 'JobPosting',
        title: j.title,
        description: skills.length > 0 ? `${said}. Skills: ${skills.join(', ')}.` : `${said}.`,
        datePosted: j.postedOn,
        employmentType: EMPLOYMENT[j.type.split(',')[0]] ?? 'CONTRACTOR',
        hiringOrganization: { '@type': 'Organization', name: firm.name, sameAs: page },
        url: `${page}#${jobAnchor(j.id)}`,
        identifier: { '@type': 'PropertyValue', name: firm.name, value: j.id },
        ...(skills.length > 0 ? { skills: skills.join(', ') } : {}),
        ...(remote ? { jobLocationType: 'TELECOMMUTE' } : {}),
        ...(j.location ? { jobLocation: { '@type': 'Place', address: { '@type': 'PostalAddress', addressLocality: j.location } } } : {}),
      }
    })
}

/** JSON for a script tag: a "<" in a job title can never close the tag. */
export function ldScript(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c')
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

// ── What an application may add (parity B8) ───────────────────────

/** The work types an applicant may ask for, in the page's own words. */
export const APPLY_WORK_TYPES = { REMOTE: 'Remote', HYBRID: 'Hybrid', ONSITE: 'On site', ANY: 'Any' } as const
export type ApplyWorkType = keyof typeof APPLY_WORK_TYPES
export const APPLY_CURRENCIES = ['USD', 'CAD', 'GBP', 'EUR', 'INR'] as const

/** The optional facts an application carries. Every one may be left blank. */
export interface ApplyFacts {
  availableFrom?: string
  expectedRate?: { perHour: number; currency: string }
  years?: number
  workType?: ApplyWorkType
}

/** The form's field names, read by the route: the one list both sides use. */
export const APPLY_FIELDS = { availableFrom: 'availableFrom', expectedRate: 'expectedRate', currency: 'currency', years: 'years', workType: 'workType' } as const

/**
 * Reads the optional facts from an application's body. A blank field is
 * left out; a field filled wrongly is refused in a sentence naming it, so
 * she can fix it, rather than dropped without a word.
 */
export function readApplyFacts(body: Record<string, unknown>): { ok: true; facts: ApplyFacts } | { ok: false; field: string; says: string } {
  const text = (k: string) => (typeof body[k] === 'string' ? (body[k] as string).trim() : typeof body[k] === 'number' ? String(body[k]) : '')
  const facts: ApplyFacts = {}

  const from = text(APPLY_FIELDS.availableFrom)
  if (from) {
    const d = /^\d{4}-\d{2}-\d{2}$/.test(from) ? new Date(`${from}T00:00:00Z`) : null
    if (!d || Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== from) return { ok: false, field: 'availableFrom', says: 'Give the day you can start as a date, like 2027-01-04.' }
    facts.availableFrom = from
  }

  const rate = text(APPLY_FIELDS.expectedRate)
  if (rate) {
    const n = Number(rate.replace(/[$,\s]/g, ''))
    if (!Number.isFinite(n) || n <= 0 || n > 5000) return { ok: false, field: 'expectedRate', says: 'Give the rate you expect as an hourly figure, like 85.' }
    const cur = (text(APPLY_FIELDS.currency) || 'USD').toUpperCase()
    if (!(APPLY_CURRENCIES as readonly string[]).includes(cur)) return { ok: false, field: 'currency', says: `Pick the currency from the list: ${APPLY_CURRENCIES.join(', ')}.` }
    facts.expectedRate = { perHour: Math.round(n * 100) / 100, currency: cur }
  }

  const years = text(APPLY_FIELDS.years)
  if (years) {
    const n = Number(years)
    if (!Number.isInteger(n) || n < 0 || n > 60) return { ok: false, field: 'years', says: 'Give your years of experience as a whole number, from 0 to 60.' }
    facts.years = n
  }

  const type = text(APPLY_FIELDS.workType).toUpperCase()
  if (type) {
    if (!(type in APPLY_WORK_TYPES)) return { ok: false, field: 'workType', says: 'Pick remote, hybrid, on site or any.' }
    facts.workType = type as ApplyWorkType
  }
  return { ok: true, facts }
}

/** The application as the firm reads it under Questions: the job, then what she added, in her words. */
export function applicationWords(jobTitle: string, f: ApplyFacts): string {
  const lines = [`Applied for ${jobTitle}.`]
  if (f.availableFrom) lines.push(`Available from ${f.availableFrom}.`)
  if (f.expectedRate) lines.push(`Expects ${f.expectedRate.perHour} ${f.expectedRate.currency} an hour.`)
  if (f.years !== undefined) lines.push(`${f.years} year${f.years === 1 ? '' : 's'} of experience.`)
  if (f.workType) lines.push(f.workType === 'ANY' ? 'Open to any work type.' : `Wants ${APPLY_WORK_TYPES[f.workType].toLowerCase()} work.`)
  return lines.join(' ')
}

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

/**
 * The bench's one-line heading (record 159 a): what it is and how many,
 * counted from the cards drawn. No paragraph sits above the list.
 */
export function benchHeading(name: string, n: number): string {
  return `${name} · ${n} available`
}

/** The action beside the heading: the bench's own ask, never a filled button. */
export const JOIN_BENCH_LINK = 'Join the bench'

/** Said on a card whose record holds no skills. Nothing is invented (record 159 e). */
export const NO_SKILLS = 'Skills not added yet'

export type AvailabilityTone = 'now' | 'later'

/**
 * Availability as a badge (record 159 a), never a sentence: a green dot
 * and "Free now", or an amber dot and "Free from <day>".
 */
export function availabilityBadge(
  c: { daysUntilFree: number; freeOn: string },
  dayOf: (iso: string) => string,
): { tone: AvailabilityTone; label: string } {
  return c.daysUntilFree <= 0
    ? { tone: 'now', label: 'Free now' }
    : { tone: 'later', label: `Free from ${dayOf(c.freeOn)}` }
}

// ── Feed ────────────────────────────────────────────────────────────

export type FeedKind = 'JOB_POSTED' | 'BENCH_ADDED' | 'PLACEMENT_MADE' | 'COURSE_COMPLETED'

export interface FeedItem {
  kind: FeedKind
  says: string
  on: string
  /** The record row this line is read from (the newest, where rows were folded). */
  source: { type: 'Requirement' | 'BenchListing' | 'SellContract' | 'Enrollment'; id: string }
  /** Rows folded into this line, where more than one said the same words. */
  count?: number
  /** The oldest folded row's day; `on` stays the newest. */
  since?: string
}

export function feedSays(kind: FeedKind, what: string | null): string {
  switch (kind) {
    case 'JOB_POSTED': return what ? `Job posted: ${what}` : 'Job posted'
    case 'BENCH_ADDED': return what ? `Joined the bench: ${what}` : 'A consultant joined the bench'
    // Decision 213: say the role, so six starts do not read as six identical rows. Never the client.
    case 'PLACEMENT_MADE': return what ? `A placement started: ${what}` : 'A placement started'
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

const MANY: Record<FeedKind, [string, string]> = {
  JOB_POSTED: ['Job posted', 'jobs posted'],
  BENCH_ADDED: ['A consultant joined the bench', 'consultants joined the bench'],
  PLACEMENT_MADE: ['A placement started', 'placements started'],
  COURSE_COMPLETED: ['A course was completed', 'courses completed'],
}

/** The words for n rows that each said `says`: "6 placements started", "2 placements started: SAP FICO". */
export function feedSaysMany(kind: FeedKind, says: string, n: number): string {
  if (n <= 1) return says
  const [one, many] = MANY[kind]
  const what = says.startsWith(one) ? says.slice(one.length) : ''
  if (kind === 'JOB_POSTED' && says.startsWith('Job posted: ')) return `${n} jobs posted: ${says.slice('Job posted: '.length)}`
  if (kind === 'BENCH_ADDED' && says.startsWith('Joined the bench: ')) return `${n} joined the bench: ${says.slice('Joined the bench: '.length)}`
  if (kind === 'COURSE_COMPLETED' && says.startsWith('Course completed: ')) return `${n} completed: ${says.slice('Course completed: '.length)}`
  return `${n} ${many}${what}`
}

/**
 * Rows next to each other that say the same words become one line with the
 * count and the span of days (UI defect R5, repeat rows, 2026-12-13): six
 * "A placement started" lines read as a page stuck on repeat, and tell the
 * reader nothing the one line "6 placements started" does not. The feed
 * comes in newest first, so `on` stays the newest day and `since` the oldest.
 */
export function foldRepeats(items: FeedItem[]): FeedItem[] {
  const out: FeedItem[] = []
  for (const i of items) {
    const last = out[out.length - 1]
    if (last && last.kind === i.kind && last.says === i.says) {
      last.count = (last.count ?? 1) + 1
      last.since = i.on
    } else out.push({ ...i })
  }
  return out
}

/** How many record rows the feed stands for, folded or not. */
export function feedRows(items: FeedItem[]): number {
  return items.reduce((n, i) => n + (i.count ?? 1), 0)
}

/** The earlier of the page going live and the first work it counts, as YYYY-MM-DD. */
export function recordSinceOf(liveAt: Date, started: Array<Date | null | undefined>): string {
  let first = liveAt
  for (const d of started) if (d && d < first) first = d
  return first.toISOString().slice(0, 10)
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

// ── Specialization areas (record 157, Amendment 3) ──────────────────
//
// The board and the bench are organized by the firm's proven strength on
// its own record, never by generic demand and never by a word Etyme typed.
// An area is either a skill with evidence behind it on the record (a
// placement started, a bench person who granted the firm her listing, an
// engagement completed), named in the record's own spelling, or an area
// the firm's Owner named on her own record with her yes. Etyme suggests
// areas from the evidence in Settings; a suggestion is never an area.

export type EvidenceKind = 'PLACEMENT' | 'BENCH' | 'COMPLETED'

/** One row on the record that proves strength: its id and the skills it carries. */
export interface AreaEvidence {
  kind: EvidenceKind
  id: string
  skills: string[]
}

/** An area as the Owner named it: her words, her order, the skills it covers. */
export interface OwnerArea {
  name: string
  skills: string[]
}

export interface SpecializationArea {
  name: string
  /** The skills filed under it. A job or a card carrying one of them belongs here. */
  skills: string[]
  /** Distinct rows on the record behind it. Zero only where the Owner named it. */
  evidence: number
  /** RECORD: read from the evidence. OWNER: the Owner's own naming. */
  by: 'RECORD' | 'OWNER'
}

const key = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase()

/**
 * Areas read from the evidence alone: one per skill that at least one row
 * proves, counted once per row, ranked by that count. The name is the
 * record's own spelling (the first one met), never a family Etyme made up.
 */
export function evidenceAreas(evidence: AreaEvidence[], limit = 6): SpecializationArea[] {
  const seen = new Map<string, { name: string; rows: Set<string> }>()
  for (const e of evidence) {
    for (const raw of e.skills) {
      const k = key(raw)
      if (k.length < 2) continue
      const had = seen.get(k) ?? { name: raw.trim().replace(/\s+/g, ' '), rows: new Set<string>() }
      had.rows.add(`${e.kind}:${e.id}`)
      seen.set(k, had)
    }
  }
  return [...seen.values()]
    .map((a) => ({ name: a.name, skills: [a.name], evidence: a.rows.size, by: 'RECORD' as const }))
    .sort((a, b) => b.evidence - a.evidence || a.name.localeCompare(b.name))
    .slice(0, limit)
}

/** The Owner's stored areas, read defensively: anything malformed is dropped, never guessed at. */
export function readOwnerAreas(json: unknown): OwnerArea[] {
  if (!Array.isArray(json)) return []
  const out: OwnerArea[] = []
  for (const a of json) {
    if (!a || typeof a !== 'object') continue
    const name = typeof (a as any).name === 'string' ? (a as any).name.trim().replace(/\s+/g, ' ') : ''
    if (name.length < 2 || name.length > 60) continue
    const skills = Array.isArray((a as any).skills)
      ? [...new Set(((a as any).skills as unknown[]).filter((s): s is string => typeof s === 'string').map((s) => s.trim()).filter((s) => s.length >= 2))].slice(0, 20)
      : []
    if (out.some((o) => key(o.name) === key(name))) continue
    out.push({ name, skills })
    if (out.length >= 12) break
  }
  return out
}

/**
 * The firm's areas, in the order the page draws them. Where the Owner has
 * named areas, those are the areas, in her order, each with the evidence
 * the record holds for it (her naming is enough to show it). Where she has
 * not, the areas are read from the evidence. With neither, there are none:
 * no area is invented.
 */
export function specializationAreas(evidence: AreaEvidence[], owner: OwnerArea[]): SpecializationArea[] {
  if (owner.length === 0) return evidenceAreas(evidence)
  return owner.map((o) => {
    const skills = o.skills.length > 0 ? o.skills : [o.name]
    const ks = new Set(skills.map(key))
    const rows = evidence.filter((e) => e.skills.some((s) => ks.has(key(s))))
    return { name: o.name, skills, evidence: rows.length, by: 'OWNER' as const }
  })
}

/**
 * The area a job or a card is filed under: the first area, in the page's
 * order, that one of its skills belongs to. A pool role drafted from a
 * skill family carries the family as its first skill, so it files under
 * that family's area. Null where it belongs to none.
 */
export function areaOf(skills: string[], areas: SpecializationArea[]): string | null {
  const ks = new Set(skills.map(key))
  for (const a of areas) if (a.skills.some((s) => ks.has(key(s)))) return a.name
  return null
}

export interface AreaGroup<T> {
  /** Null is the group of what no area holds, drawn last. */
  area: string | null
  items: T[]
}

/**
 * Items grouped under the areas, in the areas' order. An area with nothing
 * in it is not drawn. Nothing is dropped: what no area holds is its own
 * group, last. With no areas, one group holds everything.
 */
export function groupByArea<T>(items: T[], areas: SpecializationArea[], skillsOf: (t: T) => string[]): AreaGroup<T>[] {
  const by = new Map<string | null, T[]>()
  for (const it of items) {
    const a = areaOf(skillsOf(it), areas)
    by.set(a, [...(by.get(a) ?? []), it])
  }
  const out: AreaGroup<T>[] = []
  for (const a of areas) if (by.get(a.name)?.length) out.push({ area: a.name, items: by.get(a.name)! })
  if (by.get(null)?.length) out.push({ area: null, items: by.get(null)! })
  return out
}

export const AREA_OTHER = { board: 'Other jobs', bench: 'Other consultants' } as const
