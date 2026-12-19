/**
 * Ask Etyme for the worker: the same chat, inside her own pages, and no
 * separate app (founder, 2026-10-16; CLAUDE.md, "Billing and paying follow
 * the agreement between each pair": "then Ask Etyme for workers").
 *
 * A worker's seat — somebody on a firm's bench, or a firm's own employee
 * whose seat reads only their own work — opens on a greeting about her
 * own work, never a firm's queue: the week she has not filed, the paper
 * somebody asked for, the interview waiting on her answer, the bench stay
 * running out; then where each week she sent stands, from filed to paid;
 * and the chain she works through, by name.
 *
 * Pure: no database, no model, no network. Every fact is read by
 * ./worker-read from the worker's own doors (`/api/me/work`,
 * `/api/me/papers`, `/api/me/pipeline`, `/api/me/benches`) and handed in
 * here, so the rules are tested as rules.
 *
 * Four rules hold every sentence here:
 *
 * - **Etyme never files, signs or sends for her.** "File my week" opens
 *   her own page; the twin has no act that files a week, and no act kind
 *   was added for this. A renewal card renews through the bench route
 *   she already uses, on her own press.
 * - **Owed means her employer accepted it.** A week the client signed is
 *   still waiting until the firm that pays her accepts it (founder,
 *   2026-09-29), so "owed to you" never follows a client's signature.
 * - **She knows the whole chain and no rate but her own** (founder,
 *   2026-09-28). Every firm between her and the client is named; what one
 *   firm charges another is never said, and a question about it is
 *   refused in one sentence.
 * - **A figure comes from the record or is not given.** An amount is the
 *   payroll pricing `/api/me/work` already did; where it priced nothing,
 *   nothing is said about money. Expected hours are said only for a whole
 *   week, from the job's own hours.
 */

import { formatDay } from '@/lib/format-date'
import { format, fromMinor } from '@/lib/money'
import { isDeskless } from '@/lib/nav-table'
import { generalAsk, anotherBook } from './transaction'
import { countWord, countWordLower } from './count-words'
import { sinceSays, type Link, type RichLine, type NoticeLine, type ThreadNote, type QueueCard } from './ask'

// ── Whose Ask Etyme this is ──────────────────────────────────────────

/**
 * A worker's seat: somebody on a firm's bench (a CONSULTANT context), or
 * a firm's own employee whose seat holds no desk — only the reads of
 * their own work, like Karthik Menon at Tellisford. Either reads Ask Etyme
 * about their own work. A seat that holds a desk reads the firm's, as
 * before; the shared sample and a machine key are never a worker.
 */
export function isWorkerSeat(seat: { contextType: string; permissions: readonly string[]; isService?: boolean; readOnly?: boolean }): boolean {
  if (seat.isService || seat.readOnly) return false
  if (seat.contextType === 'CONSULTANT') return true
  return seat.contextType === 'EMPLOYEE' && isDeskless(seat.permissions)
}

// ── The words ────────────────────────────────────────────────────────

/** The chips over the box, for a worker. Each is answered by rules. */
export const WORKER_QUESTIONS: readonly string[] = [
  'What needs me today?',
  'Is my week signed?',
  'What am I owed?',
  'What papers are due?',
  'Who has my consent?',
]

/** What Etyme answers for a worker: the help reply, and the tail of "not yet". */
export const WORKER_ANSWERS =
  'Ask about what needs you, your signed weeks, your pay, your papers or your consent.'

/** One short question where no rule reads her ask (decision 213: ask, never refuse an unclear ask). */
export const WORKER_CLARIFY = 'What would you like to know: your weeks, your pay or your papers?'

/** An ask with nothing to hold on to: keyboard noise, or a pointer at nothing named ("the other thing"). */
export function unclearAsk(raw: string): boolean {
  const t = raw.toLowerCase().replace(/[.!?]+$/, '').trim()
  if (t.split(/\s+/).some((w) => /^[a-z]{4,}$/.test(w) && !/[aeiouy]/.test(w))) return true
  return /\b(the|that|this|other) (thing|stuff)\b/.test(t)
}

/** Said once wherever a card offers to file a week: the card opens her own page. */
export const NEVER_FILES = 'Etyme never files a week for you; the button opens your own page.'

/** "File my week" asked in the chat. */
export const FILE_IT_YOURSELF = 'Etyme never files your week; you file it on Your work.'

/** The greeting's closing line for a worker. */
export const WORKER_CLOSE = 'Ask me about your weeks, your pay, your papers and your consent. I never file or sign anything for you.'

/** The line under the box, for a worker: what Etyme answers from, and what it never does for her. */
export const WORKER_FOOTER = 'Etyme answers from your own record. It never files, signs or sends anything for you.'

/** The boundary, the greeting's last line, for a worker: nothing she types leaves. */
export const WORKER_BOUNDARY = 'Your record stays yours. Every read is logged. Nothing you type leaves to a model.'

/** A general question with no record behind it. */
export const ONLY_YOUR_WORK =
  'I answer only about your own work: your weeks, your pay, your papers, your interviews and your consent.'

/** Another person's pay, another firm's book, or a benchmark. */
export const NOT_ANOTHER_PERSON = 'I answer only about your own work, never another person’s pay or a firm’s rates.'

/** What one firm charges another for her hours: never said to her. */
export const NOT_THEIR_RATE = 'Etyme shows you your own pay only; what one firm charges another stays between them.'

const YOUR_WORK = '/dashboard/my-work'

/** One round on Your work: the interviews block, at that round, where she accepts or proposes another time. */
export function interviewHref(id: string): string {
  return `${YOUR_WORK}#interview-${encodeURIComponent(id)}`
}
const YOUR_PAPERWORK = '/dashboard/my-work/paperwork'
const WHO_HAS_YOU = '/dashboard/my-benches'

// ── The facts ────────────────────────────────────────────────────────

/** How the firm at the bottom of the chain stands to her, read off the buy line that pays her. */
export type Tie = 'EMPLOYED' | 'PAID' | null

/** One placement, one chain, as `/api/me/work` names it. */
export interface WorkerPlacement {
  site: string
  /** Every firm between the site and her employer, nearest the client first. */
  through: string[]
  employer: string
  tie: Tie
  live: boolean
  /** Her last day, where the placement has one. */
  endDate: string | null
  /** Her own pay, from her own rung only, in minor units. Null where Etyme holds none. */
  payRateMinor: number | null
  payCurrency: string | null
  /** Why there is no rate, in `/api/me/work`'s own words. */
  rateNote: string | null
}

/** A run of days she may still file, from her own filing card. */
export interface WeekToFile {
  periodStart: string
  periodEnd: string
  site: string
  /** The Sunday-to-Saturday week the run sits in has ended. */
  ended: boolean
  /** The run covers the whole Sunday-to-Saturday week. */
  wholeWeek: boolean
  /** Hours a week the job runs, where the job says; only said for a whole week. */
  expectedHours: number | null
  /** The day her hours are due, from her own hours-due dates; null where none is written. */
  dueOn: string | null
}

/** A week sent back to her, with the signer's reason. */
export interface ReturnedWeek { periodStart: string; periodEnd: string; site: string; reason: string | null }

/**
 * A week she sent, where it stands. One stage, in the order a week moves:
 * waiting for the client, waiting for a firm below it, accepted by her
 * employer and owed, paid. SIGNED is a week every firm accepted that is
 * not paid by payroll here (her own company or a supplier bills for it),
 * and NOT_SENT a week saved and never sent.
 */
export type SentStage = 'NOT_SENT' | 'WAITING_FOR_CLIENT' | 'WAITING_FOR_EMPLOYER' | 'OWED' | 'PAID' | 'SIGNED'

export interface SentWeek {
  id: string
  periodStart: string
  periodEnd: string
  hours: number
  stage: SentStage
  /** The firm it is with now, where it waits. */
  waitingOn: string | null
  /** The client who signs it first. */
  client: string | null
  /** The firm that pays her; it owes her once it accepts the week. */
  employer: string | null
  /** Where the client approved by email: "Approved by email: Dana Whitfield, Oct 2". */
  approvedBy: string | null
  /** What is still owed for it, in minor units; null where payroll priced nothing. */
  stillOwedMinor: number | null
  /** The hours still unpaid on it, as payroll priced them: what the amount owed is for. */
  owedHours: number | null
  currency: string | null
  dueOn: string | null
  overdue: boolean
  paidOn: string | null
  /**
   * An owed week part of which is already paid: a week split across two
   * pay periods, its first days paid on one pay day and the rest owed on
   * the next. Said beside what is owed, as Your work says it (walk three,
   * 2026-10-26: "$1,440 owed" for a 40-hour week of which 24 were paid).
   */
  partPaid?: { hours: number; on: string | null } | null
  /**
   * Where the week waits for a client not on Etyme: nobody there can sign
   * it here, so the chat says what her own page says (`clientOffEtymeAfterSays`
   * in lib/consultant-portfolio) and offers her page's links, the attach
   * link first (`clientWaitingLinks`). Absent for a client on Etyme.
   */
  offEtyme?: { says: string; links: Array<{ href: string; says: string }> } | null
}

/** Something asked of her on her paperwork page. */
export interface PaperAsk {
  id: string
  name: string
  todo: 'sign' | 'upload' | 'open'
  askedBy: string | null
  dueOn: string | null
  stopsWork: boolean
  href: string
  /**
   * The paper she holds that this ask renews, where it renews one: its
   * name and the day it runs out. That day is the one that matters to
   * her, not the ask's own due date, which can fall after the lapse (the
   * walk of 2026-10-22: a license running out Nov 15 read "due Dec 6").
   */
  renews?: { name: string; runsOutOn: string } | null
}

/** A document she holds that runs out soon. */
export interface PaperRunningOut { name: string; runsOutOn: string; stopsWork: boolean }

/** An interview round about her. */
export interface InterviewFact {
  id: string
  role: string
  with: string
  round: number
  /** Still waiting on her answer. */
  waitingOnYou: boolean
  booked: boolean
}

/** A bench stay that ended, or ends soon, which she may renew. */
export interface StayFact {
  listingId: string
  firm: string
  endsOn: string
  ended: boolean
  /** How long the stay she chose lasts, renewed on the same choice. */
  days: number
}

/** Who has her consent, and who employs her. */
export interface ConsentFacts {
  benches: Array<{ firm: string; since: string | null; stay: string | null }>
  /** Firms that asked to list her and wait on her answer. */
  asking: string[]
  /** Firms that employ her: they put her forward without asking, and tell her. */
  employers: string[]
}

export interface WorkerFacts {
  /** Is she on a firm's bench, or a firm's own employee whose seat reads only her own work. */
  seat: 'CONSULTANT' | 'EMPLOYEE'
  /** The firm her seat is at, where it is at one. */
  seatAt: string | null
  /**
   * Her own one-person company, where she is one: she is the firm and the
   * worker, so her firm never "accepts her week" in a sentence to her and
   * never owes her wages (walk three, 2026-10-26).
   */
  ownFirm?: string | null
  placements: WorkerPlacement[]
  toFile: WeekToFile[]
  returned: ReturnedWeek[]
  sent: SentWeek[]
  /** Weeks her own company bills for, said in hours and weeks, never as wages. */
  ownCompanyBills: string | null
  /** Accepted weeks with no rate on Etyme, said rather than counted as zero. */
  weeksWithNoRate: number
  papers: PaperAsk[]
  runningOut: PaperRunningOut[]
  interviews: InterviewFact[]
  /**
   * The jobs firms put her forward for, from her own pipeline: the job,
   * who put her forward, where it stands in the pipeline's own words, and
   * whether it is still open. Absent where it was not read.
   */
  putForward?: Array<{ role: string; by: string; says: string; live: boolean }>
  stays: StayFact[]
  consent: ConsentFacts
  /**
   * Where she stands against each client's time limit, for a site she is
   * on today and whose client set one: whole months counted, never rounded
   * up, across every supplier. Absent where none was read.
   */
  limits?: Array<{ site: string; months: number; capMonths: number; past: boolean
    /** YYYY-MM-DD: the day the limit falls on her contracts as booked; null where they end before it. */
    limitOn?: string | null }>
  /** Parts of her record that could not be read just now; never said as "nothing". */
  unread: Array<'weeks' | 'papers' | 'interviews' | 'consent'>
  /**
   * Whether Your page is on, where she has one to read (off by default:
   * nothing is public until she turns it on). Absent where not read, and
   * then never said either way.
   */
  pageOn?: boolean | null
}

// ── The answer ───────────────────────────────────────────────────────

/** What a card does. None of them is a twin act: each opens her page, or is her own press on her own route. */
export type WorkerAct = 'FILE_WEEK' | 'SEND_WEEK' | 'FIX_WEEK' | 'PAPER' | 'INTERVIEW' | 'RENEW' | 'CONSENT_ASK'

export interface WorkerCard {
  key: string
  act: WorkerAct
  title: string
  says: string
  /** The page the button opens; for RENEW, where to read the stay after. */
  href: string
  button: string
  /** What to do first, as the recommendation says it, where this card is first. */
  first: string
  /** RENEW only: the listing her own route renews. */
  listingId?: string
  /** PAPER only: the paper stops her work until it is on file, so it goes with the week, not after the money. */
  stopsWork?: boolean
  /** What it is, short, as the headline names it: "your week of Oct 11–17", "your I-9". */
  name: string
}

export interface WorkerTable {
  caption: string
  head: string[]
  rows: Array<{ cells: string[]; href?: string }>
}

export interface WorkerAnswer {
  kind: 'WORKER'
  /** The first message of the chat: the screen opens it with her name. */
  greeting?: boolean
  /** Where she works, one line per live chain, every firm named. */
  where?: string[]
  recommend?: RichLine
  says: string
  cards: WorkerCard[]
  /** Said once under the cards where one files a week. */
  note?: string
  more: RichLine[]
  /**
   * In the greeting, the papers asked of her that do not stop her work:
   * one line, then a card each with Upload and Later. Said after her week
   * and her pay (founder, 2026-10-19: money and the week before paperwork).
   */
  papers?: { says: string; cards: WorkerCard[] }
  /** In the greeting, after the papers: the time limit, what is new since she last looked, and the close. */
  tail?: RichLine[]
  table?: WorkerTable
  links?: Link[]
  /**
   * In the greeting, an Owner ask addressed to her at her own company
   * (./owner-asks), as the firm's queue card with Yes and No through
   * POST /api/settings/owners/:id: a seat with no role is greeted here,
   * and the ask is hers to answer whatever her role (the Owner walk,
   * 2026-11-12: "Nothing needs you today" while the ask waited on her).
   */
  queue?: QueueCard[]
}

// ── Small words ──────────────────────────────────────────────────────

const numberWord = (n: number) => countWord(n)
const r2 = (n: number) => Math.round(n * 100) / 100
const hoursWord = (n: number) => `${r2(n).toLocaleString('en-US')} hour${r2(n) === 1 ? '' : 's'}`
/** "Oct 19", the year left off: the chat is read today. */
const day = (iso: string) => formatDay(iso, { year: false })
const money = (minor: number, currency: string) => format(fromMinor(minor, currency))
const possessive = (name: string) => (/s$/i.test(name) ? `${name}’` : `${name}’s`)

/** "Oct 11–17", "Sep 27–Oct 3": a week as a person says it. */
export function weekWords(start: string, end: string): string {
  const a = day(start)
  const b = day(end)
  if (a === b) return a
  const [am] = a.split(' ')
  const [bm, bd] = b.split(' ')
  return am === bm ? `${a}–${bd}` : `${a}–${b}`
}

function listed(xs: readonly string[]): string {
  if (xs.length <= 1) return xs[0] ?? ''
  if (xs.length === 2) return `${xs[0]} and ${xs[1]}`
  return `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`
}

/**
 * Her chain in one line, every firm by name and no rate:
 * "You work at Northbend Athletic through Computer Systems Inc, employed by Tecwyn."
 */
export function chainSays(p: Pick<WorkerPlacement, 'site' | 'through' | 'employer' | 'tie'> & Partial<Pick<WorkerPlacement, 'live' | 'endDate'>>): string {
  const how = p.tie === 'EMPLOYED' ? 'employed by' : p.tie === 'PAID' ? 'paid by' : 'placed through'
  const via = p.through.length ? ` through ${p.through.join(', then ')}` : ''
  // A placement that ended is still her chain, said in the past.
  // A firm name that ends in a period ("Tecwyn Inc.") closes the sentence itself.
  const end = p.employer.endsWith('.') ? '' : '.'
  if (p.live === false) return `You worked at ${p.site}${via}${p.endDate ? ` until ${day(p.endDate)}` : ''}, ${how} ${p.employer}${end}`
  return `You work at ${p.site}${via}, ${how} ${p.employer}${end}`
}

/** The chains the greeting names: every live one, else the last one she had. */
export function chainsToSay(ps: readonly WorkerPlacement[]): string[] {
  const live = ps.filter((p) => p.live)
  if (live.length) return live.slice(0, 2).map(chainSays)
  const last = [...ps].sort((a, b) => (b.endDate ?? '').localeCompare(a.endDate ?? ''))[0]
  return last ? [chainSays(last)] : []
}

// ── What needs her ───────────────────────────────────────────────────

/** The things that are hers to do now, in the order she should do them. */
export function cardsFor(f: WorkerFacts): WorkerCard[] {
  const cards: WorkerCard[] = []

  // A week sent back first: somebody is waiting on her correction.
  for (const w of f.returned) {
    const week = weekWords(w.periodStart, w.periodEnd)
    cards.push({
      first: `Correct your week of ${week} and send it again.`,
      key: `fix:${w.periodStart}`,
      act: 'FIX_WEEK',
      title: `Your week of ${week} was sent back.`,
      says: `${w.reason ? `${w.reason.replace(/\.$/, '')}. ` : ''}Correct it and send it again.`,
      href: weekHref(w.periodStart),
      button: 'Correct my week',
      name: `your returned week of ${week}`,
    })
  }

  // A week saved and never sent.
  for (const w of f.sent.filter((s) => s.stage === 'NOT_SENT')) {
    const week = weekWords(w.periodStart, w.periodEnd)
    cards.push({
      first: `Send your week of ${week}.`,
      key: `send:${w.id}`,
      act: 'SEND_WEEK',
      title: `Your week of ${week} is saved and not sent.`,
      says: `It holds ${hoursWord(w.hours)}. Nobody can sign it until you send it.`,
      href: weekHref(w.periodStart),
      button: 'Send my week',
      name: `your unsent week of ${week}`,
    })
  }

  // A week that has ended and is not filed, oldest first. The week still
  // running is not said: telling her to file a week she is still working
  // is a nudge with nothing she can do about it yet.
  for (const w of f.toFile.filter((x) => x.ended).sort((a, b) => a.periodStart.localeCompare(b.periodStart))) {
    const week = weekWords(w.periodStart, w.periodEnd)
    const expected = w.wholeWeek && w.expectedHours != null ? `${hoursWord(w.expectedHours)} are expected; file it when you are ready.` : 'File it when you are ready.'
    const due = w.dueOn ? ` It is due ${day(w.dueOn)}.` : ''
    cards.push({
      first: `File your week of ${week} for ${w.site}.`,
      key: `file:${w.periodStart}`,
      act: 'FILE_WEEK',
      title: `Your week of ${week} isn’t filed yet.`,
      says: `${expected}${due}`,
      href: weekHref(w.periodStart),
      button: 'File my week',
      name: `your week of ${week}`,
    })
  }

  cards.push(...paperCards(f.papers))

  for (const i of f.interviews.filter((x) => x.waitingOnYou)) {
    cards.push({
      first: `Answer ${possessive(i.with)} interview request for ${i.role}.`,
      key: `interview:${i.id}`,
      act: 'INTERVIEW',
      title: `${i.with} asked to interview you for ${i.role}.`,
      says: `Round ${i.round}. Pick a time or decline on Your work.`,
      // The round itself, where Accept and Propose another time are.
      href: interviewHref(i.id),
      button: 'Answer interview',
      name: `${possessive(i.with)} interview request`,
    })
  }

  for (const s of f.stays) {
    cards.push({
      first: s.ended
        ? `Renew your stay on ${possessive(s.firm)} bench, if you want to be put forward again.`
        : `Renew your stay on ${possessive(s.firm)} bench before ${day(s.endsOn)}, if you want to stay.`,
      key: `renew:${s.listingId}`,
      act: 'RENEW',
      title: s.ended
        ? `Your stay on ${possessive(s.firm)} bench ended on ${day(s.endsOn)}.`
        : `Your stay on ${possessive(s.firm)} bench ends on ${day(s.endsOn)}.`,
      says: s.ended
        ? `Renew it and ${s.firm} can put you forward again.`
        : `After that ${s.firm} cannot put you forward. Renew it to stay.`,
      href: WHO_HAS_YOU,
      button: `Renew for ${s.days} days`,
      listingId: s.listingId,
      name: `your stay on ${possessive(s.firm)} bench`,
    })
  }

  for (const firm of f.consent.asking) {
    cards.push({
      first: `Answer ${possessive(firm)} ask to list you on its bench.`,
      key: `ask:${firm}`,
      act: 'CONSENT_ASK',
      title: `${firm} asked to list you on its bench.`,
      says: 'Nothing happens until you answer.',
      href: WHO_HAS_YOU,
      button: 'Answer',
      name: `${possessive(firm)} ask to list you`,
    })
  }

  return cards
}

/**
 * The cards for papers asked of her, alone: what a one-person firm's queue
 * and mark add for her as the worker (the firm's own decisions are the
 * firm's queue), read from her papers and nothing else of hers.
 */
export function paperCards(papers: readonly PaperAsk[]): WorkerCard[] {
  const cards: WorkerCard[] = []
  for (const p of papers) {
    const verb = p.todo === 'sign' ? 'Sign' : p.todo === 'upload' ? 'Upload' : 'Open'
    const by = p.askedBy ? ` for ${p.askedBy}` : ''
    // A renewal is said by the day the paper she holds runs out, which is
    // the day her work can stop; the ask's own due date is said only where
    // it comes first, or where she holds nothing it renews.
    const lapse = p.renews && (!p.dueOn || p.renews.runsOutOn <= p.dueOn) ? p.renews : null
    const due = lapse
      ? ` Your ${lowerFirst(lapse.name)} runs out on ${day(lapse.runsOutOn)}; send the new one before then.`
      : p.dueOn ? ` It is due ${day(p.dueOn)}.` : ''
    cards.push({
      first: lapse ? `${verb} your ${p.name}${by} before ${day(lapse.runsOutOn)}.` : `${verb} your ${p.name}${by}.`,
      key: `paper:${p.id}`,
      act: 'PAPER',
      title: `${p.name}${by}`,
      says: `${verb} it from your paperwork.${due}${p.stopsWork ? ' Your work stops until it is on file.' : ''}`,
      href: p.href,
      button: verb,
      stopsWork: p.stopsWork,
      name: `your ${lowerFirst(p.name.replace(/\s*\([^)]*\)/g, '').trim())}`,
    })
  }

  return cards
}

/** The card's action as the recommendation: what to do first. */
function recommendFor(c: WorkerCard): RichLine {
  return { says: c.first }
}

/** "Three things need you." */
export function needSays(n: number): string {
  return n === 0 ? 'Nothing needs you today.' : `${numberWord(n)} thing${n === 1 ? '' : 's'} need${n === 1 ? 's' : ''} you.`
}

/**
 * The headline with the things in it (founder, 2026-10-19: names, not
 * counts): "Three things need you: your week of Oct 11–17, your I-9 and
 * Brightmoor Staffing’s interview request." At most three are named, the
 * rest are "and n more", and fewer are named where three would run the
 * sentence to twenty words.
 */
export function needNamesSays(cards: readonly Pick<WorkerCard, 'name'>[]): string {
  const n = cards.length
  if (n === 0) return needSays(0)
  const head = needSays(n).replace(/\.$/, '')
  for (let shown = Math.min(3, n); shown >= 1; shown--) {
    const names = cards.slice(0, shown).map((c) => c.name)
    const rest = n - shown
    const list = rest > 0 ? `${names.join(', ')} and ${lowerNumber(rest)} more` : listed(names)
    const said = `${head}: ${list}.`
    if (said.split(/\s+/).length < 20) return said
  }
  return needSays(n)
}

const lowerNumber = (n: number) => countWordLower(n)

/**
 * The headline where an Owner ask waits on her beside her own work, one
 * count for both: "One thing needs you: the Owner ask below.", "Three
 * things need you: the Owner ask below, your week of Oct 11–17 and your
 * I-9." Her own things are named after the ask, two at most.
 */
export function withOwnerAsksSays(asks: number, cards: readonly Pick<WorkerCard, 'name'>[]): string {
  const total = asks + cards.length
  const head = `${countWord(total)} thing${total === 1 ? ' needs' : 's need'} you`
  const own = cards.slice(0, 2).map((c) => c.name)
  const rest = cards.length - own.length
  const parts = [`the Owner ask${asks === 1 ? '' : 's'} below`, ...own, ...(rest > 0 ? [`${lowerNumber(rest)} more`] : [])]
  return `${head}: ${listed(parts)}.`
}
/** "Professional license" → "professional license"; an acronym ("I-9", "W-4") keeps its capitals. */
const lowerFirst = (x: string) => (/^[A-Z][A-Z0-9-]/.test(x) ? x : x.charAt(0).toLowerCase() + x.slice(1))
/** Her own page, opened at the week a card is about. */
const weekHref = (periodStart: string) => `${YOUR_WORK}?week=${periodStart.slice(0, 10)}`

// ── Where each week stands ───────────────────────────────────────────

/**
 * One sent week, in the words of where it is: filed, waiting for the
 * client to sign, waiting on a firm below it, owed to her (only after her
 * employer accepted it), paid. Never a rate.
 */
export function weekStandsSays(w: SentWeek, ownFirm?: string | null): string {
  const which = `Your week of ${weekWords(w.periodStart, w.periodEnd)}`
  // Her own company is never a firm she waits on: what is left is hers.
  if (ownFirm && w.stage === 'WAITING_FOR_EMPLOYER' && (w.waitingOn ?? w.employer) === ownFirm) {
    return `${which} is signed${w.client ? ` by ${w.client}` : ''} and accepted by every firm above you.`
  }
  switch (w.stage) {
    case 'NOT_SENT':
      return `${which} is saved and not sent.`
    case 'WAITING_FOR_CLIENT':
      // A client not on Etyme signs nothing here: her page's own words, never "to sign".
      if (w.offEtyme) return `${which}: ${w.offEtyme.says}`
      return `${which} is waiting for ${w.waitingOn ?? w.client ?? 'the client'} to sign.`
    case 'WAITING_FOR_EMPLOYER': {
      const signed = w.approvedBy ? `${w.approvedBy.replace(/\.$/, '')}.` : `${which} is signed${w.client ? ` by ${w.client}` : ''}.`
      const then = w.employer && w.waitingOn && w.waitingOn !== w.employer && w.employer !== ownFirm ? `, then ${w.employer}` : ''
      const lead = w.approvedBy ? `${which}: ${signed}` : signed
      return `${lead} It waits for ${w.waitingOn ?? w.employer ?? 'your employer'} to accept it${then}.`
    }
    case 'OWED': {
      const due = w.dueOn ? `, due ${day(w.dueOn)}` : ''
      const part = w.partPaid && w.partPaid.hours > 0 ? w.partPaid : null
      if (part) {
        // Both halves, as Your work says them: what was paid and when, then what is owed for the rest.
        const paid = `${hoursWord(part.hours)} ${r2(part.hours) === 1 ? 'was' : 'were'} paid${part.on ? ` on ${day(part.on)}` : ''}`
        const rest = w.owedHours != null && w.owedHours > 0 ? `the other ${hoursWord(w.owedHours)}` : 'the rest'
        const owedPart = w.stillOwedMinor != null && w.currency ? `${money(w.stillOwedMinor, w.currency)} for ${rest} is owed to you` : `${cap1(rest)} is owed to you`
        return `${which} is accepted by ${w.employer ?? 'your employer'}. ${paid}; ${owedPart}${due}.${w.overdue ? ' Its pay day has passed.' : ''}`
      }
      const owed = w.stillOwedMinor != null && w.currency ? `${money(w.stillOwedMinor, w.currency)} is owed to you` : 'It is owed to you'
      return `${which} is accepted by ${w.employer ?? 'your employer'}. ${owed}${due}.${w.overdue ? ' Its pay day has passed.' : ''}`
    }
    case 'PAID':
      return `${which} was paid${w.paidOn ? ` on ${day(w.paidOn)}` : ''}.`
    case 'SIGNED':
      return `${which} is signed and accepted by every firm.`
  }
}

/** "24 hours paid Oct 9": the paid part of a week owed in part, for a table cell. */
export function partPaidWord(w: Pick<SentWeek, 'partPaid'>): string | null {
  const part = w.partPaid && w.partPaid.hours > 0 ? w.partPaid : null
  return part ? `${hoursWord(part.hours)} paid${part.on ? ` ${day(part.on)}` : ''}` : null
}

/** A short word for the table: where the week is. */
export function stageWord(w: SentWeek, ownFirm?: string | null): string {
  if (ownFirm && w.stage === 'WAITING_FOR_EMPLOYER' && (w.waitingOn ?? w.employer) === ownFirm) return 'Signed by every firm above you'
  switch (w.stage) {
    case 'NOT_SENT': return 'Not sent'
    case 'WAITING_FOR_CLIENT': return `Waiting for ${w.waitingOn ?? w.client ?? 'the client'} to ${w.offEtyme ? 'approve' : 'sign'}`
    case 'WAITING_FOR_EMPLOYER': return `Signed; waiting for ${w.waitingOn ?? w.employer ?? 'your employer'}`
    case 'OWED': {
      const part = partPaidWord(w)
      return `Owed to you${w.dueOn ? `, due ${day(w.dueOn)}` : ''}${part ? `; ${part}` : ''}`
    }
    case 'PAID': return `Paid${w.paidOn ? ` ${day(w.paidOn)}` : ''}`
    case 'SIGNED': return 'Signed by every firm'
  }
}

/** Newest first. */
const newest = (ws: readonly SentWeek[]) => [...ws].sort((a, b) => b.periodStart.localeCompare(a.periodStart))

/**
 * What is owed to her, and when: only weeks her employer accepted, priced
 * by payroll. A week the client signed and her employer has not accepted
 * is waiting, never owed.
 */
export function owedSays(f: Pick<WorkerFacts, 'sent' | 'ownCompanyBills' | 'weeksWithNoRate'>): { says: string; more: string[] } {
  const owed = f.sent.filter((w) => w.stage === 'OWED' && w.stillOwedMinor != null && w.stillOwedMinor > 0 && w.currency)
  const currencies = [...new Set(owed.map((w) => w.currency!))]
  const waiting = f.sent.filter((w) => w.stage === 'WAITING_FOR_CLIENT' || w.stage === 'WAITING_FOR_EMPLOYER')
  const employers = [...new Set([...f.sent.map((w) => w.employer)].filter((x): x is string => !!x))]
  const who = employers.length === 1 ? employers[0] : 'your employer'
  const more: string[] = []

  let says: string
  if (owed.length > 0 && currencies.length === 1) {
    const total = owed.reduce((n, w) => n + w.stillOwedMinor!, 0)
    const hours = owed.every((w) => w.owedHours != null) ? owed.reduce((n, w) => n + w.owedHours!, 0) : null
    says = `${money(total, currencies[0])} is owed to you` +
      (hours != null ? `, for ${hoursWord(hours)} ${who} accepted and has not paid yet.` : `, for weeks ${who} accepted and has not paid yet.`)
    const next = owed.filter((w) => !w.overdue && w.dueOn).map((w) => w.dueOn!).sort()[0]
    if (next) more.push(`The next pay day for it is ${day(next)}.`)
    const late = owed.filter((w) => w.overdue).reduce((n, w) => n + w.stillOwedMinor!, 0)
    if (late > 0) more.push(late === total ? 'All of it is past its pay day.' : `${money(late, currencies[0])} of it is past its pay day.`)
  } else if (owed.length > 0) {
    // Two currencies are two sums; one figure across them is not a number anybody can stand behind.
    says = owed.map((w) => `${money(w.stillOwedMinor!, w.currency!)} for your week of ${weekWords(w.periodStart, w.periodEnd)}`).join('; ') + ' is owed to you.'
  } else {
    says = 'Nothing is owed to you right now.'
  }

  if (waiting.length > 0) {
    const hours = waiting.reduce((n, w) => n + w.hours, 0)
    const firms = [...new Set(waiting.map((w) => w.waitingOn).filter((x): x is string => !!x))]
    more.push(
      `${numberWord(waiting.length)} week${waiting.length === 1 ? '' : 's'} you sent, ${hoursWord(hours)}, ${waiting.length === 1 ? 'is' : 'are'} not owed yet.` +
      (firms.length ? ` ${waiting.length === 1 ? 'It waits' : 'They wait'} for ${listed(firms)}.` : ''),
    )
    // The rule, said every time a week waits: her employer's acceptance, not the client's signature.
    more.push(`A week is owed to you once ${who} accepts it, not when the client signs it.`)
  }
  if (f.ownCompanyBills) more.push(f.ownCompanyBills)
  if (f.weeksWithNoRate > 0) {
    more.push(`${numberWord(f.weeksWithNoRate)} accepted week${f.weeksWithNoRate === 1 ? ' has' : 's have'} no rate on Etyme; ${who} has ${f.weeksWithNoRate === 1 ? 'it' : 'those'}.`)
  }
  return { says, more }
}

const UNREAD_WORDS: Record<WorkerFacts['unread'][number], string> = {
  weeks: 'your weeks and pay',
  papers: 'your paperwork',
  interviews: 'your interviews',
  consent: 'who has your consent',
}

/** Said where part of her record could not be read: never "nothing" in its place. */
export function unreadSays(unread: WorkerFacts['unread']): RichLine | null {
  if (unread.length === 0) return null
  return { says: `Etyme could not read ${listed(unread.map((u) => UNREAD_WORDS[u]))} just now, so they are not in this list. Staff have been told.` }
}

/** Nothing on the record about her as a worker yet, in the words of her seat. */
function nothingYet(f: WorkerFacts): string {
  return f.seat === 'CONSULTANT'
    ? 'Nobody has placed you yet. Firms find you through Your page.'
    : `Nothing on the record is about you as a worker yet. Ask ${f.seatAt ? `${possessive(f.seatAt)} owner` : 'your company’s owner'} for the work you need.`
}

const YOUR_PAGE = '/dashboard/my-page'

/**
 * A new worker's one next act (onboarding walk, 2026-10-27): Your page is
 * off by default, so the greeting says it is off and offers to turn it on,
 * with a paper to put on file beside it. Null for a firm's own employee,
 * whose work comes from her firm, and where whether the page is on was
 * not read.
 */
export function newWorkerAct(f: Pick<WorkerFacts, 'seat' | 'pageOn'>): RichLine | null {
  if (f.seat !== 'CONSULTANT' || f.pageOn == null) return null
  return f.pageOn
    ? { says: 'Nobody has placed you yet. Your page is on, so firms can find you. Put a paper on file next.', links: [{ text: 'Put a paper on file', href: YOUR_PAPERWORK }] }
    : {
        says: 'Your page is off. Turn on Your page so firms can find you, and put a paper on file.',
        links: [{ text: 'Turn on Your page', href: YOUR_PAGE }, { text: 'put a paper on file', href: YOUR_PAPERWORK }],
      }
}

/** No week, placement, listing, paper or interview names her. */
function noWork(f: WorkerFacts): boolean {
  return f.placements.length === 0 && f.sent.length === 0 && f.toFile.length === 0 && f.returned.length === 0 &&
    f.papers.length === 0 && f.interviews.length === 0 && f.consent.benches.length === 0 && f.consent.employers.length === 0 &&
    f.stays.length === 0 && f.unread.length === 0
}

/** Lines in the greeting under the headline, before the papers: what fits. */
export const WORKER_LINES = 4

const lowerWord = (n: number) => countWordLower(n)

/**
 * Where she stands against a client's time limit, in whole months:
 * "You are six months into Northbend Athletic’s eighteen-month time limit."
 */
export function limitLine(l: { site: string; months: number; capMonths: number; past: boolean }): string {
  const cap = `${possessive(l.site)} ${lowerWord(l.capMonths)}-month time limit`
  if (l.past || l.months >= l.capMonths) return `You have reached ${cap}.`
  if (l.months < 1) return `You are under a month into ${cap}.`
  return `You are ${lowerWord(l.months)} month${l.months === 1 ? '' : 's'} into ${cap}.`
}

/** The papers asked of her that do not stop her work, as one line: "Two papers are asked of you: the X and the Y." */
export function papersLine(cards: readonly WorkerCard[]): string {
  // "Non-disclosure agreement" reads "your non-disclosure agreement"; an acronym keeps its capitals.
  const names = cards.map((c) => {
    const name = c.title.replace(/ for .*$/, '')
    return `your ${/^[A-Z][a-z]/.test(name) ? name[0].toLowerCase() + name.slice(1) : name}`
  })
  return `${cap1(numberWord(cards.length))} paper${cards.length === 1 ? ' is' : 's are'} asked of you: ${listed(names)}.`
}

const cap1 = (x: string) => (x ? x[0].toUpperCase() + x.slice(1) : x)

/**
 * Her latest week sent, where it stands, with its link: "Your week of Oct
 * 11–17 is signed and accepted by every firm." Null where she has sent
 * none. The worker's greeting says it, and so does a one-person firm's,
 * because she is the firm and the worker at once (handoffs station,
 * 2026-10-20: Colleen Byrne was the one worker of thirteen whose greeting
 * never said her week was signed — her seat reads the firm's greeting).
 */
export function latestWeekLine(f: Pick<WorkerFacts, 'sent'> & Partial<Pick<WorkerFacts, 'ownFirm'>>): RichLine | null {
  const latest = newest(f.sent.filter((w) => w.stage !== 'NOT_SENT'))[0]
  if (!latest) return null
  // A week waiting for a client not on Etyme offers her page's links, the attach link first.
  if (latest.stage === 'WAITING_FOR_CLIENT' && latest.offEtyme?.links.length) {
    return { says: weekStandsSays(latest, f.ownFirm), links: latest.offEtyme.links.map((l) => ({ text: l.says, href: l.href })) }
  }
  return { says: weekStandsSays(latest, f.ownFirm), links: [{ text: `Your week of ${weekWords(latest.periodStart, latest.periodEnd)}`, href: `/dashboard/weeks/${latest.id}` }] }
}

/**
 * What needs her today, then where her weeks stand, the chain she works
 * through, and what Etyme does not do. With `greeting`, the first message
 * of the chat, in the founder's order (2026-10-19): her chain in one line;
 * her week, who holds it and when it is due; what she is owed; then the
 * papers that do not stop her work as one line with a card each; then the
 * time limit.
 */
export function workerToday(
  f: WorkerFacts,
  opts: {
    greeting?: boolean
    notices?: { shown: readonly NoticeLine[]; older: number }
    threads?: { shown: readonly ThreadNote[]; more: number }
    now?: Date
    /** The Owner asks addressed to her (./owner-asks): said first, as the recommendation, and counted in the headline. */
    owners?: { lead: RichLine | null; cards: readonly QueueCard[] }
    /** Who gives a firm's own seat with no role its role (./no-role), said under the headline in place of "nothing yet". */
    noRole?: string | null
  } = {},
): WorkerAnswer {
  const cards = cardsFor(f)
  // A paper that does not stop the work waits until after the money.
  const later = cards.filter((c) => c.act === 'PAPER' && !c.stopsWork)
  const first = cards.filter((c) => !later.includes(c))
  const shown = first.slice(0, 5)
  const lines: RichLine[] = []

  const unread = unreadSays(f.unread)
  if (unread) lines.push(unread)

  const latest = latestWeekLine(f)
  if (latest) lines.push(latest)
  const owed = owedSays(f)
  if (f.sent.some((w) => w.stage === 'OWED')) lines.push({ says: owed.says })
  // The rule, whenever a week waits: owed once her employer accepts it, not when the client signs it.
  const rule = owed.more.find((m) => m.startsWith('A week is owed to you once'))
  if (rule) lines.push({ says: rule })
  for (const p of f.runningOut.slice(0, 1)) {
    lines.push({ says: `Your ${p.name} runs out on ${day(p.runsOutOn)}.${p.stopsWork ? ' Your work stops if it lapses.' : ''}`, links: [{ text: `Your ${p.name}`, href: YOUR_PAPERWORK }] })
  }
  const booked = f.interviews.find((i) => i.booked)
  if (booked) lines.push({ says: `Your interview with ${booked.with} for ${booked.role} is booked. The time is on Your work.`, links: [{ text: 'Your work', href: YOUR_WORK }] })
  if (first.length > shown.length) lines.push({ says: `${numberWord(first.length - shown.length)} more ${first.length - shown.length === 1 ? 'is' : 'are'} on Your work.`, links: [{ text: 'Your work', href: YOUR_WORK }] })
  // A new worker is recommended her one next act; the old sentence stays only where that could not be read.
  const firstAct = noWork(f) ? newWorkerAct(f) : null
  // A firm's own seat with no role is told who gives her one, in place of "nothing yet" (./no-role).
  if (f.seat !== 'CONSULTANT' && opts.noRole) lines.push({ says: opts.noRole })
  else if (noWork(f) && !firstAct) lines.push({ says: nothingYet(f) })

  const more = lines.slice(0, WORKER_LINES)
  const tail: RichLine[] = []
  for (const l of f.limits ?? []) tail.push({ says: limitLine(l) })
  // What the notices and conversations said, never counted in the lines above, as on a firm's greeting.
  if (opts.greeting && (opts.notices || opts.threads)) {
    tail.push(...sinceSays(opts.notices?.shown ?? [], opts.notices?.older ?? 0, { now: opts.now, worker: true, threads: opts.threads?.shown, moreThreads: opts.threads?.more }))
  }
  // Decision 213: no closing line on how Etyme works; the greeting is her act and her count.

  const lead = shown[0] ?? later[0]
  // An Owner ask addressed to her leads: only she can answer it, and the company's ownership waits on it.
  const asks = opts.greeting ? [...(opts.owners?.cards ?? [])] : []
  const askLead = asks.length ? opts.owners?.lead ?? null : null
  return {
    kind: 'WORKER',
    ...(opts.greeting ? { greeting: true, where: chainsToSay(f.placements) } : {}),
    ...(askLead ? { recommend: askLead } : lead ? { recommend: recommendFor(lead) } : firstAct ? { recommend: firstAct } : {}),
    says: `${asks.length ? withOwnerAsksSays(asks.length, [...first, ...later]) : needNamesSays([...first, ...later])}`,
    ...(asks.length ? { queue: asks } : {}),
    cards: shown,
    more,
    ...(later.length ? { papers: { says: papersLine(later), cards: later } } : {}),
    ...(tail.length ? { tail } : {}),
  }
}

// ── What she asks ────────────────────────────────────────────────────

export type WorkerIntent =
  | 'HELP' | 'NEEDS' | 'SIGNED' | 'OWED' | 'PAPERS' | 'CONSENT' | 'CHAIN' | 'MY_RATE' | 'THEIR_RATE'
  | 'FILE' | 'SIGN_WEEK' | 'EXTEND' | 'LAST_PAID' | 'JOBS' | 'INTERVIEWS' | 'CONTRACT_END' | 'GENERAL' | 'ANOTHER' | 'MONTHS' | 'NOT_YET'

const lowerOf = (t: string) => t.toLowerCase().normalize('NFC').replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim()

/**
 * "What does Lucía earn?", "How much is Omar paid?", "Lucía's salary":
 * another person's pay, asked by a name that is not her own (walk three,
 * 2026-10-26: Helena read "I cannot answer that yet"). Refused in a
 * sentence, never left to "not yet". Lower-cased text, as `lowerOf` gives.
 */
export function somebodyElsesPay(t: string): boolean {
  const NAME = String.raw`(?!i\b|you\b|we\b|they\b|my\b|your\b|our\b)[\p{L}][\p{L}'-]*(?: [\p{L}][\p{L}'-]*)?`
  return new RegExp(String.raw`^(what|how much) (does|did|do|will|would) ${NAME} (earn|make|get paid|take home)\b`, 'u').test(t) ||
    new RegExp(String.raw`^how much (is|was|are|were) ${NAME} (paid|earning|making)\b`, 'u').test(t) ||
    new RegExp(String.raw`\b(?!my\b|your\b|our\b)[\p{L}][\p{L}-]*'s? (pay|pay rate|rate|salary|wages?|earnings)\b`, 'u').test(t)
}

/** Read what a worker typed into one of the rule questions. */
export function readWorkerAsk(raw: string): WorkerIntent {
  const t = lowerOf(raw)
  if (!t || /^(help|\?|what can you do\??|what do you answer\??)$/.test(t)) return 'HELP'
  if (generalAsk(t)) return 'GENERAL'
  if (/\b(mark-?up|margin)s?\b|\bbill rate\b|\b(charges?|bills?) (for|them|us)\b|\bpays? (for|them) (me|my)\b|\bpay(s)? (\w+ ){0,2}for me\b|\bwhat does \w+( \w+){0,3} (pay|charge|bill)\b/.test(t)) return 'THEIR_RATE'
  if (anotherBook(t) || /\b(other|another) (person|people|consultants?|workers?|contractors?)'?s?\b|\b(colleague|coworker|co-worker)s?'? (pay|rate|salary)\b/.test(t) || somebodyElsesPay(t)) return 'ANOTHER'
  if (/^(file|submit|enter|log|send|fill in|fill out|put in)\b.*\b(week|hours|timesheet|time)\b|\b(file|submit|log|enter) (it|them) for me\b/.test(t)) return 'FILE'
  if (/^(approve|sign|accept)\b.*\b(week|hours|timesheet)\b/.test(t)) return 'SIGN_WEEK'
  if (/^(please |can you |could you )?(extend|lengthen)\b/.test(t) || /\bextend (my|the) (contract|placement|assignment|project)\b/.test(t)) return 'EXTEND'
  if (asksMonths(t)) return 'MONTHS'
  if (/^(what|who|anything)\b.*\b(needs?|waiting on|waits? (for|on))\s+me\b|^what do i (need|have) to do\b|^(needs me|my queue|what is waiting( on me)?)\??$/.test(t)) return 'NEEDS'
  if (/\b(contract|placement|assignment|project)s?\b.*\b(end|ends|ending|finish|finishes|over|last day)\b|\bmy last day\b|\bwhen do i (finish|roll ?off)\b/.test(t)) return 'CONTRACT_END'
  if (/\b(last|latest) (paid|pay ?check|payment|pay)\b|\bwhen was i (last )?paid\b|\bwhen did i (last )?get paid\b/.test(t)) return 'LAST_PAID'
  if (/\b(is there|are there|any) (a |any )?(jobs?|work|roles?|openings?|positions?) (for me|i can)\b|\bjobs? for me\b|\bfind me (a )?(job|work|role)\b|\bwhat jobs?\b.*\b(me|i)\b/.test(t)) return 'JOBS'
  if (/\b(my (pay )?rate|my hourly|hourly rate|what am i paid (an|per) hour|my pay rate)\b/.test(t)) return 'MY_RATE'
  if (/\b(owed|owe me|get paid|pay ?day|paycheck|pay check|when (do|will) i (be )?paid|when am i (being )?paid|how much (do|will|have) i|been paid|my pay\b)/.test(t)) return 'OWED'
  if (/\b(sign(ed)?|approved?|accept(ed)?|sign(ed)? off)\b/.test(t) && /\b(week|weeks|hours|timesheets?)\b/.test(t)) return 'SIGNED'
  // "Which timesheets are waiting?", "weeks not sent": where each of her weeks stands (213 r4 item 5).
  if (/\b(waiting|pending|unsigned|not sent|outstanding)\b/.test(t) && /\b(week|weeks|hours|timesheets?)\b/.test(t)) return 'SIGNED'
  // "What is on hold?": where each of her weeks stands (decision 213).
  if (/\b(on hold|held( up)?)\b/.test(t)) return 'SIGNED'
  if (/\b(papers?|paperwork|documents?|docs|upload|forms?|i-9|license|certificates?)\b/.test(t)) return 'PAPERS'
  if (/\binterviews?\b/.test(t)) return 'INTERVIEWS'
  if (/\b(consent|who has (me|my)|benches|bench|marketing me|put me forward|submit me|list(ed|s)? me)\b/.test(t)) return 'CONSENT'
  if (/\b(who (employs|pays) me|my employer|who do i work for|my chain|which firms?|my agency|my vendor)\b/.test(t)) return 'CHAIN'
  return 'NOT_YET'
}

/**
 * "How long have I been at Northbend?", "months here", "how long until my
 * time limit", "when do I reach the limit": her own months against the
 * client's time limit. Pure.
 */
export function asksMonths(t: string): boolean {
  return (
    /\bhow long (have i been|am i|have i worked|have i stayed)\b/.test(t) ||
    /\bhow many months\b/.test(t) ||
    /\bmonths? (here|on site|at \w+|so far)\b/.test(t) ||
    /\b(my )?(time limit|tenure)\b/.test(t) ||
    /\bwhen do i (reach|hit) (the|my) limit\b/.test(t)
  )
}

/**
 * Her months against each client's limit, from the same reading her
 * greeting says, and the day the limit falls on her contracts as booked:
 * "You are six months into Northbend Athletic’s eighteen-month time limit.
 * Your contracts as booked end before you reach it."
 */
export function monthsSays(limits: NonNullable<WorkerFacts['limits']>): string {
  if (limits.length === 0) return 'No client you are on site with sets a time limit.'
  const lines = limits.map((l) => {
    const where = limitLine(l)
    if (l.past || l.months >= l.capMonths) return where
    return l.limitOn
      ? `${where} You reach it on ${formatDay(l.limitOn)}, on your contracts as booked.`
      : `${where} Your contracts as booked end before you reach it.`
  })
  return `${lines.join(' ')}`
}

/** The record read for one answer: one read, the worker's own. */
export interface WorkerReaders {
  facts(): Promise<WorkerFacts>
  /**
   * For a one-person firm: the last payment her firm received on a bill,
   * which is how she is paid. Null where none is on the record.
   */
  firmPaid?(): Promise<{ on: string; amountMinor: number; currency: string; from: string | null; bill: string | null } | null>
}

const text = (says: string, links?: Link[]): WorkerAnswer => ({ kind: 'WORKER', says, cards: [], more: [], ...(links?.length ? { links } : {}) })

/** One answer to one message from a worker. Rules only; nothing here reaches a model. */
export async function respondWorker(question: string, read: WorkerReaders): Promise<WorkerAnswer> {
  const intent = readWorkerAsk(question)
  switch (intent) {
    case 'HELP':
      return text(`I answer from your own record. ${WORKER_ANSWERS}`)
    case 'GENERAL':
      return text(ONLY_YOUR_WORK)
    case 'ANOTHER':
      return text(NOT_ANOTHER_PERSON)
    case 'THEIR_RATE':
      return text(NOT_THEIR_RATE)
    case 'NOT_YET':
      // Decision 213: an unclear ask gets one short question; a clear one no rule reads is said honestly.
      return text(unclearAsk(question) ? WORKER_CLARIFY : `I cannot answer that yet. ${WORKER_ANSWERS}`)
    default:
      break
  }

  const f = await read.facts()
  const unread = unreadSays(f.unread)
  const withUnread = (a: WorkerAnswer, part: WorkerFacts['unread'][number]): WorkerAnswer =>
    f.unread.includes(part) && unread ? { ...a, says: unread.says, cards: [], more: [], table: undefined, recommend: undefined } : a

  switch (intent) {
    case 'NEEDS':
      return workerToday(f)

    case 'FILE': {
      const card = cardsFor(f).find((c) => c.act === 'FIX_WEEK' || c.act === 'SEND_WEEK' || c.act === 'FILE_WEEK')
      const thisWeek = f.toFile.find((w) => !w.ended)
      const open = card ?? (thisWeek ? {
        key: `file:${thisWeek.periodStart}`, act: 'FILE_WEEK' as const,
        first: `File your week of ${weekWords(thisWeek.periodStart, thisWeek.periodEnd)} for ${thisWeek.site}.`,
        title: `Your week of ${weekWords(thisWeek.periodStart, thisWeek.periodEnd)} is open.`,
        says: 'File the days you have worked when you are ready.', href: weekHref(thisWeek.periodStart), button: 'File my week',
        name: `your week of ${weekWords(thisWeek.periodStart, thisWeek.periodEnd)}`,
      } : null)
      return withUnread({
        kind: 'WORKER',
        says: open ? FILE_IT_YOURSELF : `${FILE_IT_YOURSELF} Every week you can file is filed.`,
        cards: open ? [open] : [],
        more: [],
        links: open ? [] : [{ label: 'Open Your work', href: YOUR_WORK }],
      }, 'weeks')
    }

    case 'SIGN_WEEK': {
      const p = f.placements.find((x) => x.live) ?? f.placements[0]
      const signer = p ? p.site : 'the client'
      const accepter = p ? p.employer : 'your employer'
      // Her own firm accepts nothing from her: it is her. Who files comes
      // first, and no order is claimed between the client's approval and
      // the employer's acceptance: the employer may accept first (Area E,
      // 2026-11-14).
      if (f.ownFirm && accepter === f.ownFirm) return text(`Etyme never signs a week. You file it, ${signer} approves it, and each firm above you accepts it.`)
      return text(`Etyme never signs a week. You file it, ${signer} approves it, and ${accepter} accepts it.`)
    }

    case 'EXTEND': {
      // Refused in a sentence that says who may (the never floor, CLAUDE.md
      // "The job twin"): an extension is agreed between the client and the
      // firm that employs her, and that firm extends her line.
      const p = f.placements.find((x) => x.live) ?? f.placements[0]
      if (!p) return withUnread(text('Etyme never extends a contract, and you have no contract on the record to extend.'), 'weeks')
      return withUnread(text(
        `Etyme never extends a contract; ${p.employer} extends yours with ${p.site}. Ask ${p.employer}.`,
        [{ label: 'Open Your work', href: YOUR_WORK }],
      ), 'weeks')
    }

    case 'LAST_PAID': {
      const paid = f.sent.filter((w) => w.stage === 'PAID' && w.paidOn).sort((a, b) => (b.paidOn ?? '').localeCompare(a.paidOn ?? ''))
      const w = paid[0]
      if (!w && f.ownFirm) {
        // A one-person firm is paid when her bills are paid; she has no employer's payroll.
        const got = read.firmPaid ? await read.firmPaid().catch(() => null) : null
        if (got) {
          return withUnread(text(
            `${got.from ?? 'A customer'} last paid ${f.ownFirm} ${money(got.amountMinor, got.currency)} on ${day(got.on)}${got.bill ? `, on bill ${got.bill}` : ''}.`,
            [{ label: 'Open Bills', href: '/dashboard/invoices' }],
          ), 'weeks')
        }
        return withUnread(text(
          `No payment to ${f.ownFirm} is on Etyme yet. Ask “What have I billed and not been paid?” to see what is due.`,
          [{ label: 'Open Bills', href: '/dashboard/invoices' }],
        ), 'weeks')
      }
      if (!w) {
        return withUnread(text(
          `No pay to you is recorded on Etyme yet. ${f.ownCompanyBills ? 'Your own company bills for your weeks, so its bills say what was paid.' : 'Your employer’s payroll records it here once it pays a week.'}`,
          [{ label: 'Open Your work', href: YOUR_WORK }],
        ), 'weeks')
      }
      return withUnread(text(
        `You were last paid on ${day(w.paidOn!)}, for your week of ${weekWords(w.periodStart, w.periodEnd)}${w.employer ? `, by ${w.employer}` : ''}.`,
        [{ label: 'Open Your work', href: YOUR_WORK }],
      ), 'weeks')
    }

    case 'JOBS': {
      // The answer is what firms holding her consent did with it, read
      // from her own pipeline, never a list of jobs.
      const open = (f.putForward ?? []).filter((x) => x.live)
      const firms = f.consent.benches.map((b) => b.firm)
      const who = firms.length
        ? `${listed(firms)} ${firms.length === 1 ? 'holds' : 'hold'} your consent to put you forward.`
        : 'No firm holds your consent to put you forward yet.'
      if (open.length === 0) {
        return withUnread({
          kind: 'WORKER', says: `No job you were put forward for is open now. ${who}`, cards: [],
          more: [{ says: 'The firms that hold your consent are the ones who put you forward.' }],
          links: [{ label: 'Open Who has you', href: WHO_HAS_YOU }],
        }, 'interviews')
      }
      const first = open[0]
      return withUnread({
        kind: 'WORKER',
        says: `${first.by} put you forward for ${first.role}. ${open.length === 1 ? 'It is' : `${numberWord(open.length)} jobs are`} still open.`,
        cards: cardsFor(f).filter((c) => c.act === 'INTERVIEW'),
        more: [{ says: 'The firms that hold your consent are the ones who put you forward.' }],
        table: {
          caption: 'Jobs you were put forward for, still open',
          head: ['Job', 'Put forward by', 'Where it is'],
          rows: open.slice(0, 8).map((x) => ({ cells: [x.role, x.by, x.says] })),
        },
        links: [{ label: 'Open Your work', href: YOUR_WORK }],
      }, 'interviews')
    }

    case 'SIGNED': {
      const ws = newest(f.sent).slice(0, 6)
      if (ws.length === 0) {
        const file = cardsFor(f).find((c) => c.act === 'FILE_WEEK')
        return withUnread({ kind: 'WORKER', says: 'You have not sent a week yet.', cards: file ? [file] : [], ...(file ? { note: NEVER_FILES } : {}), more: [] }, 'weeks')
      }
      return withUnread({
        kind: 'WORKER',
        says: `${weekStandsSays(ws[0], f.ownFirm)}`,
        cards: [],
        more: [],
        table: {
          caption: 'Your weeks, newest first',
          head: ['Week', 'Hours', 'Where it is'],
          rows: ws.map((w) => ({ cells: [weekWords(w.periodStart, w.periodEnd), r2(w.hours).toLocaleString('en-US'), stageWord(w, f.ownFirm)], href: `/dashboard/weeks/${w.id}` })),
        },
        links: [
          // The newest week waiting for a client not on Etyme: the way to attach, as her page offers it.
          ...(ws[0].stage === 'WAITING_FOR_CLIENT' ? (ws[0].offEtyme?.links ?? []).map((l) => ({ label: l.says, href: l.href })) : []),
          { label: 'Open Your work', href: YOUR_WORK },
        ],
      }, 'weeks')
    }

    case 'OWED': {
      const o = owedSays(f)
      const priced = newest(f.sent.filter((w) => (w.stage === 'OWED' || w.stage === 'PAID'))).slice(0, 6)
      return withUnread({
        kind: 'WORKER',
        says: `${o.says}`,
        cards: [],
        more: o.more.map((says) => ({ says })),
        ...(priced.length ? {
          table: {
            caption: 'Weeks your employer accepted',
            head: ['Week', 'Hours', 'Owed', 'Pay day'],
            rows: priced.map((w) => ({
              cells: [
                weekWords(w.periodStart, w.periodEnd),
                r2(w.hours).toLocaleString('en-US'),
                w.stage === 'PAID' ? 'Paid'
                  : w.stillOwedMinor != null && w.currency ? `${money(w.stillOwedMinor, w.currency)}${partPaidWord(w) ? `; ${partPaidWord(w)}` : ''}`
                    : 'Not priced here',
                w.stage === 'PAID' ? (w.paidOn ? day(w.paidOn) : '—') : (w.dueOn ? day(w.dueOn) : '—'),
              ],
              href: `/dashboard/weeks/${w.id}`,
            })),
          },
        } : {}),
        links: [{ label: 'Open Your work', href: YOUR_WORK }],
      }, 'weeks')
    }

    case 'PAPERS': {
      const cards = cardsFor(f).filter((c) => c.act === 'PAPER')
      const more: RichLine[] = f.runningOut.map((p) => ({ says: `Your ${p.name} runs out on ${day(p.runsOutOn)}.${p.stopsWork ? ' Your work stops if it lapses.' : ''}` }))
      return withUnread({
        kind: 'WORKER',
        says: `${cards.length === 0 ? 'No paper is asked of you.' : `${numberWord(cards.length)} paper${cards.length === 1 ? ' is' : 's are'} asked of you.`}`,
        ...(cards.length ? { recommend: recommendFor(cards[0]) } : {}),
        cards,
        more,
        links: [{ label: 'Open Your paperwork', href: YOUR_PAPERWORK }],
      }, 'papers')
    }

    case 'INTERVIEWS': {
      const cards = cardsFor(f).filter((c) => c.act === 'INTERVIEW')
      const booked = f.interviews.filter((i) => i.booked)
      return withUnread({
        kind: 'WORKER',
        says: `${cards.length === 0 ? 'No interview is waiting on your answer.' : `${numberWord(cards.length)} interview${cards.length === 1 ? ' waits' : 's wait'} on your answer.`}`,
        cards,
        more: booked.map((i) => ({ says: `Your interview with ${i.with} for ${i.role} is booked. The time is on Your work.` })),
        links: [{ label: 'Open Your work', href: YOUR_WORK }],
      }, 'interviews')
    }

    case 'CONSENT': {
      const c = f.consent
      const more: RichLine[] = []
      const says = c.benches.length === 0
        ? 'No firm holds your consent to put you forward.'
        : `${numberWord(c.benches.length)} firm${c.benches.length === 1 ? ' holds' : 's hold'} your consent to put you forward: ${listed(c.benches.map((b) => b.firm))}.`
      for (const b of c.benches) if (b.stay) more.push({ says: b.stay })
      for (const e of c.employers) more.push({ says: `${e} employs you, so it puts you forward without asking. You are told each time.` })
      const cards = cardsFor(f).filter((x) => x.act === 'CONSENT_ASK' || x.act === 'RENEW')
      return withUnread({
        kind: 'WORKER', says: `${says}`, cards, more,
        links: [{ label: 'Open Who has you', href: WHO_HAS_YOU }],
      }, 'consent')
    }

    case 'CHAIN': {
      const chains = chainsToSay(f.placements)
      if (chains.length === 0) return withUnread(text(nothingYet(f)), 'weeks')
      return withUnread({
        kind: 'WORKER',
        says: chains.join(' '),
        cards: [],
        more: [{ says: 'You see every firm in your chain. What one firm charges another stays between them.' }],
        links: [{ label: 'Open Your work', href: YOUR_WORK }],
      }, 'weeks')
    }

    case 'MONTHS': {
      // The same reading her greeting's line comes from (worker-read's `limits`).
      if (!f.limits) return text('Your months against the time limit could not be read just now. Open Your work to see them.', [{ label: 'Open Your work', href: YOUR_WORK }])
      return { kind: 'WORKER', says: monthsSays(f.limits), cards: [], more: [], links: [{ label: 'Open Your work', href: YOUR_WORK }] }
    }

    case 'CONTRACT_END': {
      const ps = f.placements.filter((p) => p.live)
      if (ps.length === 0) return withUnread(text('You have no live contract on the record.'), 'weeks')
      const lines = ps.map((p) => p.endDate
        ? `Your contract at ${p.site} ends on ${formatDay(p.endDate)}.`
        : `Your contract at ${p.site} has no end date on the record.`)
      return withUnread({ kind: 'WORKER', says: `${lines.join(' ')}`, cards: [], more: [], links: [{ label: 'Open Your work', href: YOUR_WORK }] }, 'weeks')
    }

    case 'MY_RATE': {
      const ps = f.placements.filter((p) => p.live)
      if (ps.length === 0) return withUnread(text('You have no live placement, so there is no rate to show.'), 'weeks')
      const lines = ps.map((p) => p.payRateMinor != null && p.payCurrency
        ? `At ${p.site}, ${p.employer} pays you ${money(p.payRateMinor, p.payCurrency)} an hour.`
        : (p.rateNote ?? `Your rate at ${p.site} is not on Etyme; ${p.employer} has it.`))
      return withUnread({ kind: 'WORKER', says: lines.join(' '), cards: [], more: [], links: [{ label: 'Open Your work', href: YOUR_WORK }] }, 'weeks')
    }
  }
  return text(`I cannot answer that yet. ${WORKER_ANSWERS}`)
}
