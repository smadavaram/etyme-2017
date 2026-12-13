/**
 * One person, however many suppliers are selling them.
 *
 * A client with twelve vendors does not have twelve consultants called
 * Rohan Menon. They have one, and twelve different stories about him:
 * four rates, three CVs of varying age, two claims to represent him, and
 * a fourteen-month assignment here in 2024 that nobody in the building
 * remembers.
 *
 * Every one of those facts sits in a different supplier's system, and
 * none of them can see the others. Merged, they are the single most
 * useful record a contingent program can hold — and the only place it
 * can be assembled is the layer every submission passes through.
 *
 * ── What the merge is allowed to do ──────────────────────────────────
 *
 * Join rows that already point at the same Person. Nothing here guesses
 * that two people are the same: probabilistic identity matching gets
 * surfaced for a human to confirm and is never applied silently, because
 * merging two different contractors into one record is how somebody gets
 * paid the wrong rate and somebody else gets blocked on a tenure cap
 * they never earned.
 *
 * ── The rate spread is the point ─────────────────────────────────────
 *
 * $78 from one supplier and $96 from another, for the same person, in
 * the same week. No client has ever been able to see that. It is not an
 * accusation — a supplier carrying the visa sponsorship legitimately
 * costs more — but it is the conversation, and today it does not happen
 * because nobody has the two numbers side by side.
 */

import { daysFor, daysOnSite, monthsOf } from '@/lib/tenure-days'
import type { PlacementWord } from '@/lib/award/placement-status'

export interface Offer {
  vendorName: string
  vendorId: string
  rateCents: number | null
  submittedAt: Date
  requirementId: string
  roleTitle: string
  /** Whether it got past the screen. Null where nobody looked. */
  cleared: boolean | null
  state: 'SUBMITTED' | 'INTERVIEWING' | 'OFFERED' | 'PLACED' | 'REJECTED'
}

/**
 * One contract at this client, with the dates it actually covers.
 *
 * The dates, not a precomputed length. This carried `months` as
 * `endDate − startDate` — the whole contracted term counted as already
 * served — and the register summed one of those per rung, so a person
 * bought through a two-rung chain on a twelve-month term read as
 * twenty-four months here on the day they started. A program manager
 * reads "past your cap" in clay and calls a supplier about a person who
 * is seven months in.
 *
 * Tenure is days served, and the union of the periods rather than their
 * sum (Addendum E, lib/tenure-days). Both are the merge's job now, so
 * the register and the tenure ledger cannot drift apart.
 */
export interface Stint {
  startedAt: Date
  endedAt: Date | null
  vendorName: string
}

export interface Person {
  personId: string
  name: string
  offers: Offer[]
  /** Assignments here, through anybody. */
  stints: Stint[]
  /** On the client's do-not-submit list. */
  barred: { at: Date; reason: string | null } | null
  /** The client's tenure cap in months, where they have one. */
  capMonths: number | null
  /**
   * The first day of a contract that has not begun.
   *
   * Not a stint: a draft contract is not time on site and must never
   * reach the tenure arithmetic. It is still the truest thing on the
   * row for somebody who was awarded a role last week, and without it
   * the register said "On site here. Nothing needs you." about
   * somebody who has not walked in.
   */
  startingOn?: Date | null
  /**
   * The one word for their placement here, from `placementStatus` — the
   * same function the program page and the placement read. Absent where
   * the caller has no placement in hand.
   *
   * The register said "On site here. Nothing needs you." about Marisol
   * Quintero, awarded with no terms and a start already passed, while
   * the program page said she could not start (audit, 2026-10-05). A
   * placed row now says what its placement is, and "on site" only when
   * it is.
   */
  placement?: PlacementWord | null
}

/** The day they arrive, where they are not here yet. */
function notStartedYet(p: Person, now: Date): Date | null {
  const live = p.stints.some((s) => s.startedAt <= now && (s.endedAt == null || s.endedAt > now))
  if (live) return null
  const ahead = [
    ...p.stints.filter((s) => s.startedAt > now).map((s) => s.startedAt.getTime()),
    ...(p.startingOn && p.startingOn > now ? [p.startingOn.getTime()] : []),
  ]
  return ahead.length > 0 ? new Date(Math.min(...ahead)) : null
}

export interface Spread {
  lowCents: number
  highCents: number
  gapCents: number
  says: string | null
}

/** A stint with its length worked out, for the row's subtitle. */
export interface ServedStint extends Stint {
  /** Months actually served on this contract so far. Never its term. */
  months: number
}

export interface Merged {
  personId: string
  name: string
  /** How many suppliers are selling this person right now. */
  vendors: number
  /** Everybody who has ever represented them here. */
  vendorNames: string[]
  /** Only those with a submission still in play. */
  sellingNames: string[]
  spread: Spread | null
  /** Months worked here, across every supplier. */
  monthsHere: number
  /**
   * Whole months left before the client's cap, where there is one. Zero
   * can still be inside the limit — less than a month left — so whether
   * the limit is reached is `pastCap`, never this.
   */
  headroomMonths: number | null
  /** The days on site have reached the limit: the block would fire. */
  pastCap: boolean
  barred: boolean
  /** Where they are today, in one word. */
  state: 'PLACED' | 'OFFERED' | 'INTERVIEWING' | 'SUBMITTED' | 'REJECTED' | 'BARRED'
  roles: string[]
  offers: Offer[]
  stints: ServedStint[]
  /** The sentence a program manager reads. */
  says: string
  /** What this record cannot account for. */
  unknowns: string[]
  /**
   * Another row on this same register that might be this same human under
   * a different Person record — two different emails, two different
   * suppliers, nothing here ever joined them.
   *
   * This is the duplication one supplier submitting the same personId
   * twice never causes — `merge()` already collapses that. This is the
   * other kind: two *different* personIds that are, offline, one person,
   * which is exactly the case identity-resolution.ts exists to surface
   * and never to merge silently. Populated by the API route, not here —
   * finding it means comparing every row against every other row, which
   * needs the whole register at once, not one Person at a time.
   */
  possibleDuplicate?: { personId: string; name: string; confidence: string; says: string } | null
  /** The placement's one word, where there is a placement. */
  placement?: PlacementWord | null
}

/** Order of how far along somebody is. Highest wins on a merged record. */
const RANK: Record<Offer['state'], number> = {
  PLACED: 5,
  OFFERED: 4,
  INTERVIEWING: 3,
  SUBMITTED: 2,
  REJECTED: 1,
}

/**
 * A gap worth mentioning.
 *
 * A dollar or two between suppliers is margin, and flagging it would
 * train people to ignore the flag. Ten per cent is a conversation.
 */
export const WORTH_MENTIONING = 0.1

/**
 * Still in play — a supplier is actually selling them right now.
 *
 * PLACED is not: that submission did its job and ended in an
 * engagement. Counting it made a person with two consecutive
 * placements, fourteen months apart through two agencies, read as two
 * agencies competing over them today — and put a 2025 rate beside a
 * 2026 one and called the difference a spread. The founder read that
 * row and asked what on earth was happening, which is the right
 * question to ask of a screen saying two contradictory things at once.
 */
const OPEN: readonly Offer['state'][] = ['SUBMITTED', 'INTERVIEWING', 'OFFERED']
const isOpen = (o: Offer) => OPEN.includes(o.state)

export function merge(p: Person, now: Date): Merged {
  const live = p.offers.filter((o) => o.state !== 'REJECTED')
  const selling = p.offers.filter(isOpen)

  // Keyed on the id, not the name. Two suppliers can be called Apex
  // Staffing, and collapsing them by name would show one firm where
  // there are two — which on this screen means hiding a duplicate
  // submission rather than surfacing it.
  const byId = new Map<string, string>()
  for (const o of p.offers) if (!byId.has(o.vendorId)) byId.set(o.vendorId, o.vendorName)
  // Everybody who has ever represented them, for the row's subtitle: a
  // client wants the whole list, including the firm that placed them
  // two years ago.
  const vendorNames = [...byId.values()]

  // And, separately, whoever is selling them today. Only these two are
  // a competition, and only their prices are comparable — two rates
  // from different years are a progression, which is a healthy thing
  // and not something to flag.
  const sellingById = new Map<string, string>()
  for (const o of selling) if (!sellingById.has(o.vendorId)) sellingById.set(o.vendorId, o.vendorName)
  const sellingNames = [...sellingById.values()]

  const rates = selling.map((o) => o.rateCents).filter((r): r is number => r != null)
  const spread = rateSpread(rates, sellingNames.length)

  // Days on site, overlaps counted once, and only days that have
  // happened. The same two functions the tenure ledger calls, on the
  // same contracts, so the two screens cannot disagree about a person.
  const periods = p.stints.map((s) => ({ startDate: s.startedAt, endDate: s.endedAt }))
  const daysHere = daysOnSite(periods, now)
  const monthsHere = monthsOf(daysHere)
  // Room left is the days the block still allows, in whole months — not
  // the limit less the months served, which counts a month that is not
  // served yet and a limit the block does not enforce. Negative once the
  // block would fire.
  const pastCap = p.capMonths != null && daysHere >= daysFor(p.capMonths)
  const headroom =
    p.capMonths == null ? null : pastCap ? 0 : monthsOf(daysFor(p.capMonths) - daysHere)

  // A person placed here whom no supplier put forward (an imported or
  // directly awarded contract) has no offer to rank; their contract is the
  // record, so they read as placed, never as rejected.
  const furthest = p.offers.length === 0
    ? 'PLACED'
    : p.offers.reduce<Offer['state']>(
        (best, o) => (RANK[o.state] > RANK[best] ? o.state : best),
        'REJECTED'
      )

  const state: Merged['state'] = p.barred ? 'BARRED' : furthest
  // Awarded, papers in progress, first day next week. The row said "On
  // site here. Nothing needs you." about somebody who has not walked in
  // — the tenure page beside it said "has not started".
  const starts = notStartedYet(p, now)

  const unknowns: string[] = []
  const unpriced = p.offers.filter((o) => o.rateCents == null).length
  if (unpriced > 0) {
    unknowns.push(
      `${unpriced} of the ${p.offers.length} submissions arrived without a rate.`
    )
  }
  const unscreened = p.offers.filter((o) => o.cleared === null).length
  if (unscreened > 0) {
    unknowns.push(`${unscreened} have never been screened.`)
  }
  if (p.capMonths == null && monthsHere > 0) {
    unknowns.push('No time limit set, so there is nothing to measure the time against.')
  }

  return {
    personId: p.personId,
    name: p.name,
    vendors: sellingNames.length,
    vendorNames,
    sellingNames,
    spread,
    monthsHere,
    headroomMonths: headroom,
    pastCap,
    barred: p.barred != null,
    state,
    roles: [...new Set(p.offers.map((o) => o.roleTitle))],
    offers: [...p.offers].sort((a, b) => a.submittedAt.getTime() - b.submittedAt.getTime()),
    stints: p.stints.map((s) => ({
      ...s,
      months: monthsOf(daysOnSite([{ startDate: s.startedAt, endDate: s.endedAt }], now)),
    })),
    says: sentence(p, monthsHere, headroom, pastCap, sellingNames, spread, state, starts),
    unknowns,
    placement: p.placement ?? null,
  }
}

/**
 * The two numbers side by side.
 *
 * Null where there is nothing to compare — one supplier, or one price.
 * Saying "no spread" about a single submission would be noise on every
 * row of a register that is mostly single submissions.
 */
export function rateSpread(rates: number[], vendors: number): Spread | null {
  if (rates.length < 2 || vendors < 2) return null

  const low = Math.min(...rates)
  const high = Math.max(...rates)
  const gap = high - low

  return {
    lowCents: low,
    highCents: high,
    gapCents: gap,
    says:
      gap / low >= WORTH_MENTIONING
        ? `${money(low)} from one supplier, ${money(high)} from another — ${money(gap)} apart.`
        : null,
  }
}

function sentence(
  p: Person,
  monthsHere: number,
  headroom: number | null,
  pastCap: boolean,
  vendorNames: string[],
  spread: Spread | null,
  state: Merged['state'],
  starts: Date | null
): string {
  if (state === 'BARRED') {
    return p.barred?.reason
      ? `On your do-not-submit list: ${p.barred.reason}`
      : 'On your do-not-submit list.'
  }

  const bits: string[] = []

  if (vendorNames.length > 1) {
    bits.push(`${vendorNames.length} suppliers are selling them right now`)
  }

  // Ordered so the thing that stops a hire comes before the thing that
  // starts a negotiation.
  // "1 month", never "1 months".
  const here = `${monthsHere} month${monthsHere === 1 ? '' : 's'} here`
  if (pastCap) {
    bits.push(`${here} already — past your cap`)
  } else if (monthsHere > 0) {
    bits.push(
      headroom == null
        ? `${here} already`
        : headroom === 0
          ? `${here}, less than a month left before your cap`
          : `${here}, ${headroom} left before your cap`
    )
  }

  if (spread?.says) bits.push(spread.says.replace(/\.$/, ''))

  // A placement that is not under way says which word it is first,
  // because it is what stops the start — terms, then papers.
  const notOnSite = state === 'PLACED' && p.placement && p.placement.status !== 'ON_SITE' && p.placement.status !== 'ENDED'
  if (notOnSite) bits.unshift(p.placement!.word)

  if (starts) {
    bits.push(
      `Starts ${starts.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })}`
    )
  }

  if (bits.length === 0) {
    if (state === 'PLACED' && p.placement?.status === 'ENDED') return 'Their placement here has ended.'
    if (state === 'PLACED') return 'On site here. Nothing needs you.'
    return vendorNames.length === 1
      ? `Put forward by ${vendorNames[0].replace(/\.$/, '')}.`
      : 'Nothing unusual on this one.'
  }

  // A name that ends in a period ("Tecwyn Inc.") never gets a second one (decision 213).
  return bits.map((b) => b.replace(/\.$/, '')).join('. ') + '.'
}

/**
 * The register, worst first.
 *
 * "Worst" meaning most in need of a person looking: barred, then past
 * the cap, then the ones several suppliers are competing over. A
 * register sorted by name is a phone book.
 */
export function order(rows: Merged[]): Merged[] {
  return [...rows].sort((a, b) => {
    const score = (m: Merged) =>
      (m.barred ? 1000 : 0) +
      (m.pastCap ? 500 : 0) +
      (m.spread?.says ? 100 : 0) +
      m.vendors * 10

    const d = score(b) - score(a)
    return d !== 0 ? d : a.name.localeCompare(b.name)
  })
}

/**
 * What a register row says about the firms on it.
 *
 * The shape of `firmsOnARow` (lib/chain-names), taken as a parameter
 * rather than imported as a dependency: the fold is the names domain's
 * rule and this file only needs its answer.
 */
export interface RowFirms {
  /** Firms this client pays for this person, named on the row. */
  parts: string[]
  /** Rungs below those firms that the client may not name. */
  withheld: number
}

/** A register row as the page draws it: the merge, plus its firms cell. */
export type RegisterRow = Merged & { firms?: RowFirms }

/**
 * How many firms a row names, and how many rungs it folds away.
 *
 * The one function the header and the rows both answer from. The header
 * used to count `vendors` — suppliers with a live submission — while the
 * rows counted firms the client pays, so Harlow Health read "5 people,
 * each from one supplier." directly above "Computer Systems Inc (and one
 * firm below them)". Neither number was wrong; they were answers to two
 * different questions printed as one.
 *
 * A person bought through a prime and its sub-vendor is **one supplier**
 * here, because one firm bills the client and the rung below it is the
 * prime's to keep (CLAUDE.md, 2026-09-17). What the client needs told
 * instead is that a chain is there at all, and that is `withheld`.
 */
export function firmsNamedOnRow(row: RegisterRow): { named: number; withheld: number } {
  return {
    // Falls back to the suppliers selling them where the row has no
    // contract yet: somebody put forward twice and placed by nobody has
    // no firm the client pays, and two firms on the row all the same.
    named: row.firms && row.firms.parts.length > 0 ? row.firms.parts.length : row.vendors,
    withheld: row.firms?.withheld ?? 0,
  }
}

/** The line above the register. */
export function summarize(rows: RegisterRow[]): string {
  if (rows.length === 0) return 'Nobody has been put in front of you yet.'

  const counted = rows.map(firmsNamedOnRow)
  const shared = counted.filter((c) => c.named > 1).length
  const chained = counted.filter((c) => c.withheld > 0).length
  const spreads = rows.filter((r) => r.spread?.says).length

  // The exception the count itself cannot carry: a person the client
  // pays one firm for, who reaches it through another firm below that
  // one. Said out loud, never counted as a second supplier.
  const chain = chained === 0
    ? ''
    : chained === 1
      ? ' One of them reaches you through a firm below the one you pay.'
      : ` ${chained} of them reach you through a firm below the one you pay.`

  if (shared === 0) {
    return (
      (rows.length === 1
        ? '1 person, from one supplier.'
        : `${rows.length} people, each from one supplier.`) + chain
    )
  }

  return (
    `${rows.length} people. ${shared} ${shared === 1 ? 'is' : 'are'} being sold by more than one supplier` +
    (spreads > 0 ? `, and ${spreads} at prices worth asking about.` : '.') +
    chain
  )
}

function money(cents: number): string {
  const d = cents / 100
  return `$${Number.isInteger(d) ? d : d.toFixed(2)}`
}

/** One job a person was put forward to, and "+N more" for the rest, never every job as one line (decision 213). */
export function rolesShort(roles: string[]): string {
  return roles.length <= 1 ? (roles[0] ?? '') : `${roles[0]} +${roles.length - 1} more`
}
