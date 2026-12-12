/**
 * Filter with rules before you pay a model.
 *
 * The match engine took up to two hundred bench listings, deduplicated
 * them, and sent every one to the model in batches of twenty-five. Eight
 * calls per requirement, with one filter applied beforehand — "not already
 * submitted" — and nothing else.
 *
 * Everything else it needed to know first is arithmetic. Does this person
 * have any of the skills at all. Is their rate floor under the ceiling. Are
 * they free before the start date. Does their work authorization match. All
 * of that is string comparison and date comparison: free, instant, and
 * right every time.
 *
 * On a forty-person bench that is forty scored where fifteen were worth
 * scoring — roughly $53 a month becoming $140, which is the difference
 * between a business at 94% gross margin and one at 70%. On a two-hundred
 * person bench it is thirteen times worse.
 *
 * ── The rule that decides the shape of this file ─────────────────────
 *
 * Use code, not a model, wherever a rule will do. Save the model for the
 * one judgment that actually needs one — is this skill claim evidenced —
 * which is exactly what the match engine is for and exactly what these
 * rules are not.
 *
 * ── Why every drop says why ──────────────────────────────────────────
 *
 * A filter that silently removes people is indistinguishable from a filter
 * that is broken. Every drop carries its reason, the reasons are counted,
 * and the counts go on the screen — so "nobody matched" is answerable
 * without reading code.
 */


import type { Proof } from '@/lib/training/proof'
import { checkStatedTerms, perHour, ENGAGEMENT_TYPES, type EngagementType } from '@/lib/award/hire-terms'
import { range, compact, amount } from '@/lib/money-display'
import { minorPerUnit } from '@/lib/money'
import type { HeldWith } from '@/lib/counterparty'

/** How many reach the model, unless somebody says otherwise. */
export const DEFAULT_SHORTLIST = 15

/**
 * How long after the start date somebody can still be worth showing.
 *
 * A consultant free two weeks after a role starts is often still placed —
 * start dates slip more often than benches do. Beyond a month they are a
 * different conversation.
 */
const LATE_GRACE_DAYS = 30

export interface Role {
  skills: string[]
  location: string | null
  billMin: number | null
  billMax: number | null
  startDate: Date | null
  workAuth?: string | null
  /**
   * The currency the rates are in: the firm's own, since a job request
   * carries none. A rate is said in it through money's one formatter, so
   * a dong rate reads whole dong and a dollar rate keeps its cents.
   */
  currency?: string
}

export interface Candidate {
  personId: string
  name: string
  skills: string[]
  location: string | null
  workAuth: string | null
  /** The least they will work for, in cents per hour. */
  rateFloor: number | null
  availableFrom: Date | null
  /** Last time the person themselves confirmed any of this. */
  confirmedAt?: Date | null
}

export interface Kept {
  candidate: Candidate
  /** How many of the role's skills they plainly have. */
  skillHits: number
  /** Ordering hint, not a score. The score is the model's job. */
  rank: number
}

export interface Dropped {
  personId: string
  name: string
  /** One sentence, in words a recruiter would use. */
  because: string
  /** Grouped for counting: SKILLS · RATE · AVAILABILITY · WORK_AUTH · STALE */
  code: string
}

export interface Sifted {
  kept: Kept[]
  dropped: Dropped[]
  considered: number
  /** Said on the screen, so "nobody matched" is answerable. */
  summary: string
}

// ── The rules ─────────────────────────────────────────────────────────

/**
 * Skills, compared the cheap way.
 *
 * Not semantic — that is what the model is for. This only asks whether
 * there is any plain overlap at all, because somebody with none of the
 * named skills is not a borderline call the model needs to make.
 *
 * Substring both ways so "SAP FICO" matches "FICO" and "React" matches
 * "React.js". Crude on purpose: the cost of keeping one extra person is
 * one more row in a batch; the cost of dropping a real match is a
 * placement.
 */
export function skillHits(roleSkills: string[], theirs: string[]): number {
  if (roleSkills.length === 0) return 1 // nothing asked for, nothing to fail

  const mine = theirs.map(norm).filter(Boolean)
  let hits = 0

  for (const want of roleSkills.map(norm).filter(Boolean)) {
    if (mine.some((have) => have.includes(want) || want.includes(have))) hits++
  }
  return hits
}

function norm(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9+#/.]/g, '')
}

/**
 * Can they work at this rate.
 *
 * Their floor against the role's ceiling, and nothing subtler. A floor
 * above the ceiling is not a negotiation, it is a no — and finding that
 * out from a model costs money to be told what subtraction would have
 * said.
 *
 * Unknown floor stays in. A missing number is not a reason to lose
 * somebody, and half a bench has no rate recorded.
 */
export function rateWorks(role: Role, c: Candidate): boolean {
  if (c.rateFloor == null || role.billMax == null) return true
  return c.rateFloor <= role.billMax
}

/**
 * Are they free in time.
 *
 * Free before the start date, or within a month after it — start dates
 * slip more often than benches do. Unknown availability stays in.
 */
export function freeInTime(role: Role, c: Candidate): boolean {
  if (c.availableFrom == null || role.startDate == null) return true

  const latest = new Date(role.startDate)
  latest.setDate(latest.getDate() + LATE_GRACE_DAYS)
  return c.availableFrom <= latest
}

/**
 * Does the permit match.
 *
 * It no longer decides who is dropped, and that is the point.
 *
 * This used to return false on any mismatch and the caller removed the
 * person from the list without telling anybody. A role saying
 * "US citizens only" therefore erased every lawful permanent resident,
 * asylee, refugee and visa holder from a recruiter's bench, silently,
 * on the strength of a sentence somebody typed into an advert.
 *
 * In the United States that is citizenship-status discrimination under
 * INA §274B unless a law requires the restriction — and nothing here
 * records whether one does. Addendum E's own rule settles what to do
 * without that: BLOCK only where legally grounded, WARN everywhere
 * else. An ungrounded restriction is not grounded, so it warns.
 *
 * The mismatch is not lost. `lib/checks` surfaces it against the person,
 * where a recruiter sees it and decides, instead of never seeing them.
 * When Requirement carries a recorded lawful basis, this becomes a real
 * gate again by consulting `authDecision` — see lib/work-authorisation.
 */
export function authWorks(role: Role, c: Candidate): boolean {
  if (!role.workAuth) return true
  if (!c.workAuth) return true // unknown is not a no
  // Deliberately always true. Kept as a function, and kept called, so
  // the day a basis exists there is one place to change.
  return true
}

/**
 * Has anybody confirmed this record recently.
 *
 * A bench record says somebody is free at $78 and knows Java. That was
 * true three weeks ago; since then they took a contract or raised their
 * rate, and nobody updated it because updating records is nobody's job.
 * Scoring a stale record produces confident nonsense faster than a human
 * could produce it slowly.
 *
 * So an unconfirmed record is not dropped — that would hide the whole
 * bench on day one — it is pushed down the ranking, and the reason is
 * said out loud.
 */
export function staleness(c: Candidate, now: Date): number {
  if (!c.confirmedAt) return 999
  return Math.floor((now.getTime() - c.confirmedAt.getTime()) / 86400000)
}

// ── The sift ──────────────────────────────────────────────────────────

/**
 * Two hundred in, fifteen out, and a reason for every one of the other
 * hundred and eighty-five.
 */
export function sift(
  role: Role,
  candidates: Candidate[],
  opts: { shortlist?: number; now?: Date } = {}
): Sifted {
  const shortlist = opts.shortlist ?? DEFAULT_SHORTLIST
  const now = opts.now ?? new Date()

  const kept: Kept[] = []
  const dropped: Dropped[] = []

  for (const c of candidates) {
    const hits = skillHits(role.skills, c.skills)

    if (hits === 0) {
      dropped.push({
        personId: c.personId,
        name: c.name,
        code: 'SKILLS',
        because: `none of ${role.skills.slice(0, 3).join(', ')}`,
      })
      continue
    }

    if (!rateWorks(role, c)) {
      dropped.push({
        personId: c.personId,
        name: c.name,
        code: 'RATE',
        because: `wants ${compact(c.rateFloor ?? 0, role.currency ?? 'USD')}, the job tops out at ${compact(role.billMax ?? 0, role.currency ?? 'USD')}`,
      })
      continue
    }

    if (!freeInTime(role, c)) {
      dropped.push({
        personId: c.personId,
        name: c.name,
        code: 'AVAILABILITY',
        because: `not free until ${c.availableFrom!.toISOString().slice(0, 10)}`,
      })
      continue
    }

    // No `continue` here any more. A work authorization mismatch is a
    // thing to show a recruiter, not a reason to make somebody vanish.
    if (!authWorks(role, c)) {
      dropped.push({
        personId: c.personId,
        name: c.name,
        code: 'WORK_AUTH',
        because: `the job needs ${role.workAuth}, they are ${c.workAuth}`,
      })
      continue
    }

    kept.push({ candidate: c, skillHits: hits, rank: 0 })
  }

  // Order before cutting. More skills first; a fresher record wins a tie,
  // because between two equal people the one who answered a text last week
  // is the one who is actually there.
  kept.sort((a, b) => {
    if (b.skillHits !== a.skillHits) return b.skillHits - a.skillHits
    return staleness(a.candidate, now) - staleness(b.candidate, now)
  })
  kept.forEach((k, i) => (k.rank = i + 1))

  const overflow = kept.slice(shortlist)
  for (const o of overflow) {
    dropped.push({
      personId: o.candidate.personId,
      name: o.candidate.name,
      code: 'SHORTLIST',
      because: `ranked ${o.rank}, and only the top ${shortlist} are scored`,
    })
  }

  const final = kept.slice(0, shortlist)

  return {
    kept: final,
    dropped,
    considered: candidates.length,
    summary: summarize(candidates.length, final.length, dropped),
  }
}

/**
 * Said on the screen.
 *
 * "Nobody matched" is not an answer a recruiter can do anything with. This
 * says what went where, so the next move is obvious — widen the rate, drop
 * a skill, or accept a later start.
 */
export function summarize(considered: number, kept: number, dropped: Dropped[]): string {
  if (considered === 0) return 'Nobody on the bench yet.'

  const counts = new Map<string, number>()
  for (const d of dropped) counts.set(d.code, (counts.get(d.code) ?? 0) + 1)

  const said: string[] = []
  const label: Record<string, string> = {
    SKILLS: 'no overlapping skills',
    RATE: 'priced above the job',
    AVAILABILITY: 'not free in time',
    WORK_AUTH: 'wrong work authorization',
    SHORTLIST: 'ranked below the cut',
  }

  for (const code of ['SKILLS', 'RATE', 'AVAILABILITY', 'WORK_AUTH', 'SHORTLIST']) {
    const n = counts.get(code)
    if (n) said.push(`${n} ${label[code]}`)
  }

  if (kept === 0) {
    return `Nobody fits out of ${considered}: ${said.join(', ')}.`
  }

  return said.length > 0
    ? `${kept} of ${considered} worth scoring — ${said.join(', ')}.`
    : `${kept} of ${considered} worth scoring.`
}

// ── Reading the bench answer — one door ───────────────────────────────

/**
 * What `/api/bench` said, turned into rows.
 *
 * ── The bug this exists to stop coming back ──────────────────────────
 *
 * `/api/bench` answers `{ data: { tiers, totals } }`. Two screens read
 * that answer and each worked out the shape for itself. The bench page
 * read `data.tiers` and flattened it correctly. The training page read
 * `data.listings` — a key the route has never returned in its life — and
 * so received an empty array on every firm that ever existed. It then
 * reported "Bench consultants 0 with skills listed" over a bench of five
 * fully skilled people, and computed a skill gap from that zero.
 *
 * Nobody noticed because the failure was silent and confident. A missing
 * key in JavaScript is `undefined`, `undefined ?? []` is `[]`, and `[]`
 * counts to nought without complaint. So the one page in the product
 * about developing people reported that no consultant anywhere had a
 * skill, for every supplier, and looked like an honest empty state.
 *
 * Two rules follow, and they are why this is a function rather than four
 * lines in each page:
 *
 * **One door.** Every screen that reads the bench reads it here. Two
 * screens on one menu must not disagree about the same firm's bench, and
 * the only way to guarantee that is for them to ask the same code.
 *
 * **An answer that cannot be read is not an answer of zero.** Where the
 * shape is not what this understands, the reading fails and says so, and
 * the screen shows a sentence rather than a number. A plausible wrong
 * number is worse than a blank, because nobody audits good news.
 */
export interface BenchRow {
  /** The listing, which is what the row actually is. */
  listingId: string
  tier: 'RETAINED' | 'MARKETING'
  /** INVITED · GRANTED · DECLINED — whether they agreed to be marketed. */
  consent: string | null
  /**
   * How far the listing reaches — NOBODY · FIRM_ONLY · NETWORK — and the
   * sentence that says so, as the route computed them from the consent
   * and the tier (`whoSees` in lib/shared-consultant). Null where the
   * route did not say, which a screen shows as a blank, never a guess.
   */
  reach: string | null
  reachSays: string | null
  consultantId: string
  personId: string
  name: string
  email: string | null
  headline: string | null
  skills: string[]
  location: string | null
  workAuth: string | null
  /** Cents per hour. Undefined where the reader may not see cost. */
  rateMin: number | null
  rateMax: number | null
  /** ISO, as the route sent it. Parsed by whoever needs a date. */
  availableFrom: string | null
  /** When they are free, as the route read it off the work (`whenFree`). Null where the route did not say. */
  free: Free | null
  /** The stay they chose on this bench, in a line (`stayRow`). Null for somebody who has not said yes. */
  stay: string | null
  visibility: string
  grantedAt: string
  /** Whose bench this listing lives on — your own firm, or a partner's. */
  companyId: string
  companyName: string
  /** On a partner's bench, why this person is already the reader's (`alreadyOursSays`). Null otherwise. */
  oursSays: string | null
  /**
   * Whether the one bench list (`benchAt`) names them today, as the route
   * sent it; null where the route did not read it (a partner's bench, a
   * person's own listings). The tile counts that list, so the row reads it
   * too (`freeOnTheBench`).
   */
  onBenchToday: boolean | null
  /**
   * Whether the address on her record is one no email can reach (a
   * sample person), as the route read it (`demoEmail`). Such a row offers
   * no Resend and no Copy link: there is nobody to send it to.
   */
  sample: boolean
  /** Where she was trained at this firm, read by the route only while the plugin is on. Null otherwise. */
  proof: Proof | null
  /** Her public page, where she switched it on and said yes to this listing (decision 213). */
  publicPage?: string | null
}

export type BenchReading =
  | {
      ok: true
      /** Everybody on the bench: a live listing they said yes to. */
      rows: BenchRow[]
      retained: number
      marketing: number
      /**
       * Asked and not on the bench: invited and not answered, or said no.
       * Never counted with `rows` and never offered to anything that sells
       * or asks for papers (`onTheBench`).
       */
      asked: BenchRow[]
      /**
       * Who is on the firm's bench today by the one list (`benchAt`) that
       * Consultants, Today and Ask Etyme read; null where the route did not
       * read it (a partner's bench, a person's own listings).
       */
      onBench: number | null
      why: null
    }
  /**
   * The shape was not understood. `rows` is empty and must not be read as
   * a count of anything — `why` is what goes on the screen instead.
   */
  | { ok: false; rows: []; retained: null; marketing: null; asked: []; onBench: null; why: string }

function unreadable(why: string): BenchReading {
  return { ok: false, rows: [], retained: null, marketing: null, asked: [], onBench: null, why }
}

/**
 * Whether a listing puts somebody on the bench.
 *
 * Only a live yes does. The screen walk of 2026-10-22 found a person who
 * had only been invited reading as on the bench, with a free date and a
 * tier, and a firm could ask her for papers before she had said a word.
 * An invitation is the firm's question; the listing is hers only once she
 * answers it, and only while it is neither taken back nor run out.
 *
 * A firm's own employees are not listings and do not pass through here:
 * the employment is the consent, and they are read from the payroll
 * (`rosterFor` in app/api/bench).
 */
export function onTheBench(listing: {
  state: string
  revokedAt: Date | string | null
  lapsedAt?: Date | string | null
}): boolean {
  return listing.state === 'GRANTED' && !listing.revokedAt && !listing.lapsedAt
}

/** The heading over the people a firm asked who are not on its bench. */
export const ASKED_HEADING = 'Asked, not on your bench'

/**
 * One line for somebody a firm asked onto its bench who is not on it.
 *
 * Said apart from the bench, because a name in the bench list reads as
 * somebody the firm may market, match or ask for papers, and only her
 * yes makes that true.
 */
export function askedSays(consent: string | null): string {
  if (consent === 'DECLINED') return 'Said no. Not on your bench, and not asked for anything.'
  return 'Not answered yet. Not on your bench until they say yes.'
}

// ── One bench, counted once (the second Tapin walk, 2026-10-30) ────────
//
// Tapin's bench read one number on Consultants, another on Today and
// Ask Etyme. Today and Ask Etyme read `benchAt` (app/api/today/reads):
// a live yes or employment here, and not on a project of this firm's
// today. Consultants counted its own way: every record with a listing
// not taken back, so somebody asked and not answered, somebody who said
// no and somebody on a project all sat in its figures, and its
// "Retained · on bench" counted a tier, not a bench. So Consultants now
// reads `benchAt` for its count, and each row says where it stands
// against that one list.

/** Where one consultant record stands against the firm's one bench list. */
export type BenchStanding = 'ON_BENCH' | 'ON_A_PROJECT' | 'ASKED' | 'SAID_NO' | 'EMPLOYED' | 'INTERNAL_STAFF'

/**
 * Where a record stands, read from `benchAt`'s answer and the firm's
 * own listing. Pure.
 *
 * `onBench` is whether `benchAt` named the person, or null where this
 * seat does not read the bench; a null never guesses "on a project".
 * Somebody `benchAt` names is on the bench whatever their listing says,
 * because employment is a consent of its own. Otherwise an unanswered
 * ask and a no say so; a live yes `benchAt` did not name is on a project
 * here (a listing's yes always dates a spell, so only a running line
 * takes them off it); and an employee with no listing is employed here.
 */
export function benchStanding(o: { onBench: boolean | null; listingState: string | null; internal?: boolean; placed?: boolean }): BenchStanding | null {
  // Internal staff first: never on the bench, whatever a listing says (D-004).
  if (o.internal) return 'INTERNAL_STAFF'
  // A live placement today, through any firm's line, reads placed whatever
  // her invitation's state (Pax, 2026-12-02; record 77). The listing itself
  // is only read here, never changed: her consent stays where she left it.
  // The ruling is about a listing; the firm's own employee with no listing
  // still reads employed here, as below.
  if (o.placed && o.listingState != null) return 'ON_A_PROJECT'
  if (o.onBench === true) return 'ON_BENCH'
  if (o.listingState === 'INVITED') return 'ASKED'
  if (o.listingState === 'DECLINED') return 'SAID_NO'
  if (o.onBench === null) return null
  return o.listingState === 'GRANTED' ? 'ON_A_PROJECT' : 'EMPLOYED'
}

/** The words a row reads for its standing. */
export const STANDING_WORD: Record<BenchStanding, string> = {
  ON_BENCH: 'On the bench',
  // The Bench page's words for the same state ("On a placement until …",
  // `whenFree`), so one person reads one phrase on both pages (batch five walk).
  ON_A_PROJECT: 'On a placement',
  ASKED: 'Asked, not answered',
  SAID_NO: 'Said no',
  EMPLOYED: 'Employed here',
  INTERNAL_STAFF: 'Internal staff',
}

/**
 * Whether a seat reads the bench count on Consultants: where the Today
 * page shows it (`todayReads(...).bench` in lib/today-page, passed in),
 * and never at a client, which has no bench of its own (Ask Etyme says
 * the same). Pure.
 */
export function consultantsReadBench(todayBench: boolean, companyKind: string | null): boolean {
  return todayBench && companyKind !== 'CLIENT'
}

/** Every value we accept for a tier, so a new tier fails loudly rather than vanishing. */
const TIERS = ['RETAINED', 'MARKETING'] as const

export function readBench(payload: unknown): BenchReading {
  if (payload == null || typeof payload !== 'object') {
    return unreadable('The bench did not answer. Nothing is counted here rather than counted as nothing.')
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const data = (payload as any).data
  if (data == null || typeof data !== 'object') {
    return unreadable('The bench answered without a body this page understands, so no count is shown.')
  }

  const tiers = data.tiers
  if (tiers == null || typeof tiers !== 'object' || Array.isArray(tiers)) {
    return unreadable(
      'The bench answered in a shape this page does not understand — it expects the ' +
        'listings grouped by tier. No number is shown, because a zero here would be invented.'
    )
  }

  const rows: BenchRow[] = []
  const asked: BenchRow[] = []
  let unreadableRows = 0

  for (const tier of Object.keys(tiers)) {
    const listings = tiers[tier]
    if (listings == null) continue
    if (!Array.isArray(listings)) {
      return unreadable(`The bench answered with a "${tier}" group that is not a list of people, so nothing is counted.`)
    }
    if (!(TIERS as readonly string[]).includes(tier)) {
      return unreadable(
        `The bench answered with a tier this page has never heard of ("${tier}"). ` +
          'It is not counted and it is not ignored — somebody has to decide what it means.'
      )
    }

    for (const l of listings) {
      const row = benchRowOf(l, tier as 'RETAINED' | 'MARKETING')
      if (!row) {
        unreadableRows++
        continue
      }
      // A route that still files an unanswered invitation under a tier is
      // read as asking, never as somebody on the bench.
      if (row.consent === 'INVITED' || row.consent === 'DECLINED') asked.push(row)
      else rows.push(row)
    }
  }

  // Asked and not answered, or said no. Read with the same rule as the
  // bench itself, and kept apart from it, so nobody counts them as on it.
  if (data.asked != null) {
    if (!Array.isArray(data.asked)) {
      return unreadable('The bench answered with a list of people asked that is not a list, so nothing is counted.')
    }
    for (const l of data.asked) {
      const tier = l?.tier === 'RETAINED' ? 'RETAINED' : 'MARKETING'
      const row = benchRowOf(l, tier)
      if (!row) {
        unreadableRows++
        continue
      }
      asked.push(row)
    }
  }

  // A reader that silently drops people is indistinguishable from a
  // broken one — the rule this whole file is built on. So a row that
  // cannot be read fails the whole reading rather than shortening it,
  // because a bench of five showing four is the bug nobody reports.
  if (unreadableRows > 0) {
    return unreadable(
      `The bench answered with ${unreadableRows} ` +
        `${unreadableRows === 1 ? 'row' : 'rows'} this page could not read, so no count is shown. ` +
        'A short list read as a whole one is worse than no list.'
    )
  }

  return {
    ok: true,
    rows,
    retained: rows.filter((r) => r.tier === 'RETAINED').length,
    marketing: rows.filter((r) => r.tier === 'MARKETING').length,
    asked,
    onBench: typeof data.totals?.onBench === 'number' ? data.totals.onBench : null,
    why: null,
  }
}

/** One listing as a row, or null where it cannot be read. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function benchRowOf(l: any, tier: 'RETAINED' | 'MARKETING'): BenchRow | null {
  const person = l?.consultant?.person
  if (!l?.id || !l?.consultant?.id || !person?.id || typeof person?.name !== 'string') return null
  return {
    listingId: String(l.id),
    tier,
    consent: typeof l.consent === 'string' ? l.consent : null,
    reach: typeof l.reach === 'string' ? l.reach : null,
    reachSays: typeof l.reachSays === 'string' ? l.reachSays : null,
    consultantId: String(l.consultant.id),
    personId: String(person.id),
    name: person.name,
    email: typeof person.email === 'string' ? person.email : null,
    headline: l.consultant.headline ?? null,
    skills: Array.isArray(l.consultant.skills) ? l.consultant.skills.filter((s: unknown) => typeof s === 'string') : [],
    location: l.consultant.location ?? null,
    workAuth: l.consultant.workAuth ?? null,
    rateMin: typeof l.rateMin === 'number' ? l.rateMin : null,
    rateMax: typeof l.rateMax === 'number' ? l.rateMax : null,
    availableFrom: l.consultant.availableFrom ?? null,
    free:
      l.free && typeof l.free === 'object' && typeof l.free.state === 'string' && typeof l.free.says === 'string'
        ? { state: l.free.state, on: typeof l.free.on === 'string' ? l.free.on : null, says: l.free.says, startsOn: typeof l.free.startsOn === 'string' ? l.free.startsOn : null }
        : null,
    stay: typeof l.stay === 'string' ? l.stay : null,
    visibility: typeof l.consultant.visibility === 'string' ? l.consultant.visibility : 'INTERNAL',
    grantedAt: typeof l.grantedAt === 'string' ? l.grantedAt : '',
    companyId: String(l.company?.id ?? ''),
    companyName: String(l.company?.name ?? ''),
    oursSays: typeof l.oursSays === 'string' ? l.oursSays : null,
    onBenchToday: typeof l.onBenchToday === 'boolean' ? l.onBenchToday : null,
    sample: l.sample === true,
    proof: l.proof && typeof l.proof === 'object' && Array.isArray(l.proof.scores) ? (l.proof as Proof) : null,
    publicPage: typeof l.publicPage === 'string' && l.publicPage.startsWith('/c/') ? l.publicPage : null,
  }
}

/**
 * When a row on the firm's own bench is free, read against the one bench
 * list the tile counts (fix list, layer five, e). The tile counted
 * `benchAt` while each row read `whenFree` alone, so somebody placed
 * today read "Free now" under a tile that did not count them.
 *
 *  - Named by `benchAt`, with a placement papered to start: both, in one
 *    line.
 *  - Not named by `benchAt`, and `whenFree` reads a placement running
 *    today (at any firm): the placement words `whenFree` wrote.
 *  - Not named by `benchAt` for any other reason: what `whenFree` read,
 *    and that the tile does not count her today. Never "On a placement"
 *    over somebody with no placement (the reader of a626b0b18, item 2).
 *  - Otherwise what `whenFree` read. Pure.
 */
export function freeOnTheBench(free: Free | null, onBenchToday: boolean | null): Free | null {
  // On the bench today with a placement papered to start: both, in one
  // line (layer five, 13), never "Starts a placement" alone over somebody
  // the tile counts as on the bench.
  if (onBenchToday === true && free && free.state === 'PLACED' && free.startsOn) {
    return { ...free, says: `On the bench · ${free.says.charAt(0).toLowerCase()}${free.says.slice(1)}` }
  }
  if (onBenchToday !== false) return free
  // A placement running today: `whenFree`'s own words.
  if (free && placedToday(free)) return free
  if (!free) return { state: 'UNKNOWN', on: null, says: NOT_COUNTED_TODAY }
  return { ...free, says: `${free.says} · ${NOT_COUNTED_TODAY.charAt(0).toLowerCase()}${NOT_COUNTED_TODAY.slice(1)}` }
}

/** Whether `whenFree` read a placement running today: placed, and not one still to start. Pure. */
export function placedToday(free: Free): boolean {
  return free.state === 'PLACED' && !free.startsOn
}

/** The row's words where `benchAt` leaves out somebody `whenFree` reads no placement for today. */
export const NOT_COUNTED_TODAY = 'Not counted on the bench today'

/**
 * Where the bench's Submit takes the reader, for the people chosen.
 *
 * It opened the submit form and dropped who was chosen, so a recruiter
 * ticked somebody on the bench and then had to find them again in a
 * picker. The form takes one person (`/dashboard/submissions?new=1&person=`),
 * so one person goes through by id.
 *
 * More than one is refused in a sentence rather than opened with the
 * first and the rest silently lost: a recruiter who ticked three and
 * submitted one would believe all three went. Nobody is sent forward
 * who has not agreed to be marketed by this firm — said here, before
 * the form, rather than as a refusal after it.
 */
export function submitLink(
  chosen: { personId: string; name: string; consent?: string | null }[]
): { ok: true; href: string } | { ok: false; says: string } {
  if (chosen.length === 0) {
    return { ok: false, says: 'Choose the person to put forward first.' }
  }
  if (chosen.length > 1) {
    return {
      ok: false,
      says:
        `You chose ${chosen.length} people. A submission is one person to one job, so put them forward ` +
        'one at a time: choose one and press Submit.',
    }
  }
  const [p] = chosen
  if (p.consent && p.consent !== 'GRANTED') {
    return {
      ok: false,
      says:
        p.consent === 'DECLINED'
          ? `${p.name} declined to be marketed by you, so they cannot be put forward.`
          : `${p.name} has not answered your invitation yet. Nobody is put forward until they say yes.`,
    }
  }
  return { ok: true, href: `/dashboard/submissions?new=1&person=${encodeURIComponent(p.personId)}` }
}

/** Said on Bench where the seat does not read pay, in place of what the bench costs. */
export const BURN_READ_BY = 'What the bench costs is read by payroll and finance'

/**
 * What an "Add to application" sends, from what the screen shows and what
 * the person typed — two figures where the person comes through a
 * supplier, because putting a supplier's person forward is two prices:
 * what the supplier charges you (from its listing, where it said) and
 * what you bill. Dollars an hour in, cents out, as `Submission.rate` is.
 * Refused in a sentence rather than sent to a door that would refuse it.
 */
export function submitFields(
  action: { rate: number | null; payRate: number | null; offeredBy: string | null },
  typed: { bill?: string | null; pay?: string | null },
  names: { person: string; firm: string },
  /** The currency the rates are typed in; its own exponent turns them into minor units. */
  currency: string = 'USD'
): { ok: true; rate: number; payRate: number | null } | { ok: false; says: string } {
  const read = (t: string | null | undefined, fallback: number | null) => {
    if (t != null && t.trim() !== '') {
      const n = Number(t)
      return Number.isFinite(n) && n > 0 ? Math.round(n * minorPerUnit(currency)) : NaN
    }
    return fallback
  }
  const rate = read(typed.bill, action.rate)
  if (rate == null || Number.isNaN(rate)) {
    return { ok: false, says: `Say the hourly rate you bill for ${names.person}.` }
  }
  if (!action.offeredBy) return { ok: true, rate, payRate: null }
  const payRate = read(typed.pay, action.payRate)
  if (payRate == null || Number.isNaN(payRate)) {
    return { ok: false, says: `Say what ${names.firm} charges you an hour for ${names.person}. Its listing does not say.` }
  }
  return { ok: true, rate, payRate }
}

/**
 * What an edit of a person's record sends from the consultant page: the
 * skills, the day they are free and, for a desk that reads pay, the
 * lowest rate they take. Dollars an hour in, cents out; a blank free
 * date clears it, a blank skills box is none. The rate floor is a pay
 * figure, so a desk that does not read pay cannot send one — refused in a
 * sentence rather than sent to a door that refuses it.
 */
export function profileEditBody(
  typed: { skills: string; availableFrom: string; rateFloor: string; name?: string; phone?: string },
  mayRate: boolean,
  /** The currency the rate is typed in; its own exponent turns it into minor units. */
  currency: string = 'USD'
): { ok: true; body: { skills: string[]; availableFrom: string | null; rateFloor?: number | null; name?: string; phone?: string | null } } | { ok: false; says: string } {
  const skills = [...new Set(typed.skills.split(',').map((x) => x.trim().replace(/\s+/g, ' ')).filter(Boolean))]
  const day = typed.availableFrom.trim()
  if (day && !/^\d{4}-\d{2}-\d{2}$/.test(day)) return { ok: false, says: 'Say the free date as a day on the calendar.' }
  const body: { skills: string[]; availableFrom: string | null; rateFloor?: number | null; name?: string; phone?: string | null } = { skills, availableFrom: day || null }
  // Decision 211: the name is editable on the record, its spaces kept.
  if (typed.name !== undefined) {
    const name = typed.name.trim().replace(/\s+/g, ' ')
    if (name.length < 2) return { ok: false, says: 'Type their full name, first and last.' }
    body.name = name
  }
  if (typed.phone !== undefined) body.phone = typed.phone.trim() || null
  const rate = typed.rateFloor.trim()
  if (rate) {
    if (!mayRate) return { ok: false, says: 'The lowest rate somebody takes is pay, set by payroll, finance or the person.' }
    const n = Number(rate)
    if (!Number.isFinite(n) || n <= 0) return { ok: false, says: 'Say the lowest hourly rate as a number of dollars.' }
    body.rateFloor = Math.round(n * minorPerUnit(currency))
  } else if (mayRate) {
    body.rateFloor = null
  }
  return { ok: true, body }
}

/**
 * The word a person reads for a value the database holds. A screen never
 * prints an enum (CLAUDE.md, "Explain in a sentence, not a code"); an
 * unknown value is spelled out in lower case rather than shouted.
 */
const WORDS: Record<string, string> = {
  // Bench tiers — the firm's choice of how far a listing reaches.
  RETAINED: 'Kept to us', MARKETING: 'Shown to our partners', // the same pair as TIER_WORD below
  // Submission kinds — who holds the person.
  BENCH: 'Our bench', NETWORK: "A partner's bench", INTERNAL: 'Our employee', CONSENT: 'Asked them first',
  // Profile visibility.
  INTERNAL_ONLY: 'Inside the firm', FEED: 'On their own page', CLIENT_VISIBLE: 'Clients may see', VERIFIED: 'Checked by a firm',
  // Listing consent.
  INVITED: 'Asked, not answered', GRANTED: 'Said yes', DECLINED: 'Said no',
}

export function wordFor(value: string | null | undefined): string {
  if (!value) return 'Not set'
  const w = WORDS[value]
  if (w) return w
  const plain = value.toLowerCase().replace(/_/g, ' ')
  return plain.charAt(0).toUpperCase() + plain.slice(1)
}

// ── Who is free — one door for every bench page ───────────────────────

/** A line of work on the record for this person, at any firm. */
export interface FreeLine {
  startsOn: Date | null
  endsOn: Date | null
  /** Papered or running: PENDING_VERIFICATION · VERIFIED · IN_PROGRESS · PAUSED. ENDED and CANCELLED are not passed. */
  state: string
}

export type FreeState = 'NOW' | 'FROM' | 'PLACED' | 'UNKNOWN'

export interface Free {
  state: FreeState
  /** The first day they can start elsewhere, as YYYY-MM-DD. Null where nothing says. */
  on: string | null
  /** The word for the row: "Free now", "Free from Nov 15, 2026", "On a placement until Oct 26, 2026". */
  says: string
  /** Where a papered line has not begun: its first day, YYYY-MM-DD. Absent otherwise. */
  startsOn?: string | null
}

/** The states of a line that is papered or running — the ones that make somebody not free. */
export const LIVE_STATES: readonly string[] = ['PENDING_VERIFICATION', 'VERIFIED', 'IN_PROGRESS', 'PAUSED']

const DAY_MS_FREE = 86_400_000
const midnight = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()))
const isoOf = (d: Date) => midnight(d).toISOString().slice(0, 10)
const dayAfter = (d: Date) => new Date(midnight(d).getTime() + DAY_MS_FREE)
const shortDay = (d: Date) =>
  d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })

/**
 * When somebody on a bench is free, read off the work.
 *
 * The bench rows, the matches and the training funnel each read a free
 * date of their own — the profile's `availableFrom`, which nobody keeps —
 * while Bench profit read the contracts. So one page said "Available
 * Unknown, Available now 0" over three people another page said were on
 * the bench today, and two people placed at a client read as marketed
 * and free (bench tester, 2026-10-01). This is the one answer:
 *
 *   on a placement now       not free; free from the day after it ends,
 *                            or "no end date on record"
 *   a placement papered      not free; it starts on its day
 *   nothing running          free from the later of their own free date
 *                            and the day after their last placement; free
 *                            now where that day has come, or where they
 *                            are on a bench they agreed to and nothing on
 *                            the record says otherwise
 *   nothing at all           unknown, and never called free
 *
 * Pure. The caller passes every papered or running line for the person
 * — at any firm, because a person placed through somebody else is not
 * free either — and never their ended ones beyond the latest end.
 */
export function whenFree(input: {
  lines: FreeLine[]
  /** The last day of the latest placement that has ended, if any. */
  lastEnded?: Date | null
  /** The day they say they are free from, on their own profile. */
  availableFrom: Date | null
  /** The day they agreed to be on this bench. Null where they have not. */
  onBenchSince: Date | null
  now: Date
}): Free {
  const today = midnight(input.now)
  const papered = (l: FreeLine) => LIVE_STATES.includes(l.state)
  const running = input.lines.filter(
    (l) =>
      papered(l) &&
      (l.startsOn == null || midnight(l.startsOn) <= today) &&
      (l.endsOn == null || midnight(l.endsOn) >= today)
  )
  if (running.length > 0) {
    if (running.some((l) => l.endsOn == null)) {
      return { state: 'PLACED', on: null, says: 'On a placement with no end date on record' }
    }
    const last = running.reduce((a, l) => (l.endsOn! > a ? l.endsOn! : a), running[0].endsOn!)
    return { state: 'PLACED', on: isoOf(dayAfter(last)), says: `On a placement until ${shortDay(last)}` }
  }
  const next = input.lines
    .filter((l) => papered(l) && l.startsOn != null && midnight(l.startsOn) > today)
    .sort((a, b) => a.startsOn!.getTime() - b.startsOn!.getTime())[0]
  if (next) {
    return { state: 'PLACED', on: null, says: `Starts a placement on ${shortDay(next.startsOn!)}`, startsOn: isoOf(next.startsOn!) }
  }

  const candidates: Date[] = []
  if (input.availableFrom) candidates.push(midnight(input.availableFrom))
  if (input.lastEnded) candidates.push(dayAfter(input.lastEnded))
  if (candidates.length === 0) {
    return input.onBenchSince
      ? { state: 'NOW', on: isoOf(today), says: 'Free now' }
      : { state: 'UNKNOWN', on: null, says: 'Free date not on record' }
  }
  const from = new Date(Math.max(...candidates.map((d) => d.getTime())))
  if (from <= today) return { state: 'NOW', on: isoOf(today), says: 'Free now' }
  return { state: 'FROM', on: isoOf(from), says: `Free from ${shortDay(from)}` }
}

// ── What a row says under a person's name ─────────────────────────────

/**
 * The line under a person's name on a bench.
 *
 * Their headline where they have one. Where they do not, their own
 * firm's bench may show the email it holds for them — they are its
 * people — but a partner's bench never does: an address on a partner's
 * row is a way to go round the firm that marketed them (bench tester,
 * 2026-10-01). Their skills stand in, or a plain "No headline yet".
 */
export function benchSubtitle(row: { headline: string | null; email: string | null; skills: string[] }, ownBench: boolean): string {
  if (row.headline && row.headline.trim()) return row.headline
  if (ownBench && row.email) return row.email
  if (row.skills.length > 0) return row.skills.slice(0, 3).join(' · ')
  return 'No headline yet'
}

// ── Who may open a bench ──────────────────────────────────────────────

/**
 * Whether this seat may browse a bench at all.
 *
 * A client never does. CLAUDE.md, "How bench reaches a job": bench comes
 * to a client through matching on its own job request, and never as a
 * page of named people with rates. Only the client's own payroll — its
 * own staff, which the document desks read — stays open to it.
 */
export function mayBrowseBench(
  r: {
    companyKind: string | null
    scope: string
    /**
     * Whether this seat can open a job request and so press Find matches.
     * A client's seat with no desk cannot, and an instruction it cannot
     * follow is not an answer (sign-up walk round six, 14). Left out, the
     * route's own refusal is unchanged: it is read by whoever asked.
     */
    opensJobRequests?: boolean
    companyName?: string | null
  }
): { ok: true } | { ok: false; code: 'CLIENT'; says: string } {
  if (r.companyKind === 'CLIENT' && r.scope !== 'payroll' && r.scope !== 'mine') {
    if (r.opensJobRequests === false) {
      return {
        ok: false,
        code: 'CLIENT',
        says:
          'A bench is a supplier’s own people, and a client does not browse one. Bench reaches ' +
          `${r.companyName ?? 'your company'} through matching on its job requests, and job requests are not part ` +
          'of your seat. Ask your company’s owner if you need them.',
      }
    }
    return {
      ok: false,
      code: 'CLIENT',
      says:
        'A bench is a supplier’s own people, and a client does not browse one. People reach your job ' +
        'requests through matching, from your suppliers first — open a job request and press Find matches.',
    }
  }
  return { ok: true }
}

/**
 * What a company's page answers somebody signed in at no company — a
 * candidate who signed up on her own and is on nobody's bench. Never a
 * system phrase ("Active context must be associated with a company") and
 * never a firm she does not have ("the bench at your firm"): whose page it
 * is, and where her own work is (sign-up walk round six, 9).
 */
export function notAtACompany(thing: string): string {
  return `This is a company’s ${thing}, and you are not signed in at a company. Your own work is under Your work.`
}

/**
 * What a bench answers a seat that does not read people, in a sentence.
 * With no firm at all, the no-company sentence: there is no "bench at
 * your firm" to be refused.
 */
export function benchClosedSays(firm: string | null | undefined): string {
  if (!firm) return notAtACompany('bench')
  return (
    `The bench at ${firm} is read by the people who work with candidates — the recruiters, the resource ` +
    'manager, HR and the owner. Your seat is not one of them. Ask whoever manages roles there.'
  )
}

/**
 * The one sentence the Bench page draws alone, or null where the page is
 * the reader's to see. A refused page is its sentence and nothing above it
 * — no "Bench" heading and no "People who granted you a listing" over a
 * seat that may not open it (sign-up walk round seven, 6: Sam, a desk-less
 * Member at a supplier, and Karthik, a worker at an integrator, both read
 * the page's own prose above the refusal).
 *
 * Nothing is decided while the session is still loading, so a seat that
 * will be let in is never refused for the second before it is known.
 */
export function benchPageClosed(r: {
  loading: boolean
  /** Null for somebody signed in at no company. */
  company: { name: string } | null
  client: { ok: true } | { ok: false; says: string }
  readsBench: boolean
  readsProfit: boolean
}): string | null {
  if (r.loading) return null
  if (r.company == null) return benchClosedSays(null)
  if (!r.client.ok) return r.client.says
  if (!r.readsBench && !r.readsProfit) return benchClosedSays(r.company.name)
  return null
}

// ── The tier, in one set of words ─────────────────────────────────────

/**
 * The firm's two choices for a listing, named once. The Consultants page
 * said "Kept to us" and "Shown to our partners" while Bench said
 * "Retained" and "Marketing" for the same two things (bench tester,
 * 2026-10-01). These are the words, everywhere; `wordFor` reads them.
 */
export const TIER_WORD = { RETAINED: 'Kept to us', MARKETING: 'Shown to our partners' } as const

// ── What adding a consultant says ─────────────────────────────────────

/**
 * The sentence after a firm adds somebody. Adding them also asks them to
 * join the firm's bench — a consultant a firm adds is marketed by
 * default, and nothing reaches past the firm until they say yes — so the
 * sentence says the invitation went, where it went, and what follows.
 */
/**
 * How a bench invitation went out (second onboarding walk, 2026-10-27).
 * "The invitation went by email" was said where no email can leave this
 * deployment; the link was then kept nowhere a person could pass it on.
 *
 *  - EMAILED     an email provider is set up and the address is on record
 *  - KEPT        no provider is set up: nothing is emailed, and the firm
 *                copies the link from Bench (the same link is also kept on
 *                the notice for Etyme staff, `recordedBody` in
 *                lib/notify/account-mail)
 *  - NO_ADDRESS  nobody to send it to
 *  - NO_LINK     the link could not be built here
 */
export type InviteMail = 'EMAILED' | 'KEPT' | 'NO_ADDRESS' | 'NO_LINK'

export function inviteMail(f: { url: string; email: string | null; mailOn: boolean }): InviteMail {
  if (!f.url) return 'NO_LINK'
  if (!f.email) return 'NO_ADDRESS'
  return f.mailOn ? 'EMAILED' : 'KEPT'
}

/**
 * Said where no email can be sent, to the seat that asked. It read "the
 * invitation link is kept on the notice for staff to pass on", and a
 * first-time office manager could not tell which notice or which staff
 * (walk, 2026-11-14). What she can do is press Copy link on the Bench
 * row, which every seat that may ask may press (`consultants.write`, the
 * nudge door's own gate). The sentence carries no link itself.
 */
export const INVITE_LINK_KEPT_SAYS =
  'No email can be sent from here yet. Press Copy link beside their name on Bench, then send it to them yourself.'

/**
 * The same fact on the activity log, which more seats read than may press
 * Copy link, so it says what happened and where the link is, not an order.
 */
export const INVITE_NOT_EMAILED_LOG =
  'No email can be sent from here yet, so none went. The invitation link can be copied from Bench.'

/**
 * The Pay rate column's figure: what the firm stated it would pay the
 * person, in cents an hour, or null. Never a listing's rate range, which
 * is what a client is billed (Maya read "$50/hr" under Pay where her pay
 * was $42, second onboarding walk).
 */
export function payShown(listing: { termsPayRateCents?: number | null } | null | undefined): number | null {
  return listing?.termsPayRateCents ?? null
}

export function addedSays(f: { name: string; firm: string; tier: 'RETAINED' | 'MARKETING'; emailed: boolean; kept?: boolean }): string {
  const asked = f.emailed
    ? `${f.firm} has emailed them to ask if they will join its bench.`
    : f.kept
      ? `${f.firm} asked them to join its bench. ${INVITE_LINK_KEPT_SAYS}`
      : `${f.firm} will ask them to join its bench; no email address is on record to send the ask, so copy the link from Bench.`
  const reach =
    f.tier === 'MARKETING'
      ? 'Once they say yes they are shown to your partners.'
      : 'Once they say yes they are kept to you, shown to no partner.'
  return `${f.name} is added. ${asked} ${reach} Nobody is put forward until they say yes.`
}

/**
 * The add form's own words for the two choices. "Shown to our partners"
 * on its own read as though partners saw the person the moment they were
 * saved, and nothing reaches a partner until the person says yes (outside
 * review, 2026-10-05). The bench keeps TIER_WORD, because a listing there
 * already carries its answer beside it.
 */
export const ADD_TIER_OPTION = {
  MARKETING: 'Shown to our partners once they say yes',
  RETAINED: 'Kept to us',
} as const

/**
 * The tier inside a sentence a person reads, such as a row on the
 * activity log. It read "(MARKETING)" and "(RETAINED)", the machine words
 * (walk, 2026-11-14). Before her yes it is the Add consultant form's own
 * words; after it, the bench's. An unknown tier says nothing rather than
 * a machine word. Lower-cased to sit inside a sentence.
 */
export function tierInWords(tier: string | null | undefined, beforeYes: boolean): string | null {
  if (tier !== 'MARKETING' && tier !== 'RETAINED') return null
  const w: string = beforeYes ? ADD_TIER_OPTION[tier] : TIER_WORD[tier]
  return w.charAt(0).toLowerCase() + w.slice(1)
}

/**
 * The sentence above the one button. Saving the form also emails the
 * person, so the button must not be the first place that is said. Where
 * no email can leave (`mailLeaves`), it says what happens instead, as the
 * sentence after saving does (`INVITE_LINK_KEPT_SAYS`; walk l2a,
 * 2026-11-15). Not known yet reads as no email: a letter is never promised.
 */
export function savingSays(name: string, mailOn = false): string {
  const who = name.trim() || 'this person'
  const rest = 'Nobody outside your firm sees them, and nobody puts them forward, until they say yes.'
  return mailOn
    ? `Saving emails ${who} to ask if they will join your bench. ${rest}`
    : `Saving asks ${who} to join your bench. ${INVITE_LINK_KEPT_SAYS} ${rest}`
}

/**
 * Skills typed into the tag field. A comma or Enter ends a skill, so a
 * pasted "SAP BRIM, ABAP" becomes two. Blank pieces are dropped, and a
 * skill already there in any case is not added twice; the first spelling
 * stays. The field submits the same array the comma text did.
 */
export function addSkillTags(current: readonly string[], typed: string): string[] {
  const out = [...current]
  const seen = new Set(current.map((s) => s.toLowerCase()))
  for (const piece of typed.split(',')) {
    const skill = piece.trim().replace(/\s+/g, ' ')
    if (!skill || seen.has(skill.toLowerCase())) continue
    seen.add(skill.toLowerCase())
    out.push(skill)
  }
  return out
}

/**
 * A rate range for a listing, dollars an hour in, cents out, checked
 * against the person's own floor. Blank is no rate.
 */
export function listingRates(
  typed: { min: string; max: string },
  floorCents: number | null,
  /** The currency the rates are typed in; its own exponent turns them into minor units. */
  currency: string = 'USD'
): { ok: true; rateMin: number | null; rateMax: number | null } | { ok: false; says: string } {
  const read = (t: string) => {
    if (!t.trim()) return null
    const n = Number(t)
    return Number.isFinite(n) && n > 0 ? Math.round(n * minorPerUnit(currency)) : NaN
  }
  const rateMin = read(typed.min)
  const rateMax = read(typed.max)
  if (Number.isNaN(rateMin) || Number.isNaN(rateMax)) return { ok: false, says: currency.toUpperCase() === 'USD' ? 'Say each rate as a number of dollars an hour.' : `Say each rate as a number an hour, in ${currency.toUpperCase()}.` }
  if (rateMin != null && rateMax != null && rateMin > rateMax) return { ok: false, says: 'The lowest rate is above the highest. Swap them.' }
  if (floorCents != null && rateMax != null && rateMax < floorCents) {
    return { ok: false, says: `The highest rate is under the ${amount(floorCents, currency)} an hour they said they take at the least.` }
  }
  return { ok: true, rateMin, rateMax }
}

// ── Terms stated at listing (2026-10-06) ──────────────────────────────
//
// A listing is consent to be marketed, never consent to be employed
// (lib/award/hire-terms). So a firm that already knows how it would
// engage somebody, and at what pay, may say so when it lists them — and
// the person reads it beside the yes. Optional on purpose: a listing
// with nothing said about pay is still a listing, and the placement then
// waits on the terms page as before.
//
// Checked through demand's `checkStatedTerms` and nothing of our own, so
// the listing door and the terms page refuse the same things in the same
// sentence: no $0 rate, one of the engagement types, and never "employed
// by another firm" — that firm puts them forward itself.
//
// What the person agrees is what they were shown. A yes carries the
// terms the page printed, and if the firm changed them in between the
// yes agrees nothing and asks them to read again. A yes to a listing
// with no terms agrees only the marketing.


/** The six columns a listing carries for its terms. Null is "nobody said". */
export interface ListingTermsFields {
  termsEngagementType: string | null
  termsPayRateCents: number | null
  /**
   * The currency the firm chose to pay this person in: its own by default,
   * another where it says so (a US firm paying somebody in India in rupees).
   * Written whenever terms are stated, never left to be guessed later.
   */
  termsPayCurrency: string | null
  termsStatedAt: Date | null
  termsStatedById: string | null
  termsAgreedAt: Date | null
}

const blank = (v: unknown) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '')

/**
 * What a firm typed about pay when it listed somebody, as the columns to
 * write. Nothing typed writes all five as null — including on a listing
 * asked again after it was taken back, where an old agreement must not
 * survive the person's withdrawal.
 */
export function listingTermsFrom(
  typed: { engagementType: unknown; payRateCents: unknown; payCurrency?: unknown },
  who: {
    personName: string
    firmName: string
    ownCompany: { id: string; name: string } | null
    statedById: string
    now: Date
    /** The firm's own currency, the one offered by default (`Company.homeCurrency`). */
    firmCurrency?: string | null
  }
):
  | { ok: true; fields: ListingTermsFields; says: string | null }
  | { ok: false; code: string; says: string; field: 'termsEngagementType' | 'termsPayRateCents' | 'termsPayCurrency' } {
  const none: ListingTermsFields = {
    termsEngagementType: null, termsPayRateCents: null, termsPayCurrency: null, termsStatedAt: null, termsStatedById: null, termsAgreedAt: null,
  }
  if (blank(typed.engagementType) && blank(typed.payRateCents)) return { ok: true, fields: none, says: null }

  const payCurrency = blank(typed.payCurrency)
    ? (who.firmCurrency || 'USD').toUpperCase()
    : String(typed.payCurrency).trim().toUpperCase()
  if (!/^[A-Z]{3}$/.test(payCurrency)) {
    return {
      ok: false, code: 'BAD_CURRENCY', field: 'termsPayCurrency',
      says: 'Say the currency you would pay them in as its three-letter code, like USD or INR.',
    }
  }

  const rate = typeof typed.payRateCents === 'number' ? typed.payRateCents : Number(typed.payRateCents)
  const verdict = checkStatedTerms({
    engagementType: blank(typed.engagementType) ? null : String(typed.engagementType),
    payRateCents: Number.isFinite(rate) ? rate : null,
    personName: who.personName,
    firmName: who.firmName,
    ownCompany: who.ownCompany,
    currency: payCurrency,
  })
  if (!verdict.ok) {
    return {
      ok: false,
      code: verdict.code,
      says: verdict.says,
      field: verdict.code === 'NO_RATE' ? 'termsPayRateCents' : 'termsEngagementType',
    }
  }
  return {
    ok: true,
    fields: {
      termsEngagementType: verdict.engagementType,
      termsPayRateCents: verdict.payRateCents,
      termsPayCurrency: payCurrency,
      termsStatedAt: who.now,
      termsStatedById: who.statedById,
      // Never agreed by the firm saying so. Only the person's own yes.
      termsAgreedAt: null,
    },
    says: `${verdict.says} ${who.personName} sees these terms when they are asked, and agrees them only by saying yes.`,
  }
}

/** How each engagement reads to the person it is about. */
const TO_THE_PERSON: Record<Exclude<EngagementType, 'OTHER_EMPLOYER'>, string> = {
  W2: 'as its employee (W2)',
  IND_1099: 'as an independent contractor (1099)',
  OWN_COMPANY: 'through your own company',
}

/** The firm that states a listing's terms: its name, and the currency it pays in. */
export type TermsFirm = string | { name: string; homeCurrency?: string | null }

/** The name and the currency of a terms firm; a bare name reads as dollars. Pure. */
export function firmFacts(firm: TermsFirm): { name: string; currency: string } {
  return typeof firm === 'string' ? { name: firm, currency: 'USD' } : { name: firm.name, currency: firm.homeCurrency || 'USD' }
}

/** A listing's stated terms, as every door reads them. */
export interface TermsRow {
  termsEngagementType: string | null
  termsPayRateCents: number | null
  /** The currency the firm chose for this person; null on a listing stated before it was kept. */
  termsPayCurrency?: string | null
  termsAgreedAt: Date | null
}

/** The currency stated pay is in: the listing's own, else the firm's, else dollars. Pure. */
export function termsCurrency(l: Pick<TermsRow, 'termsPayCurrency'>, firm: TermsFirm): string {
  return (l.termsPayCurrency || firmFacts(firm).currency || 'USD').toUpperCase()
}

export interface TermsShown {
  engagementType: EngagementType
  payRateCents: number
  /** The currency `payRateCents` is in, so a yes agrees the figure and the currency it was shown in. */
  payCurrency: string
  /** "$90/hr" */
  rate: string
  /** "as its employee (W2)" */
  words: string
  agreed: boolean
  says: string
}

/**
 * The stated terms as the person reads them, or null where nothing was
 * stated — or where what is on the row is not something the listing door
 * would have written, which is shown as nothing rather than guessed at.
 *
 * The pay is said in the currency the firm chose for this person
 * (`BenchListing.termsPayCurrency`, written when the terms were stated),
 * and where a listing stated before that column existed carries none, in
 * the listing firm's own (`Company.homeCurrency`). A firm passed by name
 * alone reads as dollars, as before; every door passes the firm with its
 * currency.
 */
export function termsShown(
  l: TermsRow,
  firm: TermsFirm
): TermsShown | null {
  const { name: firmName } = firmFacts(firm)
  const currency = termsCurrency(l, firm)
  const type = l.termsEngagementType as EngagementType | null
  if (!type || !ENGAGEMENT_TYPES.includes(type) || type === 'OTHER_EMPLOYER') return null
  const rate = perHour(l.termsPayRateCents, currency)
  if (!rate) return null
  const words = TO_THE_PERSON[type]
  const agreed = l.termsAgreedAt != null
  return {
    engagementType: type,
    payRateCents: l.termsPayRateCents!,
    payCurrency: currency,
    rate,
    words,
    agreed,
    says: agreed
      ? `You agreed: ${firmName} pays you ${rate}, ${words}, when it places you.`
      : `${firmName} says it would pay you ${rate}, ${words}, when it places you.`,
  }
}

/**
 * What a yes agrees about pay.
 *
 * `seen` is the terms the person's page printed beside the button. Where
 * the firm stated terms, the yes agrees them only if they are the ones
 * shown; otherwise it is refused, so nobody agrees a figure they never
 * read. Where nothing was stated, the yes agrees only the marketing.
 */
export function agreeingTerms(
  l: TermsRow,
  seen: unknown,
  firm: TermsFirm,
  now: Date
):
  | { ok: true; data: { termsAgreedAt: Date } | Record<string, never>; agreed: boolean; says: string }
  | { ok: false; says: string } {
  const firmName = firmFacts(firm).name
  const stated = termsShown(l, firm)
  if (!stated) {
    return {
      ok: true,
      data: {},
      agreed: false,
      says: `${firmName} has not said what it would pay you, so this yes lets it market you and agrees no pay.`,
    }
  }
  if (stated.agreed) return { ok: true, data: {}, agreed: true, says: stated.says }
  const s = (seen ?? null) as { engagementType?: unknown; payRateCents?: unknown; payCurrency?: unknown } | null
  // The currency is part of the figure: 170,000 shown as rupees is not
  // 170,000 in dollars. A page from before the currency was sent back says
  // none, and is read against the figure alone, as it always was.
  const sameCurrency = s?.payCurrency == null || String(s.payCurrency).toUpperCase() === stated.payCurrency
  const same =
    s != null &&
    String(s.engagementType ?? '').toUpperCase() === stated.engagementType &&
    Math.round(Number(s.payRateCents)) === stated.payRateCents &&
    sameCurrency
  if (!same) {
    return {
      ok: false,
      says: `${stated.says} Read these terms, then say yes again — your yes agrees them.`,
    }
  }
  return {
    ok: true,
    data: { termsAgreedAt: now },
    agreed: true,
    says: `You agreed: ${firmName} pays you ${stated.rate}, ${stated.words}, when it places you.`,
  }
}

// ── A partner's person who is already ours (bench tester, 2026-10-03) ──

/**
 * What a partner's row says instead of "Ask to represent" when the person
 * is already the reader's.
 *
 * Sundara read Tobias Wren and Noor Abernathy on Partner bench — Pellwright
 * markets them — with "Ask to represent" beside each, while both were on a
 * placement Sundara itself sells. Asking a person the reader already buys
 * through a partner to be represented directly is going round that partner,
 * and asking somebody already on the reader's own bench asks twice. So the
 * row says which it is, and offers nothing. Null means neither: the ask
 * stands.
 */
export function alreadyOursSays(f: { ownListing: boolean; placedByUs: boolean }): string | null {
  if (f.placedByUs) return 'On a placement through you'
  if (f.ownListing) return 'Already on your bench'
  return null
}

// ── What we need (BenchWant, 2026-10-06) ──────────────────────────────
//
// CLAUDE.md, "The bench is the difference": what a firm asks its partners
// to offer — skills, places, rate range and the desk that receives — is
// "What we need", shown at the top of Partner bench. Read by firms that
// already trade with it, one rung at a time, and never by a client: a
// client does not browse a bench, and so has no bench to ask for.

/** What one ask carries once the door has read it. */
export interface WantFields {
  skills: string[]
  places: string[]
  rateMinCents: number | null
  rateMaxCents: number | null
  receivingRoleId: string | null
  receivingPersonId: string | null
}

/**
 * Read an ask from what a screen sent, and refuse it in a sentence.
 *
 * Skills are required — an ask for "anybody" is not an ask. Places may be
 * empty, which reads as "anywhere". The rate is cents an hour, as every
 * rate on the record is; the screen converts dollars with `listingRates`.
 * At most one receiving desk: a role, or a named person, or neither.
 */
export function readWant(body: unknown): { ok: true; want: WantFields } | { ok: false; says: string; field: string } {
  const b = (body ?? {}) as Record<string, unknown>
  const list = (v: unknown): string[] => {
    const raw = Array.isArray(v) ? v : typeof v === 'string' ? v.split(',') : []
    return addSkillTags([], raw.map((x) => String(x)).join(','))
  }
  const skills = list(b.skills)
  if (skills.length === 0) return { ok: false, field: 'skills', says: 'Name at least one skill you need.' }
  if (skills.length > 20) return { ok: false, field: 'skills', says: 'Name twenty skills at most. Split a longer list into two asks.' }
  // A place is "Wichita, KS", so places never split on a comma: a list
  // arrives as an array, or typed with semicolons between them.
  const places = (Array.isArray(b.places) ? b.places.map((x) => String(x)) : typeof b.places === 'string' ? b.places.split(';') : [])
    .map((x) => x.trim().replace(/\s+/g, ' '))
    .filter((x, i, all) => x && all.findIndex((y) => y.toLowerCase() === x.toLowerCase()) === i)
  const cents = (v: unknown): number | null | 'BAD' => {
    if (v == null || v === '') return null
    const n = Number(v)
    return Number.isInteger(n) && n > 0 ? n : 'BAD'
  }
  const rateMinCents = cents(b.rateMinCents)
  const rateMaxCents = cents(b.rateMaxCents)
  if (rateMinCents === 'BAD' || rateMaxCents === 'BAD') {
    return { ok: false, field: 'rate', says: 'Say each rate as a number of dollars an hour.' }
  }
  if (rateMinCents != null && rateMaxCents != null && rateMinCents > rateMaxCents) {
    return { ok: false, field: 'rate', says: 'The lowest rate is above the highest. Swap them.' }
  }
  const id = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null)
  const receivingRoleId = id(b.receivingRoleId)
  const receivingPersonId = id(b.receivingPersonId)
  if (receivingRoleId && receivingPersonId) {
    return { ok: false, field: 'desk', says: 'Choose who receives offers: a role or a person, not both.' }
  }
  return { ok: true, want: { skills, places, rateMinCents, rateMaxCents, receivingRoleId, receivingPersonId } }
}

/**
 * One ask in a line, the same for the firm that wrote it and the partner
 * reading it: "Process validation, Cleaning validation · Wichita, KS or
 * Remote · $90–$120/hr · offers go to the Recruiter".
 */
export function wantSays(w: {
  skills: string[]
  places: string[]
  rateMinCents: number | null
  rateMaxCents: number | null
  currency?: string
  roleName: string | null
  personName: string | null
}): string {
  const where = w.places.length === 0 ? 'any place' : w.places.length === 1 ? w.places[0] : `${w.places.slice(0, -1).join(', ')} or ${w.places[w.places.length - 1]}`
  const pay = w.rateMinCents == null && w.rateMaxCents == null ? 'rate not said' : range(w.rateMinCents, w.rateMaxCents, w.currency ?? 'USD')
  const desk = w.personName ? `offers go to ${w.personName}` : w.roleName ? `offers go to the ${w.roleName}` : 'offers go to whoever reads Partner bench'
  return `${w.skills.join(', ')} · ${where} · ${pay} · ${desk}`
}

/**
 * Who may write an ask. A client never — it has no bench to fill, and
 * people reach its job requests through matching. At a firm, the desks that
 * change the bench: the recruiters, the resource manager, HR and the owner.
 */
export function mayWriteWant(r: { companyKind: string | null; writesPeople: boolean }): { ok: true } | { ok: false; says: string } {
  if (r.companyKind === 'CLIENT') {
    return {
      ok: false,
      says: 'A client does not ask partners for bench. People reach your job requests through matching, from your suppliers first.',
    }
  }
  if (!r.writesPeople) {
    return {
      ok: false,
      says: 'What your firm asks its partners for is written by the people who run the bench — the recruiters, the resource manager, HR and the owner. Ask one of them.',
    }
  }
  return { ok: true }
}

// ── Who a bench may be shared with (2026-10-20) ────────────────────────
//
// CLAUDE.md, "How bench reaches a job": bench is shared only between firms
// that already trade, one rung at a time. The share door checked the
// person's consent and never the firm on the other end, so a firm could
// pass its people to any company on the platform — found by the
// simulation's bench station. A firm reaches a stranger through matching
// (a suggestion, nameless), never through a share.

/** The firms a sharer deals with, as `tiesOf` in lib/match-pool reads them. */
export interface ShareTies {
  self: string
  panel: ReadonlySet<string>
  trading: ReadonlySet<string>
  blocked: ReadonlySet<string>
}

/**
 * May this firm share its bench with that one?
 *
 * Yes to a firm it buys from or trades with, in either direction; no to
 * itself, to a firm it blocked, and to anybody it has no deal with. The
 * refusal says which, and what to do instead.
 */
export function mayShareBenchTo(
  ties: ShareTies,
  to: { id: string; name: string; kind?: string | null },
  held?: HeldWith | null,
): { ok: true } | { ok: false; code: 'SELF' | 'BLOCKED' | 'NOT_TRADING' | 'NOT_CLASSIFIED'; says: string } {
  if (to.id === ties.self) return { ok: false, code: 'SELF', says: 'Your bench is already yours. Choose a partner firm to share it with.' }
  // A company on the sharer's Companies list that nobody has said the kind
  // of (2026-11-13) has no roles and no seats: nobody there could read a
  // listing, and the people shared would be told they went to a company
  // that is only a name on a list. Extending it to Supplier or Customer
  // writes a register row and never changes the Kind, so the tie alone
  // must not open the door.
  if (to.kind === 'UNCLASSIFIED') {
    return {
      ok: false,
      code: 'NOT_CLASSIFIED',
      says:
        `${to.name} is on your Companies list and is not classified yet, so your bench is not shared with them. ` +
        `Say what kind of company ${to.name} is on Companies first.`,
    }
  }
  // And one given a Kind since, that still holds no position with the
  // sharer (review, 2026-11-13): the Companies list reads it Not
  // classified, so this gate does too. Read from the register
  // (`standingWith` in app/api/companies/positions), never from the Kind,
  // so a stray agreement never opens the door for it.
  if (held?.notClassified === true) {
    return {
      ok: false,
      code: 'NOT_CLASSIFIED',
      says:
        `${to.name} is on your Companies list and is not classified yet, so your bench is not shared with them. ` +
        `Extend ${to.name} to Supplier or Customer on Companies first.`,
    }
  }
  if (ties.blocked.has(to.id)) {
    return { ok: false, code: 'BLOCKED', says: `You blocked ${to.name}, so your bench is not shared with them.` }
  }
  if (ties.panel.has(to.id) || ties.trading.has(to.id)) return { ok: true }
  return {
    ok: false,
    code: 'NOT_TRADING',
    says:
      `Your bench is shared only with firms you already work with, and ${to.name} is not one of them. ` +
      `Add them to your companies first; until then they can find your people only through matching, without names.`,
  }
}

// ── A person's own skills, from their own page (2026-10-20) ────────────
//
// Found by the simulation's match station: an integrator's own employees
// between projects never reached matching, because the pool weighs only
// people with skills on record and nothing let anybody put skills on an
// employee's record. A firm listing somebody types them on the listing;
// an employee is not listed. So the person says them, on their own page,
// the same way they say their headline. Their own words about their own
// work, never read off a CV and never filled in by the firm.

/** The most skills one person lists. */
export const OWN_SKILLS_MAX = 30

/**
 * Read the skills a person sent from their own page. Null where they sent
 * none, so a save of something else leaves their skills alone. An empty
 * list clears them.
 */
export function readOwnSkills(raw: unknown): { ok: true; skills: string[] } | { ok: false; says: string } | null {
  if (raw === undefined || raw === null) return null
  if (!Array.isArray(raw) && typeof raw !== 'string') return { ok: false, says: 'Send your skills as a list.' }
  const typed = Array.isArray(raw) ? raw.map((s) => String(s).replace(/,/g, ' ')).join(',') : raw
  const skills = addSkillTags([], typed).map((s) => s.slice(0, 60))
  if (skills.length > OWN_SKILLS_MAX) return { ok: false, says: `Name ${OWN_SKILLS_MAX} skills at most.` }
  return { ok: true, skills }
}

/**
 * One end of a rate band, in its currency, or "open" (the listing route's
 * sentence). Through money's one formatter: a dong rate reads whole dong,
 * a dollar rate keeps its cents where it has any.
 */
export function rateEnd(minor: number | null, currency: string = 'USD'): string {
  return minor == null ? 'open' : compact(minor, currency)
}

/**
 * What the firm reads after it saves a rate on a listing it holds, by
 * what the person has said to it (layer four, 2026-11-16). It read
 * "<name> is already on your bench" on every listing, so a firm that had
 * only asked was told she had said yes. Only a yes is on the bench; an
 * ask not answered says so, and a no or a listing taken back says that.
 * `name` is the one the firm reads: the name it typed, before her yes.
 * `said` is the range already worded ("$80–$90 an hour", or "no rate").
 * Pure.
 */
export function rateSavedSays(
  listing: { state: string; revokedAt: Date | null },
  name: string,
  said: string
): string {
  if (listing.revokedAt) return `${name} is not on your bench. The rate on the listing is now ${said}.`
  if (listing.state === 'GRANTED') return `${name} is already on your bench. Their rate is now ${said}.`
  if (listing.state === 'DECLINED') return `${name} said no to your bench. The rate on your ask is now ${said}.`
  return `${name} has not answered yet. The rate on your ask is now ${said}.`
}

// ── Layer five of the fix list: the bench (2026-11-15) ──────────────────

/**
 * The label over one end of a rate band typed on Add consultant or Add to
 * bench. It read "$/hr" at every firm, while the rate is read in the
 * firm's own currency (`useFirmCurrency`), so a rupee firm typed rupees
 * under a dollar sign. The currency code says which. Pure.
 */
export function rateBoxLabel(end: 'LOW' | 'HIGH', currency: string | null | undefined): string {
  const code = currency?.trim().toUpperCase() || 'USD'
  return `${end === 'LOW' ? 'Lowest' : 'Highest'} rate per hour (${code}, optional)`
}

/**
 * Whether a firm's tier is shown for somebody: only on her yes, or where
 * there is no listing to answer. Before it the tier markets nobody, so
 * the table and the drawer on Candidates read this one rule. Pure.
 */
export function tierShown(consent: string | null | undefined): boolean {
  return consent == null || consent === 'GRANTED'
}

/** What the drawer says in place of the tier before her yes. */
export const TIER_BEFORE_YES = 'Not shown until they say yes'

/**
 * Add to bench's line under somebody the firm already asked, in the
 * search list (ROW) and once chosen (CHOSEN). It read "Already on your
 * bench" over somebody who had not answered. Only a yes puts her on it.
 * Pure.
 */
export function alreadyAskedSays(consent: string | null | undefined, where: 'ROW' | 'CHOSEN'): string {
  const lead =
    consent === 'INVITED' ? 'Asked, not answered yet.'
      : consent === 'DECLINED' ? 'Said no to your bench.'
        : 'Already on your bench.'
  return where === 'ROW' ? `${lead} You can set their rate here.` : `${lead} The rate below is saved on that listing.`
}

/**
 * Why Add to bench draws no "Who sees them" box for somebody already
 * asked: the listing's tier moves from its own row, and only once there
 * is a yes to market. Pure.
 */
export function tierBoxHiddenSays(consent: string | null | undefined): string {
  if (consent === 'INVITED') return 'Who sees them is changed from their row on Bench once they say yes.'
  if (consent === 'DECLINED') return 'They said no, so nobody sees them.'
  return 'Who sees them is changed from their row on Bench.'
}

/**
 * The line under Add to bench's search box where a search of two or more
 * characters finds nobody. The search reads only the firm's own
 * Candidates; somebody new is added there, which also asks her onto the
 * bench. The link is drawn by the page, only for a seat that may add.
 */
export const NOBODY_FOUND_SAYS =
  'Nobody by that name is on your Candidates. Add consultant adds them and asks them to join your bench.'

/** Whether Add to bench says that nobody was found: a finished search of two or more characters, empty. Pure. */
export function saysNobodyFound(o: { query: string; searching: boolean; searched: boolean; results: number }): boolean {
  return o.query.trim().length >= 2 && !o.searching && o.searched && o.results === 0
}

/**
 * The sentence after a firm asks somebody onto its bench, in the founder's
 * words the rolloff and bench share doors already use. The name is the one
 * the firm typed or was shown, never her own record's before her yes.
 */
export function askedOntoBenchSays(name: string): string {
  return `Asked ${name.trim() || 'them'} to agree to be on your bench. Nobody can put them forward until they say yes.`
}

/**
 * Add to bench's button stays pressable before anybody is chosen, and
 * says why it will not save (batch five walk, 2026-11-16). It was greyed
 * with only "Consultant *" as the clue. The line beside it says what to
 * do first; pressing anyway says it again, at the top of the dialog.
 */
export const CHOOSE_FIRST_SAYS = 'Choose somebody first.'
export const CHOOSE_FROM_RESULTS_SAYS = 'Choose the person from the search results.'

/**
 * Whether a row offers Resend, Ask to renew and Copy link: only somebody
 * an email can reach (batch five walk, 2026-11-16). A sample person read
 * "there is nothing to send" with both buttons under it, and Resend then
 * said to copy the link. Pure.
 */
export function offersSend(row: { sample?: boolean | null }): boolean {
  return row.sample !== true
}

/**
 * The line on a sample person's row, where nothing can be sent. The same
 * words the sign-in line says for her (`sampleSays` in
 * lib/notify/sign-in-link), without the address: before her yes a firm
 * reads only what it typed. Pure.
 */
export function sampleRowSays(name: string): string {
  const first = name.trim().split(/\s+/)[0] || 'This person'
  return `${first} is a sample person. No email can reach them, so there is nothing to send.`
}

// ── Internal staff: the fourth people state (D-004, ruling of 2026-12-01) ──
//
// A firm's own admin and operations people, and its role accounts, read
// "Internal staff" beside Candidate, Bench and Placed. They never appear
// on the bench, never get a roll-off flag and never count in a bench
// number or a bench-pay figure. Bench membership for the firm's own
// people keys off project-line history: somebody who came off a project,
// or is between projects. No project line by itself never benches them.
// A person on the bench by her own yes (a granted listing) who holds no
// seat here is not the firm's staff, and stays on the bench.

/** The words a screen reads for the state. */
export const INTERNAL_STAFF_WORD = 'Internal staff'

/**
 * Whether a person is the firm's internal staff. Pure.
 *
 *  - `seatHere`: holds a live employee seat at this firm. Nobody without
 *    one is the firm's staff, whatever else is true.
 *  - `desk`: that seat holds work beyond reading its own week and lines
 *    (a role account, the Owner, an admin, HR, finance).
 *  - `lineHistory`: a project line here ever named them, on the sell or
 *    the pay side, in any state but a draft or a cancelled one.
 *  - `mark`: the Owner's (or a delegated admin's) answer on the record:
 *    true sets it, false unsets it, null leaves the default reading.
 *
 * The default: a desk with no project history is internal staff. A grant
 * of a listing does not change that, since role accounts and the Owner
 * were found on a bench through listings. A mark wins both ways, and is
 * reversible.
 */
export function isInternalStaff(p: {
  seatHere: boolean
  desk: boolean
  lineHistory: boolean
  mark: boolean | null
}): boolean {
  if (!p.seatHere) return false
  if (p.mark != null) return p.mark
  return p.desk && !p.lineHistory
}

/**
 * Whether somebody may be counted on this firm's bench at all, before the
 * day arithmetic (`benchSpell`) says whether they are on it today. Pure.
 *
 * Internal staff never. A live yes on a listing does, project or no
 * project. Otherwise the firm's own people only with project history:
 * absence of a line never puts them there.
 */
export function mayBeOnBench(p: { internal: boolean; liveListing: boolean; lineHistory: boolean }): boolean {
  if (p.internal) return false
  return p.liveListing || p.lineHistory
}

/** The sentence a set or unset leaves on the row and on the ledger. */
export function internalStaffSays(f: { name: string; internal: boolean; by: string }): string {
  return f.internal
    ? `${f.name} is internal staff, set by ${f.by}. Not on the bench and not counted in bench figures.`
    : `${f.name} is no longer marked internal staff, by ${f.by}. Project history decides whether they are on the bench.`
}

/**
 * Who may set or unset the mark: the Owner. An admin only where the Owner
 * delegated it, which the caller reads and passes in. Pure.
 */
export function mayMarkInternalStaff(c: { isOwner: boolean; delegated: boolean }): { ok: true } | { ok: false; says: string } {
  if (c.isOwner || c.delegated) return { ok: true }
  return { ok: false, says: 'Only the Owner, or an admin the Owner chose, marks somebody as internal staff.' }
}
