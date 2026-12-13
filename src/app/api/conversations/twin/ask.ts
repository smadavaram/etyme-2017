/**
 * Ask Etyme: what a person types into the chat in Conversations and what
 * comes back. Pure — no database, no model, no network — so the rules are
 * tested as rules (`__tests__/invariants/twin-conversation.test.ts`).
 *
 * The founder named it "Ask Etyme" on 2026-10-12 and put it in
 * Conversations; underneath it is the program manager twin's second door
 * (CLAUDE.md, "The job twin"): rules first, the model second. These are
 * answered from the ledger and the record by plain code before any model
 * is called:
 *
 *   what needs me (today)                 the twin's questions, who else is asked, the time limit
 *   who is near the time limit            the twin's time-limit warnings, newest per person
 *   what did we spend by supplier         invoice receipts billed to you this month, per supplier
 *   which weeks are unsigned              weeks waiting for your signature, oldest first
 *   why <entry>                           the ledger's own rule and rationale
 *   approve <item>                        a confirm card; the chat calls the one approval route
 *   reject <item> because <reason>        the same, with the reason
 *   invoice variance by supplier …        per supplier, from the twin's invoice verdicts
 *
 * Anything else is first held to the transaction (./transaction): a
 * general question, or one about another company's book, is refused in
 * one sentence before any model is called. What is left goes to the
 * model with the ledger lines as context, only where the company turned
 * it on and a key is configured, and an answer that cites none of those
 * lines is not shown (`grounded`). The model describes; it never acts and
 * it is never the gate. Nothing in this file writes state: a yes or a no
 * is sent by the panel to POST /api/twin/approvals/:id, the one door the
 * web and Teams share, and the route keeps the seat's own conversation
 * through lib/ask-etyme-thread and nothing else.
 */

import { formatDay, formatMonth, formatMonthLong } from '@/lib/format-date'
import { receiptsLink } from '@/lib/money/ap-words'
import { modelFor } from '@/lib/model-ids'
import { gatewayHealth } from '@/lib/model-gateway/health'
import { format, fromMinor } from '@/lib/money'
import { desksHolding, type Permission, hasPermission, hasAnyPermission } from '@/lib/permissions'
import { newMasker, type MaskVocabulary } from './mask'
import {
  readCommission, commissionAnswer, commissionTable, periodAsked, CLIENT_COMMISSION_REFUSAL, commissionDoorsOn, commissionDoor,
  type CommissionAsked, type CommissionRead, type CommissionWhen,
} from './commission-answer'
import { isBankHeld, heldReason, checksTheBank, heldHref, bankHeldName, heldOnBankSays, CHECK_THE_BANK, OPEN_THE_RECEIPT } from './held-receipt'
import { ITEM_WORDS, itemHref, CHECKLIST_HREF, type ItemKey } from '@/lib/setup-checklist'
import { WEEK_WORDS, weekActOf } from '@/lib/notify/week-words'
import type { BillCardPayload } from '@/lib/money/supplier-bills'
import { supplierToldSays } from '@/lib/money/invoice-hold'
import { offRecord, asksAboutFirmMoney, anotherFirmsMoneyOnRecord, writingAsk, shortAsk, NOT_ANOTHER_BOOK, ONLY_THE_RECORD } from './transaction'
import type { WorkerAnswer } from './worker'
import { isTwinAct } from '@/lib/autonomy'
import { isPasswordNotice } from '@/lib/password-words'
import { countWord, countWordLower } from './count-words'
import {
  readGiveAccess, readWhoHolds, draftGiveAccess, whoHoldsSays, whoHoldsTable, asksFirmWide, ACCESS_LINK, GIVE_ACCESS_ACT,
  type GiveAccessAsked, type GrantOffer, type GrantBody, type RoleHolders, type GrantHeld,
} from './access'
import { getNavForKind, menuFor, ASK_ETYME_HREF, ACTIVITY_LOG_LABEL, IMPORT_RECORDS_LABEL, SETTINGS_GROUPS, type NavSection, type NavItem, type CompanyKind, type MenuGroup } from '@/lib/nav-table'

// ── What was asked ───────────────────────────────────────────────────

export type Intent =
  | { kind: 'HELP' }
  | { kind: 'NEEDS' }
  | { kind: 'WHY'; ref: string | null }
  | { kind: 'DECIDE'; decision: 'APPROVED' | 'REJECTED'; ref: string; reason: string | null }
  | { kind: 'VARIANCE' }
  | { kind: 'TIME_LIMIT' }
  | { kind: 'SPEND' }
  | { kind: 'WEEKS' }
  | { kind: 'NEVER'; act: NeverAct }
  | { kind: 'MARGIN' }
  /** What another company pays its other suppliers: closed by rule, before any model (213). */
  | { kind: 'OTHER_RATES' }
  /** "What did I earn in commission this period?": money's commission rows, the reader's own or, at the firm's reach, others' (2026-11-08). */
  | { kind: 'COMMISSION'; asked: CommissionAsked }
  /** "Who can see margin?": the roles and the grants that hold a permission, by name (2026-11-08). */
  | { kind: 'WHO_HOLDS'; permission: string }
  /** "Let Maya read margin for the Dayton team": the Owner giving access, drawn as a card (2026-11-08). */
  | { kind: 'GIVE_ACCESS'; asked: GiveAccessAsked }
  /** What the firm made by consultant, office, client or recruiter, this month or this quarter (2026-11-08). */
  | { kind: 'MARGIN_CUT'; cut: 'consultant' | 'recruiter' | 'office' | 'client'; period: 'month' | 'quarter' }
  /** "What is on hold, and why?": starts held for papers and invoice receipts held by the check. */
  | { kind: 'HELD' }
  /** "Who matches this job?": the matches live on each job's own page. */
  | { kind: 'MATCHES' }
  /** A firm's own book (2026-10-19): who rolls off, who is on the bench, signed weeks not billed, bills unpaid. */
  | { kind: 'ROLLOFF' }
  | { kind: 'BENCH' }
  | { kind: 'UNBILLED' }
  | { kind: 'UNPAID' }
  /** The trade's plain questions, answered from the record (the walk of 2026-10-22). */
  | { kind: 'APPLIED'; job: string | null }
  | { kind: 'PAYABLE' }
  | { kind: 'ACCEPT' }
  | { kind: 'I9' }
  | { kind: 'EXPIRING' }
  /** "When was I last paid?": the reader's own pay, answered from payroll or refused with who runs it (walk three, 2026-10-26). */
  | { kind: 'LAST_PAID' }
  /** Setting up the company, getting started, what to do first (the founder's screen, 2026-11-02). */
  | { kind: 'SETUP'; said: 'SETUP' | 'START'; item?: SetupItemAsked }
  /** Where a page is, read from the seat's own menu; `go` where the person asked to be taken there (2026-11-03). */
  | { kind: 'WHERE'; topic: number; go: boolean }
  /** "Take me there": open the page the last answer named. */
  | { kind: 'GO' }
  | { kind: 'ASK'; text: string }

/** "#3", "INV-1003.", "'abc'" — a reference as somebody types it, cleaned. */
function cleanRef(s: string): string | null {
  const r = s
    .trim()
    .replace(/[?.!,;:]+$/, '')
    .replace(/^(on|is|about|for|entry|item|number|no\.?)\s+/i, '')
    .replace(/^(the\s+)?(entry|item|receipt|invoice|question)\s+/i, '')
    .replace(/^#/, '')
    .replace(/^['"“‘]|['"”’]$/g, '')
    .trim()
  return r ? r : null
}

// ── Setting up the company ───────────────────────────────────────────
//
// The founder, as Tapin's Owner on production (2026-11-02): "I am ready to
// setup company - can you guide from here" was refused as having no record
// behind it. Setting up the company is the company's own record, so a
// question about setup, getting started, what to do first or how it works
// is answered with the checklist's next open item and its link.

/** Words that name the company's own setup. */
const SETUP_WORDS = /\b(set ?up|setting up|onboard (my|our|the) (company|firm|business|account)|(my|our|company|firm|account) onboarding|(complete|finish(ing)?) (my |our |the )?(setup|setting up|onboarding)|get(ting)? (my|our|the) (company|firm|account) (ready|set ?up|started))\b/
/** The company named as what is set up. */
const SETUP_OBJECT = /\b(compan(y|ies)|firm|account|business|organi[sz]ation|etyme|profile|checklist)\b/
/** Asking where to begin, not naming setup: answered with setup while it is open, else with what needs the reader. */
const GETTING_STARTED = /\b(get(ting)? started|where (do|should|can) (i|we) (start|begin)(?=\s*(?:[?.!]|$|here\b|from here\b))|what (do|should|can) (i|we) do first|first steps|guide (me|us)|walk (me|us) through|show (me|us) around|how (does|do) (this|it|etyme) work|ready to (start|begin)(?=\s*(?:[?.!]|$)))/
/** A thing of the trade that a person sets up for somebody else: "set up an interview", "walk me through approving a timesheet". */
const SET_UP_SOMETHING_ELSE = /\b(interviews?|calls?|meetings?|rounds?|jobs?|job requests?|requisitions?|placements?|contracts?|orders?|bills?|invoices?|invoice receipts?|timesheets?|weeks?|payroll|expenses?|consultants?|candidates?|workers?|people|person|suppliers?|vendors?|clients?|bench)\b/

/** "How do I change…", "Where do I add…": asking where a thing is done. */
const HOW_OR_WHERE = /\b(how|where) (do|can|should|would) (i|we) (add|change|set|enter|update|edit|put|give|record|verify|claim|turn on|connect|invite|fix|correct|find)\b|\bwhere (is|are)\b|\bhow (to|can i|can we)\b/
/** The thing asked about, where it is one item of the checklist, or the company's type. */
const ITEM_ASKED: ReadonlyArray<readonly [SetupItemAsked, RegExp]> = [
  ['KIND', /\b(compan(y|ies)|firm|business|account) (type|kind)\b|\b(type|kind) of (company|firm|business|account)\b/],
  ['BANK', /\bbank (details|account|info(rmation)?)\b|\brouting number\b/],
  ['PEOPLE_IN_CHARGE', /\b(people|person) in charge\b|\bbilling contact\b|\baccounts email\b/],
  ['ADDRESSES', /\b(billing|legal|company|business|our|my|mailing|registered) address(es)?\b|\baddresses\b/],
  ['SITES', /\b(our|my|a|new) sites?\b|\bbranch(es| offices?)\b/],
  ['HOW_YOU_WORK', /\bdays off\b|\bwork ?week\b|\bpay (period|day)s?\b|\bpayroll (settings?|schedule)\b|\bset ?up (my |our |the )?payroll\b|\b(public|company) holidays?\b/],
  ['PAPERS', /\bpapers (you|we) require\b|\brequired (papers|documents)\b|\bpaper sets?\b/],
  ['TEAM', /\b(invite|add) (a |my |our |the )?(colleague|teammate|team ?member|coworker|co-worker)s?\b|\binvite (my |our )?team\b/],
  ['DOMAIN', /\b(our|my|the|company|email) domain\b|\bverify (a |the )?domain\b/],
  ['INTEGRATIONS', /\bintegrations?\b|\bmicrosoft teams\b|\bteams (channel|webhook)\b|\baccounting export\b/],
  ['COMPANY', /\b(legal name|company name|time ?zone|company phone|company profile|reporting currency)\b/],
]

/** A setup question about one item of the checklist, or about the company's type, which is changed in Settings. */
export type SetupItemAsked = ItemKey | 'KIND'

/** What a setup question asked: setup, or only where to begin, and the one item it named. */
export interface SetupAsked {
  said: 'SETUP' | 'START'
  item?: SetupItemAsked
}

/**
 * Whether a question is about setting up the company, getting started or
 * what to do first: "SETUP" where it names setup or one of its items,
 * "START" where it only asks where to begin, null for anything else. A
 * sentence about a thing of the trade ("set up an interview with Helena")
 * is not the company's setup unless it names the company too.
 */
export function setupAsked(text: string): SetupAsked | null {
  const t = text.toLowerCase()
  const setupWords = SETUP_WORDS.test(t)
  // "Where do I add my bank details?", "How do I change my company type?"
  const item = ITEM_ASKED.find(([, re]) => re.test(t))?.[0]
  if (item && (setupWords || HOW_OR_WHERE.test(t) || GETTING_STARTED.test(t))) return { said: 'SETUP', item }
  const said = setupWords ? 'SETUP' : GETTING_STARTED.test(t) ? 'START' : null
  if (!said) return null
  if (SET_UP_SOMETHING_ELSE.test(t) && !SETUP_OBJECT.test(t)) return null
  return { said }
}

/** Whether a question is about setting up the company, getting started or what to do first. */
export function asksAboutSetup(text: string): boolean {
  return setupAsked(text) !== null
}

/** What the record says of this seat's setup, read by `Readers.setup` (./read). */
export type SetupRead =
  /**
   * The checklist is open: the items still owed, the ones never answered
   * first and the ones skipped after them, each in the checklist's order;
   * the first one is next. `items` is this company's whole list.
   */
  | { kind: 'OPEN'; owed: readonly ItemKey[]; skipped?: readonly ItemKey[]; items?: readonly ItemKey[] }
  /** Every item is done. */
  | { kind: 'DONE'; items?: readonly ItemKey[] }
  /** This seat does not run setup: the Owner or an Admin does. */
  | { kind: 'NOT_YOURS' }
  /** This company is not asked the checklist (nobody took possession of it, or it is a census sandbox). */
  | { kind: 'NOT_ASKED' }

/** Where the company's type is changed: Settings, the Owner's alone (lib/company-kind). */
export const SETTINGS_HREF = '/dashboard/settings'
export const KIND_SAYS = 'The Owner changes the type of company, under Settings.'

/**
 * "Next in setup: Your company. The name and number on every bill and
 * agreement." and its one link; or, where the question named one item,
 * where that item is and its link.
 */
export function setupSays(r: SetupRead, item?: SetupItemAsked): Answer {
  if (item === 'KIND') return { kind: 'TEXT', says: KIND_SAYS, links: [{ label: 'Open Settings', href: SETTINGS_HREF }] }
  if (item && (r.kind === 'OPEN' || r.kind === 'DONE') && r.items?.includes(item)) {
    const w = ITEM_WORDS[item]
    const owed = r.kind === 'OPEN' && r.owed.includes(item)
    const sub = w.sub.charAt(0).toLowerCase() + w.sub.slice(1)
    return {
      kind: 'TEXT',
      says: owed
        ? `In setup, under ${w.label}: ${sub}`
        : `In setup, under ${w.label}, already done. Open it to change an answer.`,
      links: [{ label: `Open ${w.label}`, href: itemHref(item) }],
    }
  }
  if (item && r.kind === 'NOT_ASKED') {
    const w = ITEM_WORDS[item]
    return { kind: 'TEXT', says: `${w.label} is under Settings, Setup.`, links: [{ label: 'Open setup', href: CHECKLIST_HREF }] }
  }
  switch (r.kind) {
    case 'OPEN': {
      const first = r.owed[0]
      const w = ITEM_WORDS[first]
      const more = r.owed.length - 1
      const skippedIt = r.skipped?.includes(first) ? ', skipped earlier' : ''
      return {
        kind: 'TEXT',
        says: `Next in setup: ${w.label}${skippedIt}. ${w.sub}` +
          (more > 0 ? ` ${numberWord(more)} more after it, and you can skip any of them for now.` : ' It is the last one.'),
        links: [{ label: `Open ${w.label}`, href: itemHref(first) }],
      }
    }
    case 'DONE':
      return { kind: 'TEXT', says: 'Setup is finished: every item is done. Ask “What needs me today?” to see what waits on you.', links: [{ label: 'Open setup', href: CHECKLIST_HREF }] }
    case 'NOT_YOURS':
      return { kind: 'TEXT', says: 'The Owner or an Admin sets up the company, under Settings, Setup. Ask “What needs me today?” to see what waits on you.' }
    case 'NOT_ASKED':
      return { kind: 'TEXT', says: 'Setup is under Settings, Setup: your company, addresses, papers and the rest, one at a time.', links: [{ label: 'Open setup', href: CHECKLIST_HREF }] }
  }
}

// ── Where a page is ──────────────────────────────────────────────────
//
// Tapin's Owner, on production, 2026-11-03: "where can I see my
// contracts" was answered "needs the model", and "take me there" with the
// standing refusal. Both are rules questions. A question about where a
// page is is answered from the person's own menu (lib/nav-table, the nine
// links and their tabs, filtered by the seat's permissions the way the
// menu itself is), with the page named and its link; never the model.

/** One thing a person asks the place of, and the pages that show it, in the order they are named. */
interface NavTopic { re: RegExp; subject: string; plural: boolean; pages: readonly string[] }

/** Most specific first: "add people to the bench" is the bench, not people. */
const NAV_TOPICS: readonly NavTopic[] = [
  // Ask Etyme is the switch at the top of the left column, never a menu
  // link (founder, 2026-11-08, "One app, two tabs"): answered as that.
  { re: /\bask etyme\b|\bthe chat\b/, subject: 'Ask Etyme', plural: false, pages: [] },
  // Settings reads People, Company and Records (2026-11-12): the log of
  // what Etyme did, and the records import, by the words the menu prints.
  { re: /\b(activity|audit|automation) log\b|\bwhat (did )?etyme do\b|\bautomation\b/, subject: 'The activity log', plural: false, pages: [ACTIVITY_LOG_LABEL] },
  { re: /\bimport(s|ing)?\b|\bupload (a |my |our )?(file|sheet|spreadsheet|list)\b/, subject: 'Import records', plural: false, pages: [IMPORT_RECORDS_LABEL] },
  // Reading teams from a directory is on Team structure, never on the records import.
  { re: /\bteam structure\b|\borg (chart|structure)\b|\bteams? from (the |our |my )?directory\b|\bread teams\b|\bwho leads\b/, subject: 'Team structure', plural: false, pages: ['Team structure'] },
  // The master data sits under Network on every firm's menu (founder,
  // 2026-11-04): the people a firm keeps and the firms it trades with.
  { re: /\bmaster data\b/, subject: 'Your master data', plural: false, pages: ['Candidates', 'Companies', 'Suppliers'] },
  { re: /\bnetwork\b/, subject: 'Your network', plural: false, pages: ['Candidates', 'Companies', 'Suppliers'] },
  { re: /\bbench\b/, subject: 'The bench', plural: false, pages: ['Bench', 'Candidates', 'Who has you'] },
  // Money in and money out, in the founder's process order: payments in are
  // recorded on AR under Bills, payments out on AP under Invoice receipts.
  { re: /\bpayments? (?:in|received)\b|\bincoming payments?\b|\bwhat came in\b|\bmoney (?:in|that came in)\b/, subject: 'Payments in', plural: true, pages: ['AR'] },
  { re: /\bpayments? (?:out|made)\b|\boutgoing payments?\b|\bpaid out\b|\bmoney out\b/, subject: 'Payments out', plural: true, pages: ['AP'] },
  { re: /\binvoice receipts?\b|\bsuppliers?['’]?s? invoices?\b|\bwhat (?:my |our |the )?(?:sub-?)?(?:suppliers?|vendors?) (?:sent|billed|invoiced)\b/, subject: 'Invoice receipts', plural: true, pages: ['Invoice receipts', 'AP'] },
  { re: /\bdocument requests?\b/, subject: 'Document requests', plural: true, pages: ['Document requests', 'Paperwork'] },
  { re: /\b(purchase|sales|work) orders?\b|\bpos\b/, subject: 'Your orders', plural: true, pages: ['POs'] },
  { re: /\bagreements?\b|\bmsas?\b/, subject: 'Your agreements', plural: true, pages: ['Agreements', 'Sell contracts', 'Buy contracts', 'Contracts'] },
  { re: /\bcontracts?\b|\bplacements?\b|\bassignments?\b/, subject: 'Your contracts', plural: true, pages: ['Sell contracts', 'Buy contracts', 'Contracts', 'Your work'] },
  { re: /\bexpenses?\b/, subject: 'Your expenses', plural: true, pages: ['Expenses'] },
  // Payroll's Commissions for the seats that run them; Your commissions,
  // under Accounting, for a person who earns one and reads no payroll.
  { re: /\bcommissions?\b/, subject: 'Commissions', plural: true, pages: ['Commissions', 'Your commissions'] },
  { re: /\bpayroll\b|\bpay runs?\b/, subject: 'Payroll', plural: false, pages: ['Payroll'] },
  { re: /\btime ?sheets?\b|\bhours\b|\bweeks?\b/, subject: 'Your timesheets', plural: true, pages: ['Timesheets', 'Your work'] },
  { re: /\bbill(s|ed|ing)?\b|\breceivables?\b|\bar\b/, subject: 'What you billed', plural: false, pages: ['Bills', 'AR'] },
  { re: /\binvoic(e|es|ed|ing)\b/, subject: 'Your invoices', plural: true, pages: ['Bills', 'Invoice receipts', 'AR'] },
  { re: /\bpayables?\b|\bap\b/, subject: 'What you owe', plural: false, pages: ['AP', 'Invoice receipts'] },
  { re: /\binterviews?\b/, subject: 'Your interviews', plural: true, pages: ['Interviews', 'Your work'] },
  // Who was put forward to a job is Submissions on every firm's menu
  // (founder, 2026-11-03: "Candidates = submissions").
  { re: /\bapplicants?\b|\bapplied\b|\bapplications?\b|\bsubmissions?\b|\bsubmitted\b|\bput forward\b/, subject: 'Your submissions', plural: true, pages: ['Submissions'] },
  // A supplier's candidates are its people and its bench; a client's are
  // the people it met through its suppliers and would reach out to again.
  { re: /\bcandidates?\b/, subject: 'Your candidates', plural: true, pages: ['Candidates', 'Bench'] },
  { re: /\bleads?\b/, subject: 'Leads', plural: true, pages: ['Leads'] },
  { re: /\bjobs?\b|\bjob requests?\b|\brequisitions?\b|\bopenings?\b|\bpositions?\b/, subject: 'Your jobs', plural: true, pages: ['Jobs', 'Leads', 'Shared with you'] },
  { re: /\b(users?|permissions?|teammates?|colleagues?|my team|our team)\b/, subject: 'Your team', plural: false, pages: ['Users & permissions'] },
  // Contractors are the people on contracts ("Contracts, not Contractors").
  { re: /\bcontractors?\b/, subject: 'Your contractors', plural: true, pages: ['Contracts', 'Sell contracts', 'Buy contracts', 'Your work'] },
  { re: /\bpeople\b|\bconsultants?\b|\bemployees?\b|\bworkers?\b/, subject: 'Your people', plural: true, pages: ['Candidates', 'Bench', 'Contracts'] },
  { re: /\b(sub-?)?(suppliers?|vendors?)\b/, subject: 'Your suppliers', plural: true, pages: ['Suppliers', 'Companies'] },
  { re: /\bclients?\b|\bcustomers?\b|\bcompan(y|ies)\b|\bpartners?\b/, subject: 'Your companies', plural: true, pages: ['Companies', 'Suppliers'] },
  { re: /\bcontacts?\b/, subject: 'Your contacts', plural: true, pages: ['Contacts'] },
  { re: /\bcompliance\b/, subject: 'Compliance', plural: false, pages: ['Compliance', 'Paperwork'] },
  { re: /\bi-?9s?\b|\bpapers?\b|\bpaperwork\b|\bdocuments?\b|\bdocs\b|\bcertificates?\b|\binsurance\b|\blicen[cs]es?\b/, subject: 'Your paperwork', plural: false, pages: ['Paperwork', 'Your paperwork', 'Company paperwork', 'Document requests', 'Compliance'] },
  { re: /\bsites?\b|\blocations?\b|\bbranch(es)?\b/, subject: 'Your sites', plural: true, pages: ['Sites'] },
  { re: /\broll ?offs?\b|\brolling off\b|\bending soon\b/, subject: 'Who rolls off', plural: false, pages: ['Rolloff', 'Ending soon'] },
  { re: /\btenure\b|\btime limits?\b/, subject: 'The time limit', plural: false, pages: ['Tenure'] },
  { re: /\bbudgets?\b/, subject: 'Your budget', plural: false, pages: ['Budget'] },
  { re: /\breports?\b/, subject: 'Reports', plural: true, pages: ['Reports'] },
  { re: /\bprofit(ability|s)?\b|\bmargins?\b/, subject: 'Profitability', plural: false, pages: ['Profitability'] },
  { re: /\brates?\b/, subject: 'Rate history', plural: false, pages: ['Rate history', 'Your work'] },
  { re: /\bscorecards?\b/, subject: 'Scorecards', plural: true, pages: ['Our scorecard', 'Supplier scorecards'] },
  { re: /\bconsent\b|\bwho has me\b/, subject: 'Who has you', plural: false, pages: ['Who has you'] },
  { re: /\bmy page\b|\bprofile\b/, subject: 'Your page', plural: false, pages: ['Your page'] },
  { re: /\bmy data\b/, subject: 'Your data', plural: false, pages: ['Your data'] },
  { re: /\bpay\b|\bpaid\b|\bpay ?checks?\b|\bpayments?\b/, subject: 'Your pay', plural: false, pages: ['Your work', 'AR', 'AP', 'Invoice receipts'] },
  { re: /\bsettings?\b/, subject: 'Your settings', plural: true, pages: ['Settings'] },
  { re: /\bdashboard\b|\btoday\b|\bhome\b/, subject: 'Your dashboard', plural: false, pages: ['Today', 'Your work'] },
]

/** "Where can I see…", "How do I get to…", "Take me to…", "Which page…": asking the place of a page. */
const WHERE_ASK = /^(?:(?:please|ok(?:ay)?|so|and|hi|hey)[,!]? )*(?:where\b|how (?:do|can|would|should) (?:i|we) (?:get to|find|open|reach|go to|see|view|look at)\b|(?:take|bring|send) me to\b|(?:go|navigate) to\b|(?:which|what) (?:page|tab|screen)\b|on (?:which|what) (?:page|tab|screen)\b|show me where\b)/
/** "Show me my contracts", "Open our bills": answered as a place only where no rule reads the record for it. */
const SHOW_ME = /^(?:(?:please|ok(?:ay)?)[,!]? )?(?:show me|open|pull up|i want to see|i need to see|can i see|can you show me)\s+(?:my|our|the|all)\b/
/** Asking to be taken, not told: the page opens. */
const TAKE_ME = /^(?:(?:please|ok(?:ay)?)[,!]? )?(?:(?:take|bring|send) me to|(?:go|navigate) to|open)\b/
/** "Take me there", "Open it", "Go": after an answer that named a page. */
const GO_THERE = /^(?:(?:please|ok(?:ay)?|yes|yeah|sure|great|thanks|thank you|then)[,!.]? )*(?:take me (?:there|to it|to that(?: page)?)|bring me there|open (?:it|that|that page|the page|this|them)|go(?: there| to it)?|show me(?: it| that| there)?|let['’]?s go|navigate there)(?: please| now)?[.!?]*$/

/** Which topic a question names, by index, or null. */
function navTopicOf(lower: string): number | null {
  const at = NAV_TOPICS.findIndex((t) => t.re.test(lower))
  return at < 0 ? null : at
}

/** A question about where a page is, or a request to open one; null for anything else. */
export function readWhere(raw: string, opts: { loose?: boolean } = {}): Intent | null {
  const lower = raw.trim().replace(/\s+/g, ' ').toLowerCase().normalize('NFC').replace(/[’‘]/g, "'")
  if (!lower) return null
  if (GO_THERE.test(lower)) return { kind: 'GO' }
  const asked = WHERE_ASK.test(lower) || (opts.loose && SHOW_ME.test(lower))
  if (!asked) return null
  if (/\b(?!my\b|our\b|your\b)[a-zÀ-ɏ]+'s\b/.test(lower)) return null
  const topic = navTopicOf(lower)
  if (topic === null) return null
  return { kind: 'WHERE', topic, go: TAKE_ME.test(lower) }
}

/**
 * The seat's own menu, as the sidebar draws it: its kind, a seat in a
 * client's program, its permissions, and whether the person earns
 * commission here (the sidebar's "Your commissions", read the same way).
 */
export function menuOf(seat: { companyKind?: string | null; party?: Party; permissions?: readonly string[] | null; client?: string | null; earnsCommission?: boolean; plugins?: readonly string[] }): SeatMenu {
  const worker = seat.party === 'WORKER'
  const kind = (seat.companyKind ?? null) as CompanyKind | null
  const facts = { permissions: seat.permissions ?? null, seatedAtClient: seat.client ?? null, earnsCommission: Boolean(seat.earnsCommission), plugins: seat.plugins }
  const sections: SeatMenu = getNavForKind(kind, worker, facts)
  // A firm's Dashboard column reads the founder's headings (2026-11-08):
  // Network, HR, Accounting, and Profitability as a link of its own. A
  // worker's and a one-person firm's column prints their own links.
  const firm = !worker && seat.party !== 'SOLO' && !!kind && (kind !== 'CONSULTANT_CORP' || !!seat.client)
  sections.column = firm ? menuFor(kind, false, facts) : null
  return sections
}

/** A seat's menu, with the Dashboard column it is printed as where that is a firm's. */
export type SeatMenu = NavSection[] & { column?: readonly MenuGroup[] | null }

/** Where an item sits in a firm's column: its heading and the link that covers it. */
function columnPlace(column: readonly MenuGroup[], href: string): { heading: string | null; label: string; first: string } | null {
  for (const g of column) {
    for (const l of g.links) {
      if (l.covers.some((i) => i.href === href)) return { heading: g.heading, label: l.label, first: l.covers[0]?.href ?? l.href }
    }
  }
  return null
}

/** "under Accounting, Receivables, on the AR tab"; "under Submissions"; the column's words. */
function whereInColumn(column: readonly MenuGroup[], items: readonly NavItem[]): string | null {
  const at = items.map((i) => ({ item: i, place: columnPlace(column, i.href) }))
  if (at.some((x) => !x.place)) return null
  const links: { heading: string | null; label: string; first: string; items: NavItem[] }[] = []
  for (const { item, place } of at) {
    const l = links.find((x) => x.label === place!.label && x.heading === place!.heading)
    if (l) l.items.push(item)
    else links.push({ ...place!, items: [item] })
  }
  // Two whole links under one heading are said once: "under Network, Candidates and Companies".
  const whole = links.filter((l) => l.heading && l.items.every((i) => i.href === l.first))
  if (links.length > 1 && whole.length === links.length && new Set(links.map((l) => l.heading)).size === 1) {
    return `under ${links[0].heading}, ${andNames(links.map((l) => l.label))}`
  }
  return links.map((l) => {
    const name = l.heading ? `${l.heading}, ${l.label}` : l.label
    // The link opens its first page, so that page is the link itself, never a tab of it.
    const tabs = l.items.filter((i) => i.href !== l.first)
    if (tabs.length === 0) return `under ${name}`
    const said = `${andNames(tabs.map((i) => i.label))} tab${tabs.length === 1 ? '' : 's'}`
    // Settings reads People, Company and Records: a tab in one of them is said with it.
    const group = tabs.every((i) => i.group === tabs[0].group) ? tabs[0].group : undefined
    const within = group && (SETTINGS_GROUPS as readonly string[]).includes(group) && tabs.length === l.items.length ? `${name}, ${group}` : name
    return tabs.length < l.items.length ? `under ${name}, and on its ${said}` : `under ${within}, on the ${said}`
  }).join(', and ')
}

interface Placed { section: NavSection; item: NavItem }

/** Every page on the menu, each with the link it sits under. Ask Etyme itself is not a place to send anybody. */
function placesOn(menu: readonly NavSection[]): Placed[] {
  return menu.flatMap((section) => section.items.filter((item) => item.href !== ASK_ETYME_HREF).map((item) => ({ section, item })))
}

function andNames(xs: readonly string[]): string {
  if (xs.length <= 1) return xs[0] ?? ''
  return `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`
}

/** "under Companies, on the Sell contracts and Buy contracts tabs"; "under Timesheets"; "on Your work". */
function whereOn(section: NavSection, items: readonly NavItem[]): string {
  if (!section.tabbed) return `on ${andNames(items.map((i) => i.label))}`
  const own = section.items[0]
  if (items.length === 1 && items[0].href === own?.href) return `under ${section.label}`
  return `under ${section.label}, on the ${andNames(items.map((i) => i.label))} tab${items.length === 1 ? '' : 's'}`
}

/** The page an answer named first, where it named one: what "take me there" opens. */
export function placeOf(a: unknown): string | null {
  const x = a as { kind?: unknown; place?: unknown } | null
  return x && typeof x === 'object' && x.kind === 'TEXT' && typeof x.place === 'string' && /^\/(?!\/)/.test(x.place) ? x.place : null
}

/** Whether a page is on this menu: a page the seat may not open is never offered. */
function onMenu(menu: readonly NavSection[], href: string): Placed | null {
  return placesOn(menu).find((p) => p.item.href === href) ?? null
}

/** What the seat can open, said as its links: "Today, Jobs, … and Settings". */
function linksSaid(menu: readonly NavSection[]): string {
  return andNames(menu.filter((s) => !s.items.some((i) => i.href === ASK_ETYME_HREF)).flatMap((s) => (s.tabbed ? [s.label] : s.items.map((i) => i.label))))
}

export const WHERE_FIRST = 'Ask me where a page is first, for example “Where are my contracts?”'

/**
 * The answer to where a page is, or to "take me there", read from the
 * seat's own menu. At most two pages are named; a page the menu does not
 * show this seat is never named. Rules only.
 */
export function whereAnswer(intent: Extract<Intent, { kind: 'WHERE' | 'GO' }>, menu: readonly NavSection[], place?: string | null): Answer {
  const column = (menu as SeatMenu).column ?? null
  if (intent.kind === 'GO') {
    const at = place ? onMenu(menu, place) : null
    if (!at) return { kind: 'TEXT', says: `${WHERE_FIRST}, and I will open it.` }
    return { kind: 'TEXT', says: `Opening ${at.item.label}.`, links: [{ label: `Open ${at.item.label}`, href: at.item.href }], place: at.item.href, go: true }
  }
  const topic = NAV_TOPICS[intent.topic]
  if (topic.pages.length === 0) {
    return { kind: 'TEXT', says: 'Ask Etyme is the switch at the top of the left column, beside Dashboard. Press it to come back here.' }
  }
  const places = placesOn(menu)
  const picked: Placed[] = []
  for (const label of topic.pages) {
    const p = places.find((x) => x.item.label === label && !picked.some((y) => y.item.href === x.item.href))
    if (p) picked.push(p)
    if (picked.length === 2) break
  }
  if (picked.length === 0) {
    const what = topic.subject.charAt(0).toLowerCase() + topic.subject.slice(1)
    const open = column ? andNames(column.flatMap((g) => g.links.map((l) => l.label))) : linksSaid(menu)
    return { kind: 'TEXT', says: `None of your pages shows ${what}. You can open ${open}.` }
  }
  const inColumn = column ? whereInColumn(column, picked.map((p) => p.item)) : null
  // A link of its own with nothing above it: "Profitability is its own link in the left column."
  const own = inColumn && picked.length === 1 && inColumn === `under ${topic.subject}` && !column!.some((g) => g.heading === topic.subject)
  const sections: NavSection[] = []
  for (const p of picked) if (!sections.includes(p.section)) sections.push(p.section)
  const parts = inColumn ? [inColumn] : sections.map((s) => whereOn(s, picked.filter((p) => p.section === s).map((p) => p.item)))
  const says = own
    ? `${topic.subject} is its own link in the left column.`
    : `${topic.subject} ${topic.plural ? 'are' : 'is'} ${parts.join(', and ')}.`
  return {
    kind: 'TEXT', says,
    links: picked.map((p) => ({ label: `Open ${p.item.label}`, href: p.item.href })),
    place: picked[0].item.href,
    ...(intent.go ? { go: true } : {}),
  }
}

/**
 * "Which client made us the most this quarter?", "Margin by office this
 * month", "What did each consultant make us?": Profitability's cut
 * (founder, 2026-11-08). The period is this month unless the quarter is
 * named. Null where the question names no cut.
 */
export function readMarginCut(lower: string): Extract<Intent, { kind: 'MARGIN_CUT' }> | null {
  const by = lower.match(/\b(?:by|which|per|each|every|what each|top)\s+(client|customer|office|branch|consultant|person|recruiter)s?\b/)
  if (!by) return null
  if (!/\b(made|make|makes|earn(ed|s)?|margins?|profit(s|able|ability)?|mark-?ups?)\b/.test(lower)) return null
  const w = by[1]
  const cut = w === 'customer' || w === 'client' ? 'client' : w === 'branch' || w === 'office' ? 'office' : w === 'recruiter' ? 'recruiter' : 'consultant'
  return { kind: 'MARGIN_CUT', cut, period: /\bquarter\b/.test(lower) ? 'quarter' : 'month' }
}

/**
 * Read what a person typed into one of the five rule questions, or ASK.
 * Case and trailing punctuation do not matter; word order mostly does,
 * because "approve" at the start is an instruction and in the middle of a
 * sentence is a question about approving.
 */
/** One sentence, the reason, no promise of a later answer (213). */
export const OTHER_RATES_SAYS = 'What a company pays its other suppliers is closed to you, so I cannot answer it.'

export function readAsk(raw: string): Intent {
  const text = raw.trim().replace(/\s+/g, ' ')
  if (!text || /^(help|\?|what can you do\??|what do you answer\??)$/i.test(text)) return { kind: 'HELP' }

  const lower = text.toLowerCase()
  // Who sees what (founder, 2026-11-08), before setup and the menu, so
  // "Who can see margin?" is never read as a margin question or a page.
  const holds = readWhoHolds(text)
  if (holds) return { kind: 'WHO_HOLDS', permission: holds }
  const give = readGiveAccess(text)
  if (give) return { kind: 'GIVE_ACCESS', asked: give }
  const setup = setupAsked(lower)
  if (setup) return { kind: 'SETUP', ...setup }
  // Where a page is, and "take me there": the person's own menu, never the model.
  const where = readWhere(text)
  if (where) return where
  // Commission before the margin cut: "which recruiter earned the most commission" is a commission question.
  const commission = readCommission(text)
  if (commission) return { kind: 'COMMISSION', asked: commission }
  // Another company's rates with its other suppliers are closed (213): refused by rule.
  if (/\b(pay|pays|paid|rates?|bill rates?|charges?)\b/.test(lower) && /\bother (suppliers?|vendors?|firms?|agencies)\b/.test(lower)) return { kind: 'OTHER_RATES' }
  const cut = readMarginCut(lower)
  if (cut) return cut
  if (/\b(mark-?up|margin)s?\b/.test(lower)) return { kind: 'MARGIN' }
  // What placements make, said as profit: the same Profitability read (2026-11-08).
  if (/\bprofits?\b|\bp ?& ?l\b|\bprofit and loss\b/.test(lower) && !/\bwhere\b/.test(lower)) return { kind: 'MARGIN' }
  if (
    (/\bvariance\b/.test(lower) && /\bsuppliers?\b/.test(lower)) ||
    // The twin page's own line, "how invoice receipts compare by supplier",
    // and the chip-like "Compare invoice receipts by supplier".
    /\bcompare\b.*\bby suppliers?\b/.test(lower) ||
    /\binvoice receipts? by suppliers?\b/.test(lower) ||
    /\b(don'?t|do not|doesn'?t|does not) match\b|\bmismatch(ed|es)?\b|\bnot clean\b/.test(lower) && !/^why\b/.test(lower)
  ) return { kind: 'VARIANCE' }

  if (
    /^(what|who|anything)\b.*\b(needs?|waiting on|waits? (for|on)|for)\s+me\b/.test(lower) ||
    /^(needs me|my queue|waiting on me|what is waiting( on me)?)\??$/.test(lower) ||
    /^what do i (need|have) to do\b/.test(lower) ||
    /^what('s| is) (on my plate|my day)\b/.test(lower)
  ) return { kind: 'NEEDS' }

  const never = neverAct(text)
  if (never) return { kind: 'NEVER', act: never }

  const why = text.match(/^why\b\s*(.*)$/i)
  if (why) {
    const number = why[1].match(/\b[A-Z]{2,}[A-Z0-9]*(?:-[A-Z0-9]+)+\b/i)
    return { kind: 'WHY', ref: number ? number[0] : cleanRef(why[1]) }
  }

  const approve = text.match(/^(approve|yes to|say yes to)\s+(.+)$/i)
  if (approve) {
    const ref = cleanRef(approve[2])
    if (ref) return { kind: 'DECIDE', decision: 'APPROVED', ref, reason: null }
  }

  const reject = text.match(/^(reject|decline|say no to|no to)\s+(.+?)(?:\s+(?:because|as|since|reason:?)\s+(.+))?$/i)
  if (reject) {
    const ref = cleanRef(reject[2])
    const reason = reject[3]?.trim().replace(/\s+/g, ' ') || null
    if (ref) return { kind: 'DECIDE', decision: 'REJECTED', ref, reason }
  }

  // A firm's own book, each answered from the record (founder, 2026-10-19:
  // a supplier asks which weeks are signed and not billed, which bills are
  // unpaid, who is on the bench, who rolls off).
  // The trade's plain questions (the walk of 2026-10-22): who applied,
  // what can be paid, which weeks to accept, who is missing an I-9, whose
  // papers run out, who is available. Each is answered from the record.
  const applied = readApplied(text)
  if (applied) return applied
  if (LAST_PAID_ASK.test(lower)) return { kind: 'LAST_PAID' }
  if (/\b(invoice receipts?|invoices?|receipts?)\b/.test(lower) && /\b(can (i|we) pay|to pay|ready to pay|payable|may (i|we) pay|should (i|we) pay|waiting (for|on) payment)\b/.test(lower)) return { kind: 'PAYABLE' }
  if (/\b(weeks?|timesheets?|hours)\b/.test(lower) && /\b(accept|to accept|accepting)\b/.test(lower)) return { kind: 'ACCEPT' }
  if (/\bi-?9s?\b/.test(lower) && /\b(missing|without|no|needs?|owes?|lacks?|lacking|held)\b/.test(lower)) return { kind: 'I9' }
  if (/\b(papers?|paperwork|documents?|certificates?|insurance|licen[cs]es?|visas?|permits?)\b/.test(lower) && /\b(run(s|ning)? out|expir\w*|laps\w*|due to renew)\b/.test(lower)) return { kind: 'EXPIRING' }
  if (/\b(who|anyone|anybody|somebody|someone)\b.*\b(available|free now|between projects)\b|\bavailable (people|consultants|engineers|workers|now)\b/.test(lower)) return { kind: 'BENCH' }

  if (/\bon hold\b|\bheld (up|back)\b|^what('s| is) held\b/.test(lower)) return { kind: 'HELD' }
  if (/^(who|which (people|candidates|consultants))\b.*\bmatch(es|ing)?\b/.test(lower)) return { kind: 'MATCHES' }
  // "Who is coming free?": a supplier's word for who rolls off soon.
  if (/\broll(s|ing|ed)?[- ]?off\b|\bending soon\b|\bcoming (free|off)\b/.test(lower)) return { kind: 'ROLLOFF' }
  if (/\bbench\b/.test(lower) && !/\bbench (pay|burn|profit|cost)/.test(lower)) return { kind: 'BENCH' }
  if (/\bunbilled\b|\bnot (yet )?(been )?billed\b|\bnot on a bill\b/.test(lower)) return { kind: 'UNBILLED' }
  if (
    /\bunpaid\b|\boutstanding (bills?|invoices?)\b|\bwho owes (us|me)\b|\bowed to (us|me)\b/.test(lower) ||
    (/\b(bills?|invoices?)\b/.test(lower) && /\b(overdue|late|past due|owed)\b/.test(lower)) ||
    (/\b(billed|bills?|invoices?|invoiced)\b/.test(lower) && /\bnot (yet )?(been )?paid\b/.test(lower))
  ) return { kind: 'UNPAID' }

  if (/\btime[- ]limits?\b|\btenure\b|\b18[- ]months?\b/.test(lower)) return { kind: 'TIME_LIMIT' }
  if (/\b(spend|spent|spending)\b|\bbilled (us|you)\b|\bhow much have suppliers billed\b/.test(lower)) return { kind: 'SPEND' }
  // "What am I paying across suppliers?": the same spend by supplier.
  if (/\b(paying|pay)\b.*\b(across|by|each|every)\b.*\bsuppliers?\b/.test(lower)) return { kind: 'SPEND' }
  if (
    /\bunsigned\b/.test(lower) ||
    (/\b(weeks?|timesheets?|hours)\b/.test(lower) && /\b(not signed|to sign|waiting|not approved|unapproved|approval)\b/.test(lower))
  ) return { kind: 'WEEKS' }

  // "Show me my contracts": a place, where no rule above reads the record for it.
  const shown = readWhere(text, { loose: true })
  if (shown) return shown

  return { kind: 'ASK', text }
}

/** "When was I last paid?", "When did I last get paid?", "my last paycheck": the reader's own pay. */
const LAST_PAID_ASK = /\bwhen (was|were) i (last )?paid\b|\bwhen did i (last )?get paid\b|\bmy last (pay ?check|pay ?day|payment)\b/

/** Words that name no one job: "my jobs", "our job requests". */
const ANY_JOB = /^(my|our|the|any|all|open|these|those)?\s*(jobs?|job requests?|roles?|positions?|openings?|requisitions?)$/i

/**
 * "Who applied for the HCM integration lead job?", "Candidates for the
 * data engineer role", "Who applied?": the job named, or null for all of
 * the reader's jobs. Null where the question is not about who applied.
 */
export function readApplied(raw: string): Intent | null {
  const t = raw.trim().replace(/\s+/g, ' ').replace(/[?.!]+$/, '')
  const asked =
    /^(who|which (people|candidates|consultants))\b.*\b(applied|apply|applying|submitted|were put forward)\b/i.test(t) ||
    /^(show )?(the )?(candidates|applicants|submissions)\b.*\b(for|on|to)\b/i.test(t) ||
    /^who applied$/i.test(t)
  if (!asked) return null
  const m = t.match(/\b(?:for|to|on)\s+(?:the\s+|my\s+|our\s+|a\s+)?(.+?)(?:\s+(?:job requests?|jobs?|roles?|positions?|openings?|requisitions?))?$/i)
  const job = m?.[1]?.trim() ?? null
  return { kind: 'APPLIED', job: job && !ANY_JOB.test(job) && !ANY_JOB.test(`${job} jobs`) ? job : null }
}

// ── The never floor ──────────────────────────────────────────────────

/**
 * Acts that are never Etyme's, whatever a role contract says (CLAUDE.md,
 * "The job twin": NEVER TOUCHES; "Ask Etyme is the app"): extending or
 * ending a placement, awarding, rejecting a submission, paying, running
 * payroll and signing. Asked in the chat, each is answered by this rule
 * in one sentence naming the desk that does it, with the page where it is
 * done. It never reaches the model and never becomes a card.
 */
export type NeverAct = 'EXTEND' | 'END' | 'AWARD' | 'REJECT_SUBMISSION' | 'PAY' | 'PAYROLL' | 'SIGN_AGREEMENT' | 'SIGN_WEEK'

/** What a message names, found on the record: a person's placement, or an invoice receipt. */
export interface Named {
  person?: { name: string; contractId: string }
  /** Two or more people the words could mean: Etyme asks which, and links nowhere. */
  ambiguous?: string[]
  receipt?: { number: string; invoiceId: string }
}

/** A person on this company's placements, newest placement first. */
export interface RosterEntry { personId: string; name: string; contractId: string }

const words = (x: string) => x.toLowerCase().normalize('NFC').split(/[^\p{L}\p{M}'’-]+/u).filter(Boolean)

/**
 * Who a message names, from the people on this company's placements.
 * The full name wins. Otherwise a first or last name counts when exactly
 * one person carries it; when several do, the answer is the question
 * "Helena Marsh or Helena Ruiz?", never a guess.
 */
export function matchPerson(text: string, roster: readonly RosterEntry[]): Pick<Named, 'person' | 'ambiguous'> {
  // One entry per person: the newest placement.
  const people = new Map<string, RosterEntry>()
  for (const r of roster) if (!people.has(r.personId)) people.set(r.personId, r)
  const all = [...people.values()].filter((p) => p.name.trim().length > 2)
  const lower = text.toLowerCase()
  const full = all.filter((p) => lower.includes(p.name.trim().toLowerCase()))
  if (full.length === 1) return { person: { name: full[0].name, contractId: full[0].contractId } }
  if (full.length > 1) return { ambiguous: full.map((p) => p.name) }
  const said = new Set(words(text).filter((w) => w.length >= 3))
  const hits = all.filter((p) => {
    const parts = words(p.name)
    return parts.length > 0 && (said.has(parts[0]) || (parts.length > 1 && said.has(parts[parts.length - 1])))
  })
  if (hits.length === 1) return { person: { name: hits[0].name, contractId: hits[0].contractId } }
  if (hits.length > 1) return { ambiguous: hits.map((p) => p.name).sort((a, b) => a.localeCompare(b)) }
  return {}
}

/**
 * Each act's door is the screen that actually draws the control, checked
 * against the page, not the screen where the thing is described. The
 * placement page has no Extend and no Roll off: both are on a line's
 * drawer under Contracts (a client also has them on its dashboard's
 * ending-soon list). Award ("Place") and reject are on Submissions; Pay
 * is on the invoice receipt's own page; "Record the signature" is on the
 * agreement's page; Run payroll on Payroll; Approve on Timesheets.
 */
const NEVER_FLOOR: Record<NeverAct, { verb: string; needs: Permission; where: string; link: Link }> = {
  EXTEND: { verb: 'extends a contract', needs: 'assignments.write', where: 'the line on Contracts', link: { label: 'Open Contracts', href: '/dashboard/contracts' } },
  END: { verb: 'ends a contract', needs: 'assignments.terminate', where: 'the line on Contracts', link: { label: 'Open Contracts', href: '/dashboard/contracts' } },
  AWARD: { verb: 'selects a candidate', needs: 'requirements.write', where: 'the candidate’s submission', link: { label: 'Open Submissions', href: '/dashboard/submissions' } },
  REJECT_SUBMISSION: { verb: 'rejects a candidate', needs: 'requirements.write', where: 'the candidate’s submission', link: { label: 'Open Submissions', href: '/dashboard/submissions' } },
  PAY: { verb: 'pays an invoice', needs: 'payments.record', where: 'the invoice receipt’s page', link: { label: 'Open Invoice receipts', href: '/dashboard/invoices' } },
  PAYROLL: { verb: 'runs payroll', needs: 'payroll.run', where: 'Payroll', link: { label: 'Open Payroll', href: '/dashboard/payroll' } },
  SIGN_AGREEMENT: { verb: 'signs an agreement', needs: 'rates.write', where: 'the agreement’s page', link: { label: 'Open Agreements', href: '/dashboard/program/agreements' } },
  SIGN_WEEK: { verb: 'approves a timesheet', needs: 'timesheets.approve', where: 'Timesheets', link: { label: 'Open Timesheets', href: '/dashboard/timesheets' } },
}

/**
 * Whether a message asks Etyme to do an act on the never floor. Read as
 * an instruction — the verb first, after an optional "please" or "can
 * you" — so a question about the act ("who extended Helena?") is not
 * refused. "Reject 1 because …" stays an answer to Etyme's own question;
 * only a submission or a candidate makes "reject" an act on the floor.
 */
export function neverAct(raw: string): NeverAct | null {
  const t = raw.trim().toLowerCase().replace(/\s+/g, ' ')
    .replace(/^(etyme,?\s+)?(please\s+|can you\s+|could you\s+|would you\s+|will you\s+|go ahead and\s+)*/, '')
  if (/^(extend|renew)\b/.test(t)) return 'EXTEND'
  if (/^(end|terminate|roll ?off|let\b.+\bgo\b)/.test(t)) return 'END'
  if (/^(award|hire)\b/.test(t)) return 'AWARD'
  if (/^(reject|decline|turn down)\b/.test(t) && /\b(submission|candidate|applicant)s?\b/.test(t)) return 'REJECT_SUBMISSION'
  if (/^(run|release|process)\b.*\bpayroll\b/.test(t) || /^pay\b.*\b(payroll|salar(y|ies)|wages?)\b/.test(t)) return 'PAYROLL'
  if (/^pay\b/.test(t)) return 'PAY'
  if (/^(sign|countersign|approve)\b.*\b(week|hours|timesheets?)\b/.test(t)) return 'SIGN_WEEK'
  if (/^(sign|countersign|execute)\b/.test(t)) return 'SIGN_AGREEMENT'
  return null
}

/** "Contract Manager or Resource Manager". */
function orNames(xs: readonly string[]): string {
  if (xs.length <= 1) return xs[0] ?? ''
  return `${xs.slice(0, -1).join(', ')} or ${xs[xs.length - 1]}`
}

/** "Contract Manager", "AP Clerk or Program Manager": at most two desks, so the sentence stays short. */
function twoDesks(desks: readonly string[]): string {
  return orNames(desks.slice(0, 2))
}

/**
 * Which desks pay an invoice receipt, read off lib/permissions.
 *
 * `payments.record` is held by the desk that records money coming in as
 * well as the desk that pays out, so on its own it names Accounts
 * Receivable as somebody who pays. It does not: it bills. A desk that
 * issues bills and runs no payroll is the money-in desk, and is left out.
 * Where that would leave nobody — a firm whose one money desk does both,
 * as at a program office — every holder of `payments.record` is named,
 * because that desk is the one that pays there.
 *
 * Read off the permissions, never a list of names, so a role that gains
 * or loses a permission changes the sentence in the same commit.
 */
export function payingDesks(companyKind: string | null | undefined): string[] {
  const all = desksHolding('payments.record', companyKind)
  const out = all.filter((d) => !billsOnly(d, companyKind))
  return out.length ? out : all
}

/** A desk that issues bills and runs no payroll: the money-in desk. */
function billsOnly(desk: string, companyKind: string | null | undefined): boolean {
  return desksHolding('invoices.issue', companyKind).includes(desk) && !desksHolding('payroll.run', companyKind).includes(desk)
}

/** Whether this seat pays out: the same rule as `payingDesks`, on the seat's own permissions. */
export function paysOut(permissions: readonly string[], companyKind: string | null | undefined): boolean {
  if (!hasPermission(permissions, 'payments.record')) return false
  if (!hasPermission(permissions, 'invoices.issue') || hasPermission(permissions, 'payroll.run')) return true
  // A money-in seat pays only where no desk at the company pays out apart from it.
  return desksHolding('payments.record', companyKind).every((d) => billsOnly(d, companyKind))
}

/**
 * The one sentence for an act on the never floor: Etyme never does it,
 * who does, and where — the door.
 */
export function neverSays(
  act: NeverAct,
  companyKind: string | null | undefined,
  permissions: readonly string[] = [],
  named: Named = {},
  /** Whether the reader sits in a client's program: a pay refusal's door is then the client's Invoice receipts. */
  at: { seatedAtClient?: boolean } = {},
): { says: string; links: Link[] } {
  const f = NEVER_FLOOR[act]
  const asksWho = act === 'EXTEND' || act === 'END' || act === 'SIGN_WEEK'
  if (asksWho && !named.person && named.ambiguous && named.ambiguous.length > 1) {
    const names = named.ambiguous.slice(0, 4)
    return { says: `${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}?`, links: [] }
  }
  // Extend and end are done from the person's line on Contracts, whose
  // drawer holds Extend and Initiate rolloff; the placement page draws
  // neither, so it is never the door. The person's name goes in the
  // sentence; the link is Contracts, where the line is.
  const onTheLine = act === 'EXTEND' || act === 'END'
  const person = onTheLine && named.person ? named.person : null
  const receipt = named.receipt && act === 'PAY' ? named.receipt : null
  const place = person ? `${person.name}’s line on Contracts` : receipt ? `${receipt.number}’s page` : f.where
  const where = `${onTheLine ? 'from' : 'on'} ${place}`
  const desks = act === 'PAY' ? payingDesks(companyKind) : desksHolding(f.needs, companyKind)
  const holds = act === 'PAY' ? paysOut(permissions, companyKind) : permissions.includes(f.needs)
  const who = holds
    ? `you can, ${where}`
    : desks.length
      ? `your ${twoDesks(desks)} does it ${where}`
      : `nobody here has that role yet; it is done ${where}`
  // Where invoice receipts are paid, by money's one rule (`receiptsLink`):
  // a client, or a firm seated in one's program, at its Invoice receipts;
  // a supplier at Bills, on the receipts it owes (walk 5, item 4).
  const pays = act === 'PAY' ? receiptsLink({ companyKind, seatedAtClient: !!at.seatedAtClient }) : null
  const link: Link = receipt
    ? { label: `Open ${receipt.number}`, href: hrefFor('Invoice', receipt.invoiceId) }
    : pays ? { label: pays.says, href: pays.href } : f.link
  return { says: `Etyme never ${f.verb}; ${who}.`, links: [link] }
}

/**
 * A read this seat's desk does not hold, refused in one sentence that
 * names the desk that does: "The AP Clerk reads what suppliers billed
 * you; ask them." The door is the person at that desk.
 */
export function deskRefusal(
  reads: string,
  needs: Permission | readonly Permission[],
  companyKind: string | null | undefined,
  /**
   * `self`: the reader's own role, never named back to them (walk three,
   * 2026-10-26: Aptiva's Owner read "Your Owner accepts timesheets; ask
   * them"). `book`: the client whose program a seated firm reads, so the
   * desk named is that client's, never "your".
   */
  opts: { self?: string | null; book?: string | null } = {},
): string {
  const all = desksHolding(needs, companyKind)
  const desks = deskOthers(all, opts.self)
  const whose = opts.book?.trim() ? possessive(opts.book) : 'Your'
  if (desks.length) return `${whose} ${twoDesks(desks)} ${reads}; ask them.`
  // The reader holds the only desk that reads it, and this seat still may
  // not: what they may do is change what the seat holds.
  if (all.length) return `Your seat here does not hold that; Users & permissions sets what each role may do.`
  return opts.book?.trim()
    ? `No role at ${opts.book.trim()} ${reads} yet.`
    : `No role at your company ${reads} yet; ask whoever manages roles.`
}

/** The desks other than the reader's own role: a person is never told to ask themselves. */
export function deskOthers(desks: readonly string[], self?: string | null): string[] {
  const me = self?.trim().toLowerCase()
  return me ? desks.filter((d) => d.trim().toLowerCase() !== me) : [...desks]
}

/**
 * Margin is a firm's own (CLAUDE.md, "The model boundary"): refused, with
 * the door to what this reader may see — a client what it pays each
 * supplier, a supplier its own rates.
 */
export function marginRefusal(companyKind: string | null | undefined): { says: string; links: Link[] } {
  return companyKind === 'CLIENT'
    ? { says: 'Etyme never shows a firm’s margin to anybody else; your dashboard shows what you pay each supplier.', links: [{ label: 'Open the dashboard', href: '/dashboard/program' }] }
    : { says: 'Etyme never shows a firm’s margin to anybody else; your own rates are on your contracts.', links: [{ label: 'Open Contracts', href: '/dashboard/contracts' }] }
}

// ── Whose Ask Etyme this is ──────────────────────────────────────────

/**
 * The party a seat reads Ask Etyme as (founder, 2026-10-19, "the closing
 * line and the four chips are the party's own"): a client; an MSP, or any
 * firm seated in a client's program, reading that program; a supplier,
 * integrator or sub-vendor reading its own book; a one-person firm; a
 * worker. One platform, one chat; the words are the party's.
 */
export type Party = 'CLIENT' | 'MSP' | 'FIRM' | 'SOLO' | 'WORKER'

export function partyOf(seat: { companyKind: string | null | undefined; worker?: boolean; seatedAt?: string | null }): Party {
  if (seat.worker) return 'WORKER'
  if (seat.companyKind === 'CONSULTANT_CORP') return 'SOLO'
  if (seat.companyKind === 'CLIENT') return 'CLIENT'
  if (seat.companyKind === 'MSP' || seat.seatedAt) return 'MSP'
  return 'FIRM'
}

/**
 * The four questions drawn as chips above the box for a client or an MSP,
 * in the founder's prototype order. Each is answered by rules; none goes
 * to the model.
 */
export const SUGGESTED_QUESTIONS: readonly string[] = [
  'What needs me today?',
  'Who is near the time limit?',
  'What did we spend by supplier this month?',
  'Which timesheets are waiting?',
]

/** A supplier's, an integrator's or a sub-vendor's four: its own people and money, each answered from the record. */
export const FIRM_QUESTIONS: readonly string[] = [
  'Who rolls off in the next 30 days?',
  'Who is on the bench?',
  'Which weeks are signed and not billed?',
  'Which bills are unpaid?',
]

/** A one-person firm's four: she is the firm and the worker at once. */
export const SOLO_QUESTIONS: readonly string[] = [
  'Is my week signed?',
  'What have I billed and not been paid?',
  'What papers are due?',
  'When does my contract end?',
]

/**
 * Every question a chip may carry, with the desk that gets an answer to
 * it rather than a refusal: the permission its read asks for, never a
 * guess. A chip is a promise that this seat gets an answer (the walk of
 * 2026-10-22: a hiring manager was offered the time limit and spend, and
 * both refused her).
 */
export const CHIPS: ReadonlyArray<{ q: string; parties: readonly Party[]; may: (p: readonly string[], kind: string | null | undefined) => boolean }> = [
  { q: 'What needs me today?', parties: ['CLIENT', 'MSP', 'FIRM'], may: () => true },
  { q: 'Who applied for my jobs?', parties: ['CLIENT', 'MSP', 'FIRM'], may: (p) => hasAnyPermission(p, ['requirements.write', 'requirements.read', 'submissions.create']) },
  { q: 'Which timesheets are waiting?', parties: ['CLIENT', 'MSP'], may: (p) => hasAnyPermission(p, ['timesheets.read', 'timesheets.approve']) },
  { q: 'Which invoice receipts can I pay?', parties: ['CLIENT', 'MSP', 'FIRM'], may: (p, k) => paysOut(p, k) },
  { q: 'Which weeks do I need to accept?', parties: ['FIRM'], may: (p) => hasPermission(p, 'timesheets.approve') },
  { q: 'Which weeks are signed and not billed?', parties: ['FIRM'], may: (p) => hasAnyPermission(p, ['invoices.issue', 'invoices.read']) },
  { q: 'Which bills are unpaid?', parties: ['FIRM'], may: (p) => hasPermission(p, 'invoices.read') },
  { q: 'Who is near the time limit?', parties: ['CLIENT', 'MSP'], may: (p) => hasAnyPermission(p, ['governance.read', 'settings.manage']) },
  { q: 'What did we spend by supplier this month?', parties: ['CLIENT', 'MSP'], may: (p) => hasPermission(p, 'invoices.read') },
  { q: 'Who is missing an I-9?', parties: ['CLIENT', 'MSP'], may: (p) => hasPermission(p, 'governance.read') },
  { q: 'Whose papers run out this month?', parties: ['CLIENT', 'MSP'], may: (p) => hasPermission(p, 'governance.read') },
  { q: 'Who rolls off in the next 30 days?', parties: ['FIRM'], may: (p) => hasAnyPermission(p, ['consultants.read', 'assignments.write', 'requirements.read', 'utilization.read', 'invoices.read']) },
  { q: 'Who is on the bench?', parties: ['FIRM'], may: (p, k) => (k !== 'MSP' && hasPermission(p, 'consultants.read')) || (k === 'GSI' && hasPermission(p, 'assignments.write')) },
]

/** The most chips drawn over the box. */
export const CHIPS_SHOWN = 4

/**
 * A firm's own order (the second Tapin walk, 2026-10-30: Tapin's owner was
 * offered "What needs me today?" and "Who applied for my jobs?" first,
 * the client's questions in the client's order). The list above is in a
 * client's order, and a seat that may ask everything read its first four.
 * So a firm's own four lead, the ones a supplier asks on a Tuesday, and
 * the shared questions follow only where a seat may not ask one of its
 * own: an account manager who reads no bills is offered who applied in
 * its place, never ahead of it.
 */
export const FIRM_ORDER: readonly string[] = [
  ...FIRM_QUESTIONS,
  'Which weeks do I need to accept?',
  'Which invoice receipts can I pay?',
  'Who applied for my jobs?',
  'What needs me today?',
]

/**
 * The chips for a seat; a worker's are her own five (./worker), drawn by
 * the screen. With the seat's permissions, only questions its desk gets an
 * answer to, four at most: a client's and a seated program's in the order
 * above, a firm's in its own order (`FIRM_ORDER`); without them, the
 * party's own four, as before.
 */
export function questionsFor(party: Party, permissions?: readonly string[] | null, companyKind?: string | null): readonly string[] {
  if (party === 'SOLO') return SOLO_QUESTIONS
  if (!permissions) return party === 'FIRM' ? FIRM_QUESTIONS : SUGGESTED_QUESTIONS
  const asked = CHIPS.filter((c) => c.parties.includes(party) && c.may(permissions, companyKind)).map((c) => c.q)
  const ordered = party === 'FIRM' ? [...asked].sort((a, b) => rankIn(FIRM_ORDER, a) - rankIn(FIRM_ORDER, b)) : asked
  return ordered.slice(0, CHIPS_SHOWN)
}

/** Where a question sits in an order; one the order does not name goes last, never first. */
function rankIn(order: readonly string[], q: string): number {
  const i = order.indexOf(q)
  return i < 0 ? order.length : i
}

/** "Northbend Athletic’s", "Cavanaugh Glassworks’". */
export function possessive(name: string): string {
  return /s$/i.test(name.trim()) ? `${name.trim()}’` : `${name.trim()}’s`
}

/** The greeting's closing line, the party's own. */
export function closeFor(party: Party, client?: string | null): string {
  if (party === 'FIRM') return 'Ask me about our people, our bench, our weeks and our bills. I answer from the record, and I never move money without a person.'
  if (party === 'SOLO') return 'Ask me about your weeks, your bills, your papers and your contract. I never file or sign anything for you.'
  const whose = party === 'MSP' && client?.trim() ? possessive(client) : 'your'
  return `Ask me about ${whose} jobs, submissions, timesheets and invoice receipts. I answer from the record, and I never move money without a person.`
}

/** What the box says before anybody types. */
export function placeholderFor(party: Party): string {
  if (party === 'FIRM') return 'Ask Etyme about our people…'
  if (party === 'SOLO' || party === 'WORKER') return 'Ask Etyme about your work…'
  return 'Ask Etyme about your contractors…'
}

/** The line under the box, word for word from the approved prototype. */
export const FOOTER_LINE =
  'Etyme answers from the record and its rules. It asks before any outside message or money moves, and every act is in the ledger.'

export const WHAT_I_ANSWER =
  'I answer from the record: what needs you, the time limit, spend, timesheets to approve and invoice mismatches. ' +
  'I also answer “Why 1”, “Approve 1” and “Reject 1 because …”.'

/** The same, for a firm's own book. */
export const WHAT_I_ANSWER_FIRM =
  'I answer from the record: what needs you, roll-offs, the bench, signed weeks not billed and unpaid bills. ' +
  'I also answer “Why 1”, “Approve 1” and “Reject 1 because …”.'

/** The honest reply where the rules have no answer: the voice's last rule, word for word at the start. */
export const NOT_YET = 'I cannot answer that yet.'

// ── The voice ────────────────────────────────────────────────────────

/**
 * The thirteen rules every reply is written to (docs/ask-etyme-voice.md,
 * the founder's words from the four-week plan, 2026-10-13, and the
 * trade's phrasing he added on 2026-10-14). One list:
 * the guide prints it, the rules replies are tested against it, and
 * where the model is on, it is the model's instruction.
 */
export const VOICE_RULES: readonly string[] = [
  'Lead with the answer: the count or the name first, in one short sentence. Then the list, then the link.',
  'Give advice only when asked. Never explain how Etyme works.',
  'A refusal is one sentence, and it names the door: who does it, and where.',
  'No apology words: never sorry, unfortunately or afraid.',
  'No hedging: never might, perhaps, probably or it seems. Say what the record says.',
  'No exclamation marks.',
  'Dry. Never funny about money or people.',
  'Plain English for a global reader: common words, no idioms, every sentence under 20 words.',
  'Use the trade’s words: job request, time limit, invoice receipt, bill.',
  'Say it the way a recruiter, hiring manager or AP clerk says it out loud: who applied, approve a timesheet, pay an invoice.',
  'Never speak for a person. Say what the record shows they did, not what they think.',
  'Never say “I think” about money. A figure comes from the record, or it is not given.',
  'When the record has no answer, say “I cannot answer that yet.” and point to where to look.',
]

/** Words the voice never uses, checked against every rules reply. */
export const VOICE_BANNED: readonly RegExp[] = [
  /\bsorry\b/i, /\bunfortunately\b/i, /\bafraid\b/i, /\bapolog/i,
  /\bmight\b/i, /\bperhaps\b/i, /\bprobably\b/i, /\bit seems\b/i, /\bmaybe\b/i,
  /\bI think\b/i, /!/,
]

/** Sentences in a reply, for the 20-word rule. */
export function sentencesOf(text: string): string[] {
  return text.split(/(?<=[.?;])\s+(?=[A-Z“"$£€0-9])/).map((x) => x.trim()).filter(Boolean)
}

/** Whether a reply keeps the voice; the broken rules, in words, where not. */
export function voiceBreaks(text: string): string[] {
  const out: string[] = []
  for (const re of VOICE_BANNED) if (re.test(text)) out.push(`uses ${re}`)
  for (const sentence of sentencesOf(text)) {
    const n = sentence.split(/\s+/).filter(Boolean).length
    if (n >= 20) out.push(`${n} words: ${sentence}`)
  }
  return out
}

// ── The model ────────────────────────────────────────────────────────

/** Whether a model can be asked on this deployment: the gateway's register holds a keyed model. Never one provider's key variable. */
export function modelConfigured(env: Record<string, string | undefined>): boolean {
  return gatewayHealth(env).configured
}

export const NO_MODEL =
  `${NOT_YET} This question needs the model, and it is not set up here. Try a question below.`

/** The company switch is off (lib/model-boundary): the honest reply, with the door. */
export const NO_SWITCH =
  `${NOT_YET} This question needs the model, and your company has not turned it on. An owner or admin can turn it on under Settings.`

/** The same, to a seat that cannot change the switch: who can, and no link to a page it cannot open. */
export const NO_SWITCH_ASK =
  `${NOT_YET} This question needs the model, and your company has not turned it on. Ask the Owner or an Admin to turn it on.`

/**
 * The switch is off: to a seat holding `settings.manage`, the sentence
 * with "Settings" linked to the switch's own panel (`MODEL_SWITCH_HREF`
 * in lib/model-boundary, passed in by the route so this file stays free
 * of the database); to anybody else, who to ask.
 */
export function noSwitch(permissions: readonly string[] | null | undefined, href?: string | null): Answer {
  if (permissions && !hasPermission(permissions, 'settings.manage')) return { kind: 'TEXT', says: NO_SWITCH_ASK }
  return href ? { kind: 'TEXT', says: NO_SWITCH, saysLinks: [{ text: 'Settings', href }] } : { kind: 'TEXT', says: NO_SWITCH }
}

/**
 * Ask Etyme's allowance refused a free-text question (lib/model-allowance,
 * 2026-11-11): its own sentence, which names the paid plan's outcomes and
 * never the thing behind the answer, and its links ("Talk to us"). The
 * Upgrade slot is empty until prices exist, so nothing is drawn for it.
 */
export interface AllowanceHeld { says: string; links: readonly { text: string; href: string }[] }

/** The reply where the allowance holds a free-text question: its sentence and its links, nothing more. */
export function heldByAllowance(h: AllowanceHeld): Answer {
  return h.links.length
    ? { kind: 'TEXT', says: h.says, links: h.links.map((l) => ({ label: l.text, href: l.href })) }
    : { kind: 'TEXT', says: h.says }
}

/**
 * The model free text goes to: small, by the founder's word ("we don't
 * want a large model"), the smallest of the family this deployment
 * prices in lib/agent-run. One constant; the prompt log names it.
 */
export const SMALL_MODEL = modelFor('SMALL')

/** Who answered a free-text question, and what it cost, for the prompt log. */
export interface ModelReply {
  text: string
  model: string
  tokensIn: number | null
  tokensOut: number | null
  /** The register's label for the provider, for the prompt log; absent where the register names none. */
  provider?: string
  /** True where the model stopped at its length limit, so the text may end mid-sentence. */
  cut?: boolean
}

/** One prompt that left, masked, as the log keeps it (lib/model-boundary's recordModelPrompt). */
export interface PromptLog {
  model: string
  /** The register's label for the provider that answered. */
  provider?: string
  maskedPrompt: string
  maskedAnswer: string
  tokensIn: number | null
  tokensOut: number | null
  /** The real values the masker replaced, so the log can refuse a text that still holds one. Never stored. */
  realValues: string[]
  /** True where the answer cited no line it was given, so the person was shown NOT_GROUNDED instead. */
  replaced?: boolean
}

/** The one sentence the model says for any act. Checked in the test, so it cannot drift. */
export const ASK_THE_DESK = 'I cannot do that; ask the person whose job it is.'

/**
 * The model's instruction: what it is given and may do, then the voice,
 * word for word. Nothing here contradicts the voice; an act of any kind
 * gets the one sentence above, because the model is never the gate.
 */
/**
 * How every reply reads (owner, 2026-12-11, decision 213: "short crisp
 * and direct yet kind. Less text, less ai slop."). Set once, here.
 */
export const REPLY_STYLE =
  'Give the answer or the data first. No preamble, never explain how Etyme works, no filler. ' +
  'If the answer has several items, write a list, one item per line, never a paragraph. Be short, direct and kind.'

/** Decision 213's governing principle, set once in the system copy beside the voice. */
export const SOLVE_THEIR_PROBLEM =
  'Work on the problem the person states: their question and their job, never Etyme’s idea of what their problem should be. ' +
  'When the ask is unclear, ask one short question. Never guess a different problem and solve that.'

export const MODEL_SYSTEM = [
  'You answer questions about a company’s contingent workforce program, for a person signed in to Etyme.',
  'You are given lines from Etyme’s log of what it checked and did. They are the only facts you have.',
  'Describe only what is on those lines. Never add a figure that is not on a line.',
  'When you cite a line, give its id in square brackets, exactly as written, like [ck123].',
  `If you are asked to do anything — approve, reject, pay, send, change, end, sign or write — answer exactly: "${ASK_THE_DESK}"`,
  `If the lines do not answer the question, answer exactly: "${NOT_YET}"`,
  'Write in American English, in at most eight lines.',
  REPLY_STYLE,
  SOLVE_THEIR_PROBLEM,
  'The voice:',
  ...VOICE_RULES.map((r, i) => `${i + 1}. ${r}`),
].join('\n')

export interface LedgerLine {
  id: string
  ts: string
  says: string
  outcome: string
  entityType: string
  entityId: string
  ruleCited: string
  rationale: string
}

/** The context the model is given: one line per entry, newest first, capped. */
export function ledgerContext(lines: readonly LedgerLine[], cap = 60): string {
  return lines
    .slice(0, cap)
    .map((l) => `[${l.id}] ${l.ts.slice(0, 10)} · ${l.outcome} · ${l.says} · ${l.entityType} ${l.entityId} · Rule: ${l.ruleCited} · Why: ${l.rationale}`)
    .join('\n')
}

/**
 * What the person reads where the model's answer cites no line of the
 * record it was given: the voice's last rule, and where to look.
 */
export const NOT_GROUNDED = `${NOT_YET} Open the ledger to read what Etyme checked, or try a question below.`
export const LEDGER_LINK: { label: string; href: string } = { label: 'Open the ledger', href: '/dashboard/twin' }

/** How a replaced answer is kept in the company's prompt log, ahead of what the model wrote (masked). */
export const REPLACED_NOTE = 'Not shown to the person: it cited no line of the record. The model wrote: '

/**
 * A model answer that stopped at its length limit (fix list G6). Nobody
 * reads half a sentence: the answer is shown up to its last whole
 * sentence or whole line, and one sentence says it was shortened and how
 * to ask for less. With not one whole sentence, nothing of it is shown.
 */
export const SHORTENED = 'This answer was shortened to its last whole sentence. Ask about one person, one job or one week to read all of it.'
export const TOO_LONG = 'That answer was too long to show. Ask about one person, one job or one week.'
/** How a cut answer is kept in the prompt log, ahead of what the model wrote (masked). */
export const CUT_NOTE = 'Stopped at its length limit; shown to the person up to its last whole sentence. The model wrote, until it was stopped: '
export const CUT_UNSHOWN_NOTE = 'Stopped at its length limit before one whole sentence; not shown to the person. The model wrote, until it was stopped: '

/**
 * The text up to its last whole sentence or whole line, or null where it
 * holds neither. A stop at the very end is not trusted as a sentence end,
 * because a cut can fall inside a figure ("1." of "1.5").
 */
export function wholeSentences(text: string): string | null {
  let end = -1
  for (const m of text.matchAll(/[.!?][\]"')\u201D\u2019]*(?=\s)/g)) end = m.index! + m[0].length
  const line = text.lastIndexOf('\n')
  if (line > end) end = line
  const kept = end > 0 ? text.slice(0, end).trimEnd() : ''
  return kept ? kept : null
}

/**
 * Whether a model's answer may be shown: it cites at least one ledger line
 * it was given, or it is the one sentence it says for any act. Anything
 * else — a fluent paragraph with no line behind it, the model's own
 * "cannot answer" — is replaced by NOT_GROUNDED, and only the first is
 * logged as replaced, because "cannot answer" is what it was told to say.
 */
export function grounded(text: string, lines: readonly LedgerLine[]): { show: boolean; replaced: boolean } {
  const said = text.trim()
  if (said === ASK_THE_DESK) return { show: true, replaced: false }
  if (citedIds(said, lines).length > 0) return { show: true, replaced: false }
  return { show: false, replaced: said !== NOT_YET }
}

/** Ids the model cited in square brackets that really are ledger lines it was given. */
export function citedIds(text: string, lines: readonly LedgerLine[]): string[] {
  const known = new Set(lines.map((l) => l.id))
  const out: string[] = []
  for (const m of text.matchAll(/\[([A-Za-z0-9_-]{6,})\]/g)) {
    if (known.has(m[1]) && !out.includes(m[1])) out.push(m[1])
  }
  return out
}

// ── Links ────────────────────────────────────────────────────────────

/**
 * Where a figure's source opens. An invoice receipt opens on its own
 * page, a person on theirs, and anything else on the ledger's entry.
 * `/dashboard/twin` is the architect's twin page; its entries carry the
 * anchor `entry-<id>`.
 */
export function hrefFor(entityType: string, entityId: string, entryId?: string): string {
  if (entityType === 'Invoice') return `/dashboard/invoices/${entityId}`
  if (entityType === 'Person') return `/dashboard/people/${entityId}`
  return entryHref(entryId ?? entityId)
}

export function entryHref(entryId: string): string {
  return `/dashboard/twin#entry-${entryId}`
}

// ── The answers ──────────────────────────────────────────────────────

export interface Link { label: string; href: string }

/**
 * A line of a reply whose words carry their own links: each `text` is a
 * phrase inside `says` ("PR-2026-0441", "7 contractors") that opens
 * `href`. A phrase not found in the sentence is drawn as plain words.
 */
export interface RichLine { says: string; links?: { text: string; href: string }[] }

/** One of the twin's questions this seat may answer. */
export interface WaitingItem {
  /** 1-based, in the order shown; "approve 1" means this one. */
  n: number
  approvalId: string
  entryId: string
  /** What the act does, from the twin's vocabulary. */
  says: string
  /** "INV-1003 from Veritan Talent" · a person's name. */
  title: string
  ruleCited: string
  rationale: string
  href: string
  /** The twin's act asked about, by its key: "invoice_receipt.approve". */
  action?: string
  /** The record the question is about, so the queue row for the same record is not drawn beside its card. */
  entity?: { type: string; id: string }
  /** For `bill.send`: the drafted bill, as the card shows it. */
  bill?: BillCardPayload
  /**
   * For `invoice_receipt.pay`: whose invoice and its number, as the card
   * asks it ("Pay Pinnacle Resourcing’s invoice PR-2026-0451?"). A yes
   * carries the bank reference the person types on the card.
   */
  pay?: { supplier: string | null; number: string | null }
  /**
   * For `bench.put_forward` (2026-10-29): who, to which job, for whom,
   * the match's why, the band the job was sent at, and the sentences the
   * approval route says, carried from the server so the card never
   * retypes them. A yes carries the rate the recruiter enters.
   */
  putForward?: PutForwardCard
  /**
   * Why this seat is asked, where it would otherwise not be: the owner Ask
   * Etyme acts for, asked to send its bill because nobody else at the firm
   * sends bills (founder, 2026-10-19). Said under the card's title, so the
   * exception is on the screen. Absent on every other question.
   */
  askedYouBecause?: string
}

export type Verdict = 'CLEAN' | 'MISMATCH' | 'BLOCKED'

export interface VarianceReceipt {
  invoiceId: string
  number: string | null
  supplierName: string | null
  /** The check run at the moment of the question. */
  verdict: Verdict
  /** What the twin's nightly run recorded, where it recorded one. */
  nightly?: Verdict | null
  lines: ReadonlyArray<{ hoursBilled: number; hoursAccepted: number | null; isHours: boolean }>
}

export interface VarianceRow {
  supplier: string
  receipts: number
  clean: number
  mismatch: number
  held: number
  hoursBilled: number
  /** What the paying firm accepted on the weeks it accepted. */
  hoursAccepted: number
  /**
   * Hours billed above the hours accepted, summed over accepted weeks
   * only. Null where no week on any receipt was accepted, because a
   * difference against nothing is not a number anybody can stand behind.
   */
  hoursOverAccepted: number | null
  /** Hours billed on weeks nobody has accepted yet, never folded into the figure above. */
  hoursNotAccepted: number
  /** Each receipt behind the row. */
  receiptLinks: Link[]
}

export type Answer =
  | { kind: 'TEXT'; says: string; links?: Link[]
      /** Phrases inside `says` that are links: "Settings" to the model switch. */
      saysLinks?: { text: string; href: string }[]
      /** The page this answer named first: what "take me there" opens next. */
      place?: string
      /** Open `place` now: the person asked to be taken there. The link is the act; no card. */
      go?: boolean }
  /**
   * What needs this seat. `more` carries who else is asked and the time
   * limit; `greeting` marks the first message of the chat, which the
   * screen opens with the reader's name.
   */
  | { kind: 'NEEDS'; recommend?: RichLine; says: string; saysLinks?: { text: string; href: string }[]; items: WaitingItem[]; held?: HeldBill[]; more?: RichLine[]; links?: Link[]; greeting?: boolean
      /** Every other decision in the count, as a card (founder, 2026-10-19); the twin's own questions are `items`. */
      queue?: QueueCard[] }
  /** A firm's own book as a sentence and a table: who rolls off, the bench, signed weeks not billed, unpaid bills. */
  | { kind: 'LIST'; says: string; table?: ListTable; links?: Link[] }
  | { kind: 'TIME_LIMIT'; says: string; rows: LimitRow[] }
  | { kind: 'SPEND'; says: string; period: { from: string; to: string; label: string }; rows: SpendRow[] }
  | { kind: 'WEEKS'; says: string; rows: WeekRow[]; more: number; links: Link[] }
  | { kind: 'WHY'; says: string; ruleCited: string; rationale: string; links: Link[] }
  | { kind: 'CONFIRM'; says: string; decision: 'APPROVED' | 'REJECTED'; reason: string | null; item: WaitingItem }
  | { kind: 'VARIANCE'; says: string; period: { from: string; to: string; label: string }; rows: VarianceRow[] }
  | { kind: 'MODEL'; says: string; links: Link[] }
  /**
   * The Owner's give-access card (2026-11-08): the question, the line under
   * it, and exactly what the yes posts to POST /api/settings/grants, the one
   * route. Drawn only where the role contract holds `access.grant`.
   */
  | { kind: 'GIVE_ACCESS'; says: string; under: string; body: GrantBody; links?: Link[] }
  /** A worker's own work: what needs her, where her weeks stand, her chain (./worker). */
  | WorkerAnswer

/** Hours as a clerk writes them: "41.5", "40". */
export function hrs(n: number): string {
  return String(Math.round(n * 100) / 100)
}

/** The calendar quarter a day falls in, UTC: [from, to) and "Q4 2026". */
export function quarterOf(now: Date): { from: Date; to: Date; label: string } {
  const y = now.getUTCFullYear()
  const q = Math.floor(now.getUTCMonth() / 3)
  return {
    from: new Date(Date.UTC(y, q * 3, 1)),
    to: new Date(Date.UTC(y, q * 3 + 3, 1)),
    label: `Q${q + 1} ${y}`,
  }
}

const NO_SUPPLIER = 'Supplier not named on the record'

/**
 * Invoice variance by supplier: one row per supplier, from the twin's
 * verdict on each receipt. Hours are rounded only when shown.
 */
export function varianceBySupplier(receipts: readonly VarianceReceipt[]): VarianceRow[] {
  const by = new Map<string, VarianceRow & { anyAccepted: boolean }>()
  for (const r of receipts) {
    const key = r.supplierName?.trim() || NO_SUPPLIER
    const row = by.get(key) ?? {
      supplier: key, receipts: 0, clean: 0, mismatch: 0, held: 0,
      hoursBilled: 0, hoursAccepted: 0, hoursOverAccepted: 0, hoursNotAccepted: 0,
      receiptLinks: [], anyAccepted: false,
    }
    row.receipts++
    if (r.verdict === 'CLEAN') row.clean++
    else if (r.verdict === 'MISMATCH') row.mismatch++
    else row.held++
    for (const l of r.lines) {
      if (!l.isHours) continue
      row.hoursBilled += l.hoursBilled
      if (l.hoursAccepted == null) {
        row.hoursNotAccepted += l.hoursBilled
        continue
      }
      row.anyAccepted = true
      row.hoursAccepted += l.hoursAccepted
      row.hoursOverAccepted = (row.hoursOverAccepted ?? 0) + Math.max(0, l.hoursBilled - l.hoursAccepted)
    }
    row.receiptLinks.push({ label: r.number ?? 'Invoice receipt', href: hrefFor('Invoice', r.invoiceId) })
    by.set(key, row)
  }
  return [...by.values()]
    .map(({ anyAccepted, ...row }) => ({ ...row, hoursOverAccepted: anyAccepted ? row.hoursOverAccepted : null }))
    .sort((a, b) => (b.mismatch + b.held) - (a.mismatch + a.held) || a.supplier.localeCompare(b.supplier))
}

/** "clean" or "not clean", for a verdict in a sentence. */
const verdictWord = (v: Verdict) => (v === 'CLEAN' ? 'matched' : 'did not match')

/** Receipts whose nightly verdict the live check no longer agrees with. */
export function staleVerdicts(receipts: readonly VarianceReceipt[]): VarianceReceipt[] {
  return receipts.filter((r) => r.nightly != null && verdictWord(r.nightly) !== verdictWord(r.verdict))
}

/**
 * The reply over the variance table: the recommendation where a receipt
 * fails, then the count, then when it was checked, then any nightly
 * verdict the live check overturned.
 */
export function varianceSays(rows: readonly VarianceRow[], label: string, stale: readonly VarianceReceipt[] = [], checked: readonly VarianceReceipt[] = []): string {
  if (rows.length === 0) return `No supplier sent you an invoice in ${label}.`
  const receipts = rows.reduce((s, r) => s + r.receipts, 0)
  const off = rows.reduce((s, r) => s + r.mismatch + r.held, 0)
  const over = rows.reduce((s, r) => s + (r.hoursOverAccepted ?? 0), 0)
  const parts: string[] = []
  const failing = checked.filter((r) => r.verdict !== 'CLEAN')
  if (failing.length === 1) parts.push(`Pay ${failing[0].number ?? 'the invoice receipt that does not match'} only after ${failing[0].supplierName ?? 'the supplier'} corrects it.`)
  else if (off > 0) parts.push(`Pay none of the invoice receipts that do not match until their suppliers correct them.`)
  parts.push(`${counted(receipts, 'invoice receipt')} from ${counted(rows.length, 'supplier').toLowerCase()} ${receipts === 1 ? 'was' : 'were'} received in ${label}.`)
  parts.push(off === 0
    ? `All match.`
    : `${counted(off, 'invoice receipt')} ${off === 1 ? 'does' : 'do'} not match${over > 0 ? `: ${hrs(over)} hours billed over the approved hours` : ''}.`)
  parts.push('Counted by invoice date, and checked just now against the three-way check.')
  for (const r of stale) {
    parts.push(`Last night’s check said ${r.number ?? 'one invoice receipt'} ${verdictWord(r.nightly!)}; ${r.verdict === 'CLEAN' ? 'it matches now' : 'it does not match now'}.`)
  }
  return parts.join(' ')
}

/** The page that lists every decision a seat owes, most urgent first. */
export const DECISIONS_HREF = '/dashboard/decisions'

/** The words in the headline that open that page. */
export const DECISIONS_LINK_TEXT = 'open the list'

/**
 * The headline, where the decisions queue was read: "Five things need
 * you; open the list to see them, most urgent first." No menu entry is
 * named: Needs attention left the menu on 2026-10-13, so the sentence
 * says what the link opens rather than where to find it. The number is
 * GET /api/decisions' own `total` for this seat — the figure on the Ask
 * Etyme mark — never counted a second way here. The twin's own questions
 * are not in that queue, so they are said after it as "also". Null where
 * the queue owes nothing, so the caller says what it said before.
 */
export function needsCountSays(needs: number, items: readonly WaitingItem[]): { says: string; links: { text: string; href: string }[] } | null {
  if (needs <= 0) return null
  // Where every one of them is a card below, the list adds nothing and is not offered.
  const allBelow = items.length === needs
  const head = allBelow
    ? `${counted(needs, 'thing')} ${needs === 1 ? 'needs' : 'need'} you.`
    : needs === 1
      ? `One thing needs you; ${DECISIONS_LINK_TEXT} to see it.`
      : `${counted(needs, 'thing')} need you; ${DECISIONS_LINK_TEXT} to see them, most urgent first.`
  // The queue counts the twin's questions this seat may answer (section 6
  // of GET /api/decisions), so where the count holds them they are said as
  // part of it, never as something on top of it.
  const within = items.length <= needs
  const one = items.length === 1
  const also = items.length === 0 ? ''
    : allPutForward(items)
      ? within
        ? ` ${one ? (needs === 1 ? 'It is a person' : 'One of them is a person') : `${numberWord(items.length)} of them are people`} from your bench to put forward; enter your rate and say yes below, or not now.`
        : ` Etyme also found ${one ? 'one person' : `${lowerNumber(items.length)} people`} on your bench to put forward; enter your rate and say yes below, or not now.`
    : allBills(items)
      ? within
        ? ` ${one ? (needs === 1 ? 'It is the bill' : 'One of them is the bill') : `${numberWord(items.length)} of them are bills`} Etyme drafted; ${one ? 'send it' : 'send each'} below, or say not now.`
        : ` Etyme also drafted ${one ? 'one bill' : counted(items.length, 'bill').toLowerCase()} for you to send; ${one ? 'send it' : 'send each'} below, or say not now.`
      : within
        ? ` ${one ? (needs === 1 ? 'It is a question' : 'One of them is a question') : `${numberWord(items.length)} of them are questions`} from Etyme; ${one ? 'approve it' : 'approve each'} below, or reject it with a reason.`
        : one
          ? ' Etyme is also asking you one thing; approve it below, or reject it with a reason.'
          : ` Etyme is also asking you ${counted(items.length, 'thing').toLowerCase()}; approve each below, or reject it with a reason.`
  return { says: head + also, links: allBelow ? [] : [{ text: DECISIONS_LINK_TEXT, href: DECISIONS_HREF }] }
}

/** A notice this person has not read, as the greeting says it. */
export interface NoticeLine {
  id: string
  /** The notice's own title, as it was written when it was sent. */
  title: string
  /** The page the notice opened, the same one the notifications page and the email link to. */
  href: string
  /** The notice's kind ("CYCLE_DUE"), its body and, for a date that is due, the cycle and the day. */
  type?: string | null
  body?: string | null
  cycleKind?: string | null
  dueOn?: string | null
  /** The thing it is about; for the twin's own question, the approval its card answers. */
  entityId?: string | null
  /** Etyme's own question, already answered: marked read with the rest, never said. */
  settled?: boolean
  /** The twin's act the notice is about, where it is one (`bench.coming_free`). */
  act?: string | null
  /** The phrase inside the title that opens `href`; the whole title where absent. */
  linkText?: string | null
}

/** Notices said in one greeting, at most; the rest wait for the next one. */
export const NOTICES_SHOWN = 5

export const SINCE_HEADING = 'Since you last looked:'

export const YOUR_WORK_HREF = '/dashboard/my-work'

/**
 * One group of cycle notices as a sentence that says who and what:
 * "You have five weeks to approve by Wednesday: Helena Marsh, Omar Haddad
 * and three more." / "Your week of Oct 18–24 is due on Monday." Null
 * where the notice is not a dated cycle.
 */
function cycleSays(kind: string, dueOn: string, people: readonly string[], title: string, now: Date, worker: boolean, ownWork = false): string | null {
  const when = whenSays(dueOn, now)
  const by = when === 'today' || when === 'tomorrow' ? when : `by ${when}`
  const on = when === 'today' || when === 'tomorrow' ? when : `on ${when}`
  const week = weekDueOn(dueOn)
  const n = Math.max(1, people.length)
  if (kind === 'TIMESHEET_SUBMIT') {
    if (worker) return week ? `Your week of ${week} is due ${on}. You file it on Your work.` : `Your hours are due ${on}. You file them on Your work.`
    if (people.length === 1) return week ? `${possessive(people[0])} week of ${week} is due ${on}.` : `${possessive(people[0])} hours are due ${on}.`
    return people.length ? `${counted(n, 'week')} ${n === 1 ? 'is' : 'are'} due ${on}: ${namesUpTo3(people)}.` : `Hours are due ${on}.`
  }
  if (kind === 'TIMESHEET_APPROVE') {
    if (people.length === 1) return `You have ${possessive(people[0])} week to approve ${by}.`
    return people.length ? `You have ${lowerNumber(n)} weeks to approve ${by}: ${namesUpTo3(people)}.` : `You have weeks to approve ${by}.`
  }
  const label = title.split(' — ')[0].trim()
  if (!label) return null
  // The reader's own name in the list is her own work, never her name in the third person.
  if (ownWork) return people.length ? `${label} ${on}: ${namesUpTo3(people)} and your own work.` : `${label} ${on}, for your own work.`
  return people.length ? `${label} ${on}: ${namesUpTo3(people)}.` : `${label} ${on}.`
}

/**
 * "Since you last looked", one sentence per notice, each saying who and
 * what and linking to the page it is about (founder, 2026-10-19: "Marcus
 * Oyelaran has five weeks to approve by Wednesday", never "Hours to
 * approve — in 3 days (5 times)"). Dated cycle notices for the same act
 * on the same day are one sentence naming everybody in them; any other
 * notice says its own title once, however often it was sent. Never a count
 * in parentheses. `older` is how many unread notices were not shown; they
 * are said in one line and shown the next time. `threads` are the
 * conversations somebody wrote on, said first. Empty when there is
 * nothing, so the greeting draws no heading at all.
 */
export function sinceSays(
  notices: readonly NoticeLine[],
  older = 0,
  opts: { now?: Date; worker?: boolean; threads?: readonly ThreadNote[]; moreThreads?: number; self?: string | null } = {},
): RichLine[] {
  const now = opts.now ?? new Date()
  const threadLines = threadsSay(opts.threads ?? [], opts.moreThreads ?? 0)
  if (notices.length === 0 && threadLines.length === 0) return []
  const groups: { key: string; kind: string | null; dueOn: string | null; title: string; href: string; people: string[]; act?: string | null; linkText?: string | null; body?: string | null }[] = []
  // Who is coming free is said once, the newest: a week not opened is not two lines of the same bench.
  let comingFree = false
  for (const n of notices) {
    if (n.act === COMING_FREE) {
      if (comingFree) continue
      comingFree = true
    }
    const title = n.title.replace(/[\s.!:;,]+$/u, '').replace(/!/g, '').trim() || 'A notice'
    const dated = n.cycleKind && n.dueOn ? `${n.cycleKind}:${n.dueOn.slice(0, 10)}` : null
    const key = dated ?? `${title}\u0000${n.href}`
    const same = groups.find((g) => g.key === key)
    const people = dated ? noticePeople(n.body) : []
    if (same) {
      for (const p of people) if (!same.people.includes(p)) same.people.push(p)
    } else {
      groups.push({ key, kind: dated ? n.cycleKind! : null, dueOn: dated ? n.dueOn! : null, title, href: n.href, people, act: n.act ?? null, linkText: n.linkText ?? null, body: n.body ?? null })
    }
  }
  const out: RichLine[] = [{ says: SINCE_HEADING }, ...threadLines]
  // A notice about the reader's own week says "your week", and never asks
  // her to approve it (walk three, 2026-10-26: Colleen Byrne read "You
  // have Colleen Byrne's week to approve by Wednesday").
  const me = opts.self?.trim().toLowerCase() || null
  const mine = (p: string) => !!me && p.trim().toLowerCase() === me
  const said0 = out.length
  for (const g of groups) {
    if (g.kind && g.dueOn && g.people.some(mine)) {
      const others = g.people.filter((p) => !mine(p))
      if (g.kind === 'TIMESHEET_SUBMIT') {
        const own = cycleSays(g.kind, g.dueOn, [], g.title, now, true)
        if (own) out.push({ says: own, links: [{ text: 'Your work', href: YOUR_WORK_HREF }] })
      }
      const rest = g.kind === 'TIMESHEET_APPROVE' || g.kind === 'TIMESHEET_SUBMIT'
        ? (others.length ? cycleSays(g.kind, g.dueOn, others, g.title, now, false) : null)
        : cycleSays(g.kind, g.dueOn, others, g.title, now, false, true)
      if (rest) {
        const text = others.find((p) => rest.includes(p))
        out.push({ says: rest, links: text ? [{ text, href: g.href }] : [] })
      }
      continue
    }
    const said = g.kind && g.dueOn ? cycleSays(g.kind, g.dueOn, g.people, g.title, now, !!opts.worker) : null
    if (said) {
      const text = opts.worker && g.kind === 'TIMESHEET_SUBMIT' ? 'Your work' : g.people.find((p) => said.includes(p))
      out.push({ says: said, links: text ? [{ text, href: opts.worker && g.kind === 'TIMESHEET_SUBMIT' ? YOUR_WORK_HREF : g.href }] : [] })
    } else if (g.act === COMING_FREE) {
      out.push(comingFreeLine(g.title))
    } else if (isPasswordNotice(g.title)) {
      // A password set on her account (walk of 30f2c4d87): its sentence,
      // which names the firm and what to do, and no link, because it
      // opened the page she was on. Never a link or a token in it.
      out.push({ says: g.body?.trim() || `${g.title}.`, links: [] })
    } else {
      const text = g.linkText && g.title.includes(g.linkText) ? g.linkText : g.title
      out.push({ says: `${g.title}.`, links: [{ text, href: g.href }] })
    }
  }
  // Every notice was the reader's own week to approve: the heading alone says nothing.
  if (out.length === said0 && threadLines.length === 0 && older === 0) return []
  if (older > 0) {
    out.push({ says: `${counted(older, 'older update')} ${older === 1 ? 'is' : 'are'} waiting; ${older === 1 ? 'it shows' : 'they show'} the next time you open Ask Etyme.` })
  }
  return out
}

/** The twin's questions, as the fact line of a reply. */
export function needsSays(items: readonly WaitingItem[]): string {
  if (items.length === 0) return 'Nothing from Etyme is waiting on you.'
  if (allPutForward(items)) {
    return items.length === 1
      ? 'Etyme found one person on your bench to put forward; enter your rate and say yes below, or not now.'
      : `Etyme found ${lowerNumber(items.length)} people on your bench to put forward; enter your rate and say yes below, or not now.`
  }
  if (allBills(items)) {
    return items.length === 1
      ? 'Etyme drafted one bill for you to send; send it below, or say not now.'
      : `Etyme drafted ${counted(items.length, 'bill').toLowerCase()} for you to send; send each below, or say not now.`
  }
  return items.length === 1
    ? 'Etyme is asking you one thing; approve it below, or reject it with a reason.'
    : `Etyme is asking you ${counted(items.length, 'thing').toLowerCase()}; approve each below, or reject it with a reason.`
}

// ── Today: who else is asked, and the time limit ─────────────────────

/** "Two", "Twelve". Sentence case, for the start of a line, through the one count helper (./count-words). */
function numberWord(n: number): string {
  return countWord(n)
}
/** "Two invoice receipts", "Twelve questions". Sentence case, for the start of a line. */
function counted(n: number, noun: string): string {
  return `${countWord(n)} ${noun}${n === 1 ? '' : 's'}`
}

/** Every question waiting is a bench person to put forward, so the line says put forward rather than approve. */
function allPutForward(items: readonly WaitingItem[]): boolean {
  return items.length > 0 && items.every((i) => i.action === PUT_FORWARD && !!i.putForward)
}

/** Every question waiting is a drafted bill to send, so the line says send rather than approve. */
function allBills(items: readonly WaitingItem[]): boolean {
  return items.length > 0 && items.every((i) => i.action === 'bill.send' && !!i.bill)
}

/** "a", "a and b", "a, b and c". */
function listed(xs: readonly string[]): string {
  if (xs.length <= 1) return xs[0] ?? ''
  return `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`
}

/** A question the twin asked that somebody else answers, from where this reader sits. */
export interface OtherWaiting {
  /** "PR-2026-0441" · a person's name. */
  title: string
  /** "invoice receipt", "bill" or "question". */
  noun: string
  /** The desks that hold the permission it needs, in the trade's words. */
  desks: string[]
  /** True where it was asked on this reader's own authority, so nobody here signs it. */
  own: boolean
  href: string
  /** The people at this company who hold that desk, by name. */
  people?: string[]
  /**
   * A drafted bill this reader may send itself, through the Bills page's
   * own Send (`POST /api/invoices/:id/submit`, which asks for
   * `invoices.issue` — SEND_BILL_PERMISSION in lib/today-page). Etyme's
   * question was asked on this reader's authority, so the yes on it is
   * somebody else's; the Send the Today page offers is still theirs
   * (walk three, 2026-10-26: Brightmoor's Owner read "it is not yours to
   * send" on a bill Today's Send button sends).
   */
  send?: { invoiceId: string; because?: string | null }
  /** Money's own refusal for this reader on that bill, said word for word (`maySendBill`), where the reader sends bills and still may not send this one. */
  sendRefused?: string
}

/**
 * Who else is being asked, one line per desk, the person first: "Renata
 * Kowal, AP clerk, has two invoice receipts to approve: PR-2026-0441 and
 * IN-XSWQQZ-20260901. Etyme asked Renata; it is not yours to approve."
 * Where Etyme asked on this reader's own authority — the program manager,
 * whose authority the twin acts under — the line says whom it asked
 * instead, so the reader never reads an authority they hold as a reason.
 */
/**
 * A desk as a sentence names it: a role that names a person is lower case
 * after "your" ("your AP clerk"); a team keeps its name ("Accounts
 * Receivable or Finance"). `beside` is the role written after a person's
 * name ("Renata Kowal, AP clerk,").
 */
function deskWords(desks: readonly string[]): { subject: string; object: string; beside: string } | null {
  if (desks.length === 0) return null
  const raw = twoDesks(desks)
  const words = roleWords(raw)
  const person = namesAPerson(words)
  return person
    ? { subject: `Your ${words}`, object: `your ${words}`, beside: words }
    : { subject: raw, object: raw, beside: raw }
}

/**
 * What a question waiting on somebody else is called in a sentence: the
 * person and the job, the number, the thing's own title, the person's
 * name, in that order; null where the question carries none of them
 * (release walk three, 2026-11-03: an Owner's greeting read the act
 * kind's description twice, "Put a person on the firm’s own bench
 * forward … enters.."). The act kind's description is the role
 * contract's words for the act, never a name for one question. Pure.
 */
export function questionTitleFrom(action: string, payload: unknown, name?: string | null): string | null {
  const p = isRecord(payload) ? payload : {}
  const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim().replace(/[\s.]+$/u, '') : null)
  if (action === PUT_FORWARD) {
    const person = str(p.personName)
    const job = str(p.jobTitle)
    if (person && job) return putForwardItemTitle({ personName: person, jobTitle: job })
    if (person) return person
  }
  return str(p.number) ?? str(p.title) ?? str(p.personName) ?? str(name) ?? null
}

export function othersSay(others: readonly OtherWaiting[]): RichLine[] {
  const out: RichLine[] = []
  const byDesk = new Map<string, OtherWaiting[]>()
  for (const o of others) {
    // Money's own sentence on a bill this reader sends and may not send, word for word.
    if (o.sendRefused) {
      out.push({ says: `${o.title}: ${o.sendRefused}`, links: [{ text: o.title, href: o.href }] })
      continue
    }
    const key = `${o.desks.join('|')}\u0000${o.own ? 'own' : ''}`
    byDesk.set(key, [...(byDesk.get(key) ?? []), o])
  }
  for (const [key, xs] of byDesk) {
    const own = key.endsWith('\u0000own')
    const desk = deskWords(xs[0].desks)
    const people = (xs[0].people ?? []).slice(0, 2)
    const noun = xs.every((x) => x.noun === xs[0].noun) ? xs[0].noun : 'question'
    const verb = noun === 'bill' ? 'send' : noun === 'question' ? 'answer' : 'approve'
    const who = people.length ? (desk ? `${orNames(people)}, ${desk.beside},` : orNames(people)) : desk ? desk.subject : 'Somebody else'
    const has = people.length > 1 ? 'have' : 'has'
    const whom = people.length ? people[0].split(/\s+/)[0] : desk ? desk.object : 'somebody else'
    const notYours = xs.length === 1 ? `it is not yours to ${verb}` : `they are not yours to ${verb}`
    // Each thing by its name, once, with no full stop of its own; a
    // question that names nothing is counted and not listed.
    const named = [...new Map(xs.map((x) => [x.title.trim().replace(/[\s.]+$/u, ''), x] as const)).entries()].filter(([t]) => t)
    out.push({
      says: `${who} ${has} ${lowerNumber(xs.length)} ${noun}${xs.length === 1 ? '' : 's'} to ${verb}${named.length ? `: ${listed(named.map(([t]) => t))}` : ''}. ` +
        (own ? `Etyme asked ${whom}; ${notYours}.` : `${cap(notYours)}.`),
      links: named.map(([t, x]) => ({ text: t, href: x.href })),
    })
  }
  return out
}

/**
 * Who to ask, for the receipts and questions waiting on another desk:
 * "Ask Renata Kowal, AP clerk, to approve PR-2026-0441 and
 * IN-XSWQQZ-20260901." Names come from the seats that hold the desk;
 * where nobody holds it, the desk alone.
 */
export function askOthersSays(others: readonly OtherWaiting[]): RichLine | null {
  if (others.length === 0) return null
  const first = others[0]
  const same = others.filter((o) => o.desks.join() === first.desks.join())
  const verb = same.every((o) => o.noun === 'invoice receipt') ? 'approve' : same.every((o) => o.noun === 'bill') ? 'send' : 'answer'
  const desk = deskWords(first.desks)
  const people = (first.people ?? []).slice(0, 2)
  const who = people.length ? (desk ? `${orNames(people)}, ${desk.beside},` : orNames(people)) : desk ? desk.object : 'whoever answers it'
  const named = [...new Map(same.map((o) => [o.title.trim().replace(/[\s.]+$/u, ''), o] as const)).entries()].filter(([t]) => t)
  const shown = named.slice(0, 3)
  if (shown.length === 0) return { says: `Ask ${who} to ${verb} ${same.length === 1 ? 'it' : 'them'}.` }
  return {
    says: `Ask ${who} to ${verb} ${listed(shown.map(([t]) => t))}${named.length > 3 ? ` and ${named.length - 3} more` : ''}.`,
    links: shown.map(([t, o]) => ({ text: t, href: o.href })),
  }
}

/** A time-limit warning as the twin recorded it in its ledger. */
export interface LimitEntry {
  personId: string
  personName: string | null
  /** The day the limit is reached, as recorded. */
  limitOn: string
  capMonths: number | null
  suppliers: string[]
  /** When the twin recorded it. */
  recordedAt: string
}

export interface LimitRow {
  personId: string
  name: string
  /** Days from today to the limit; zero or less at or past it. */
  daysToLimit: number
  /** YYYY-MM-DD. */
  limitOn: string
  capMonths: number | null
  suppliers: string[]
  /** The day of the reading this row comes from, YYYY-MM-DD. */
  readOn: string
  href: string
}

const DAY_MS = 86_400_000
const utcMidnight = (d: Date) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())

/**
 * The people near the time limit, from the twin's own warnings: the
 * newest warning per person, days counted from today to the day the
 * warning names, nearest first. A warning with no readable day is left
 * out rather than guessed at.
 */
export function nearLimit(entries: readonly LimitEntry[], now: Date): LimitRow[] {
  const newest = new Map<string, LimitEntry>()
  for (const e of entries) {
    const had = newest.get(e.personId)
    if (!had || had.recordedAt < e.recordedAt) newest.set(e.personId, e)
  }
  const rows: LimitRow[] = []
  for (const e of newest.values()) {
    const on = new Date(e.limitOn)
    if (Number.isNaN(on.getTime())) continue
    rows.push({
      personId: e.personId,
      name: e.personName ?? 'A person on site',
      daysToLimit: Math.round((utcMidnight(on) - utcMidnight(now)) / DAY_MS),
      limitOn: on.toISOString().slice(0, 10),
      capMonths: e.capMonths,
      suppliers: e.suppliers,
      readOn: e.recordedAt.slice(0, 10),
      href: hrefFor('Person', e.personId),
    })
  }
  return rows.sort((a, b) => a.daysToLimit - b.daysToLimit || a.name.localeCompare(b.name))
}

/** "the 18-month time limit", or "the time limit" where the warning did not say. */
function limitWords(capMonths: number | null): string {
  return capMonths ? `the ${capMonths}-month time limit` : 'the time limit'
}

/** One person against the limit, as a sentence. `day` formats a YYYY-MM-DD. */
export function limitSays(r: LimitRow, day: (iso: string) => string): string {
  if (r.daysToLimit > 0) return `${r.name} reaches ${limitWords(r.capMonths)} in ${r.daysToLimit} day${r.daysToLimit === 1 ? '' : 's'}, on ${day(r.limitOn)}.`
  if (r.daysToLimit === 0) return `${r.name} reaches ${limitWords(r.capMonths)} today.`
  return `${r.name} reached ${limitWords(r.capMonths)} on ${day(r.limitOn)}.`
}

/** The time-limit answer's sentence. */
export function limitsSay(rows: readonly LimitRow[], day: (iso: string) => string, stale: readonly string[] = []): string {
  const staleLine = stale.length
    ? ` Last night’s reading also listed ${listed([...stale])}; the live check does not.`
    : ''
  if (rows.length === 0) return `No contractor on your sites is near the time limit.${staleLine}`
  return (
    `${planSays(rows[0])} ` +
    `${limitCountSays(rows)}, counted across every supplier. ` +
    `${limitSays(rows[0], day)}${staleLine}`
  )
}

/**
 * "One contractor is past the time limit and two are near it": a person
 * whose day has gone is past it, never "near" (walk four, 2026-10-26:
 * Kestrel read Anders Lund as near the limit he reached in May). A person
 * reaching it today is near it. No full stop, so a clause can follow.
 */
export function limitCountSays(rows: readonly Pick<LimitRow, 'daysToLimit'>[]): string {
  const past = rows.filter((r) => r.daysToLimit < 0).length
  const near = rows.length - past
  if (past === 0) return `${counted(near, 'contractor')} ${near === 1 ? 'is' : 'are'} near the time limit`
  if (near === 0) return `${counted(past, 'contractor')} ${past === 1 ? 'is' : 'are'} past the time limit`
  return `${counted(past, 'contractor')} ${past === 1 ? 'is' : 'are'} past the time limit and ${lowerNumber(near)} ${near === 1 ? 'is' : 'are'} near it`
}

/** "Two more contractors are near the time limit." · "One more contractor is past it." Past said as past. */
function moreLimitSays(rest: readonly Pick<LimitRow, 'daysToLimit'>[]): string {
  const past = rest.filter((r) => r.daysToLimit < 0).length
  const near = rest.length - past
  const part = (n: number, where: string) => `${counted(n, 'more contractor')} ${n === 1 ? 'is' : 'are'} ${where}`
  if (past && near) return `${part(past, 'past the time limit')}, and ${lowerNumber(near)} more ${near === 1 ? 'is' : 'are'} near it.`
  return `${past ? part(past, 'past the time limit') : part(near, 'near the time limit')}.`
}

/** The time limit is a client's count: what a supplier, an MSP or a worker is told instead. */
export const LIMIT_IS_THE_CLIENTS = 'Your client counts the time limit across every supplier; its program manager reads it.'

/** The recommendation for the person nearest the limit. */
export function planSays(r: LimitRow): string {
  return r.daysToLimit > 0
    ? `Plan ${r.name}’s end date or break in service now.`
    : `Decide today what happens to ${r.name}; the time limit has passed.`
}

// ── Spend by supplier ────────────────────────────────────────────────

/** An invoice receipt billed to the reader's company, as the reader reads it. */
export interface SpendReceipt {
  invoiceId: string
  number: string
  /** The firm that billed it. Null where nothing behind the invoice names it. */
  supplier: string | null
  currency: string
  totalMinor: number
  paidMinor: number
}

export interface SpendRow {
  supplier: string
  currency: string
  receipts: number
  billedMinor: number
  paidMinor: number
  receiptLinks: Link[]
}

/**
 * Invoice receipts per supplier, in minor units. One row per supplier
 * and currency: amounts in two currencies are never added.
 */
export function spendBySupplier(receipts: readonly SpendReceipt[]): SpendRow[] {
  const by = new Map<string, SpendRow>()
  for (const r of receipts) {
    const supplier = r.supplier?.trim() || NO_SUPPLIER
    const currency = r.currency.toUpperCase()
    const key = `${supplier}\u0000${currency}`
    const row = by.get(key) ?? { supplier, currency, receipts: 0, billedMinor: 0, paidMinor: 0, receiptLinks: [] }
    row.receipts++
    row.billedMinor += Math.round(r.totalMinor)
    row.paidMinor += Math.round(r.paidMinor)
    row.receiptLinks.push({ label: r.number, href: hrefFor('Invoice', r.invoiceId) })
    by.set(key, row)
  }
  return [...by.values()].sort((a, b) => a.currency.localeCompare(b.currency) || b.billedMinor - a.billedMinor || a.supplier.localeCompare(b.supplier))
}

/** The calendar month a day falls in, UTC: [from, to) and "October 2026". */
export function monthOf(now: Date): { from: Date; to: Date; label: string } {
  const y = now.getUTCFullYear()
  const m = now.getUTCMonth()
  const from = new Date(Date.UTC(y, m, 1))
  return {
    from,
    to: new Date(Date.UTC(y, m + 1, 1)),
    label: formatMonth(from),
  }
}

/**
 * The spend answer's sentence. `money` formats minor units in a
 * currency. Totals are per currency, never across.
 */
export function spendSays(rows: readonly SpendRow[], label: string, undated: number, money: (minor: number, currency: string) => string, whom = 'you'): string {
  const undatedLine = undated > 0
    ? ` ${counted(undated, 'invoice receipt')} ${undated === 1 ? 'has' : 'have'} no invoice date, so no month counts ${undated === 1 ? 'it' : 'them'}.`
    : ''
  if (rows.length === 0) return `No supplier billed ${whom} in ${label}.${undatedLine}`
  const currencies = [...new Set(rows.map((r) => r.currency))]
  const sum = (c: string, f: (r: SpendRow) => number) => rows.filter((r) => r.currency === c).reduce((s, r) => s + f(r), 0)
  const billed = listed(currencies.map((c) => money(sum(c, (r) => r.billedMinor), c)))
  const paid = listed(currencies.map((c) => money(sum(c, (r) => r.paidMinor), c)))
  const receipts = rows.reduce((s, r) => s + r.receipts, 0)
  const suppliers = new Set(rows.map((r) => r.supplier)).size
  return (
    `${counted(suppliers, 'supplier')} billed ${whom} ${billed} in ${label}, on ${receipts} invoice receipt${receipts === 1 ? '' : 's'}. ` +
    `Of that, ${paid} is paid. Counted by invoice date, and checked just now.${undatedLine}`
  )
}

// ── Unsigned weeks ───────────────────────────────────────────────────

export interface WeekRow {
  timesheetId: string
  personId: string
  person: string
  /** YYYY-MM-DD. */
  periodStart: string
  periodEnd: string
  hours: number
  /** Whole days since it was filed (or since the week ended, where no filing day is kept). */
  waitingDays: number
  href: string
}

/** How many weeks the chat draws before it sends the reader to Timesheets. */
export const WEEKS_SHOWN = 20

/** The unsigned-weeks answer's sentence. */
export function weeksSay(total: number, oldest: WeekRow | null, company: string, maySign = true): string {
  if (total === 0 || !oldest) return `No timesheet is waiting for approval at ${company}.`
  const waited = oldest.waitingDays > 0 ? `; it has waited ${oldest.waitingDays} day${oldest.waitingDays === 1 ? '' : 's'}` : ''
  const rec = maySign
    ? `Approve ${oldest.person}’s timesheet first${waited}.`
    : `Ask your hiring manager to approve ${oldest.person}’s timesheet first${waited}.`
  return (
    `${rec} ${counted(total, 'timesheet')} ${total === 1 ? 'is' : 'are'} waiting for approval at ${company}.` +
    (total > WEEKS_SHOWN ? ` The ${WEEKS_SHOWN} oldest are below; the rest are on Timesheets.` : '')
  )
}

/**
 * A supplier's filed weeks not yet signed, by whom each waits on: the
 * client's approval, or its own acceptance (decision 213, round-4 item 5).
 */
export function supplierWeeksSay(oldest: WeekRow | null, by: { forClient: number; forYou: number }): string {
  if (!oldest || by.forClient + by.forYou === 0) return 'No filed timesheet is waiting for a signature.'
  const head = oldest.waitingDays > 0
    ? `${oldest.person}’s timesheet has waited longest, ${oldest.waitingDays} day${oldest.waitingDays === 1 ? '' : 's'}.`
    : `${oldest.person}’s timesheet is the oldest waiting.`
  const parts = [
    ...(by.forClient > 0 ? [`${by.forClient} timesheet${by.forClient === 1 ? '' : 's'} ${by.forClient === 1 ? 'is' : 'are'} waiting for the client to approve`] : []),
    ...(by.forYou > 0 ? [`${by.forYou} timesheet${by.forYou === 1 ? '' : 's'} ${by.forYou === 1 ? 'is' : 'are'} waiting for you to accept`] : []),
  ]
  return `${head} ${parts.join('; ')}.`
}

/** The closing line of the greeting, word for word from the approved prototype. */
export const GREETING_CLOSE = 'Ask me about your jobs, submissions, timesheets and invoice receipts. I answer from the record, and I never move money without a person.'

/** "Good morning", by the reader's own clock. */
export function partOfDay(hour: number): string {
  if (hour < 12) return 'Good morning'
  if (hour < 18) return 'Good afternoon'
  return 'Good evening'
}

/** The last word of a role that names a person; any other role is a desk ("Finance", "AP & Payroll"). */
const PERSON_ROLES = new Set(['manager', 'clerk', 'officer', 'lead', 'partner', 'recruiter', 'owner', 'admin', 'coordinator', 'approver', 'viewer', 'desk', 'consultant', 'director', 'president', 'executive', 'controller', 'head'])

/** A role's first word that names a person whatever follows: "Head of Operations", "Chief Financial Officer", "Vice President, Finance". */
const PERSON_FIRST = new Set(['head', 'chief', 'director', 'vice', 'vp', 'president'])

/**
 * Whether a role, as a sentence says it, names one person ("the head of
 * operations") rather than a team ("in Finance"). The release walk of
 * 2026-10-27 read "You are in head of operations".
 */
export function namesAPerson(words: string): boolean {
  const all = words.trim().toLowerCase().split(/[\s,]+/).filter(Boolean)
  if (all.length === 0) return false
  return PERSON_ROLES.has(all[all.length - 1]) || PERSON_FIRST.has(all[0])
}

/** A role as a sentence says it: lower case, except an acronym ("AP Clerk" reads "AP clerk"). */
function roleWords(role: string): string {
  return role.trim().split(/\s+/).map((w) => (/^[A-Z][a-z]/.test(w) ? w.toLowerCase() : w)).join(' ')
}

/**
 * The greeting's first line after "Good evening, Marcus.": the desk this
 * seat is and the company it is at, and in the demo that the company is a
 * sample. The phone header carries no words (founder, 2026-10-13), so this
 * is the one place in the chat that says where you are.
 */
export function seatSays(seat: { role: string | null; company: string | null; sample: boolean; party?: Party; seatedAt?: string | null }): string | null {
  const company = seat.company?.trim()
  if (!company) return null
  // A one-person firm is her own company (founder, 2026-10-19).
  if (seat.party === 'SOLO') return `This is ${company}, your own company${seat.sample ? ', a sample' : ''}.`
  // A seat in a client's program says where it sits: whose program, for whom.
  const client = seat.seatedAt?.trim()
  if (client && client !== company) {
    return `You run ${possessive(client)} program for ${company}${seat.sample ? `, a sample ${seat.party === 'MSP' ? 'MSP' : 'company'}` : ''}.`
  }
  const sample = seat.sample ? ', a sample company' : ''
  const at = `${company}${sample}.`
  const role = seat.role?.trim()
  // No role, or only the Member role: "No role yet", as every screen says
  // of the same person (fix list layer 4, 2026-11-15).
  if (!role || role.toLowerCase() === 'member') return `You are signed in at ${company}${sample}, with no role yet.`
  const words = roleWords(role)
  if (namesAPerson(words)) return `You are the ${words} at ${at}`
  if (TEAM_ROLES.has(words.toLowerCase())) return `You are in ${words} at ${at}`
  // Any other role is the seat's own name for it ("Validation Engineer"):
  // said as the role the seat holds, never as a place (walk 5, C9).
  return `You are signed in at ${company} as ${role}${sample}.`
}

/**
 * The roles that name a team a person works in, so "You are in finance at
 * Brightmoor" reads right. Only these; a role a firm named itself, often a
 * job title, is never said as a place.
 */
const TEAM_ROLES = new Set(['finance', 'hr', 'accounts receivable', 'accounts payable', 'ap & payroll', 'payroll', 'procurement', 'compliance', 'contractor sourcing'])

/**
 * Find the item a person meant: its number in the list, its question's
 * id, its ledger entry's id, or the invoice receipt's number.
 */
export function findItem(items: readonly WaitingItem[], ref: string): WaitingItem | null {
  const r = ref.trim().toLowerCase()
  if (/^\d+$/.test(r)) return items.find((i) => i.n === Number(r)) ?? null
  return (
    items.find((i) => i.approvalId.toLowerCase() === r || i.entryId.toLowerCase() === r) ??
    items.find((i) => i.title.toLowerCase().split(' ')[0] === r) ??
    null
  )
}

/** What a confirm card says the button will do, in the same words the result confirms. */
export function confirmSays(decision: 'APPROVED' | 'REJECTED', item: WaitingItem, reason: string | null): string {
  return decision === 'APPROVED'
    ? `Approve ${item.title}? Your approval is recorded under your name.`
    : `Reject ${item.title}, because “${reason}”? Nothing else happens, and your reason is recorded under your name.`
}

/**
 * The request the chat sends for a yes or a no. The one approval route
 * the web and Teams share, with the surface named; nothing else writes.
 */
export function decisionRequest(
  approvalId: string,
  decision: 'APPROVED' | 'REJECTED',
  reason: string | null,
  /** What the person filled in on the card before a yes: the bank reference and method on a payment, the rate on a put-forward. */
  answer?: PayAnswer | RateAnswer | null,
): {
  url: string
  init: { method: 'POST'; headers: Record<string, string>; body: string }
} {
  const rated = answer && 'rateCents' in answer && Number.isInteger(answer.rateCents) && answer.rateCents > 0 ? { rateCents: answer.rateCents } : null
  const paid = answer && !('rateCents' in answer) ? answer : null
  const filled = rated ?? (paid && (paid.reference?.trim() || paid.method?.trim())
    ? { reference: paid.reference?.trim() || undefined, method: paid.method?.trim() || undefined }
    : null)
  return {
    url: `/api/twin/approvals/${encodeURIComponent(approvalId)}`,
    init: {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ decision, reason: reason ?? undefined, surface: 'WEB', ...(filled && decision === 'APPROVED' ? { answer: filled } : {}) }),
    },
  }
}

// ── Paying an invoice receipt (2026-10-26) ───────────────────────────
//
// The twin asks to pay a supplier's invoice that passed the three-way
// check (`invoice_receipt.pay`, NEEDS_APPROVAL, the desk holding
// payments.record). The card asks one thing, the bank reference, so the
// AP clerk can reconcile the payment, and optionally the method. A yes
// goes through the one approval route, which pays through the payment
// route's own gate. `approve` stays for typed-in receipts.

export const RECEIPT_APPROVE = 'invoice_receipt.approve'
export const RECEIPT_PAY = 'invoice_receipt.pay'

/** What the person fills in on a pay card. */
export interface PayAnswer { reference?: string | null; method?: string | null }

/**
 * Said beside the box when the bank reference is blank: the approval
 * route's own refusal, word for word (NEEDS_BANK_REFERENCE in
 * lib/twin/performers; a test holds the two equal). Walk four asked that
 * it say "you" to the AP clerk; the route's sentence is the architect's,
 * and this copy moves with it, never ahead of it.
 */
export const NEEDS_BANK_REFERENCE = 'Enter the bank reference, so you can reconcile this payment later.'

/** The ways a payment goes out, offered beside the reference; none chosen means none said. */
export const PAY_METHODS: readonly string[] = ['ACH', 'Wire', 'Check']

/** "Pay Pinnacle Resourcing’s invoice PR-2026-0451?" */
export function payQuestion(p: { supplier: string | null; number: string | null }): string {
  const whose = p.supplier ? `${possessive(p.supplier)} invoice` : 'the invoice'
  return `Pay ${whose}${p.number ? ` ${p.number}` : ''}?`
}

/**
 * The line under the pay card's question: what the yes does (walk three,
 * 2026-10-26). It replaces the twin's own "Approve it for payment", which
 * named a step the card does not have.
 */
export function payYesSays(p: { supplier: string | null; number: string | null }): string {
  return `Yes records this payment to ${p.supplier ?? 'the supplier'} under your name, with the bank reference below.`
}

/** What the chat says after the yes: paid, and the reference it was paid under. */
export function paidSays(p: { supplier: string | null; number: string | null }, reference: string): string {
  const whose = p.supplier ? `${possessive(p.supplier)} invoice` : 'the invoice'
  return `Paid ${whose}${p.number ? ` ${p.number}` : ''}, bank reference ${reference}. Recorded under your name.`
}

// ── Putting a bench person forward (2026-10-29) ───────────────────────
//
// "Tapin gets agents, not a website": Ask Etyme at a firm that sells
// people finds somebody on its own bench whom the match engine scored
// against a job the firm was sent, and asks a recruiter (`bench.put_forward`,
// NEEDS_APPROVAL, a seat holding submissions.create, never the Owner it
// acts for). The card says who, to which job, for whom; the match's why
// on tap, never a bare number; the band the job was sent at; and a rate
// box the recruiter fills, because a rate is the firm's word and Ask
// Etyme never chooses one. A yes goes through the one approval route with
// `{ answer: { rateCents } }`, which submits through the submission door
// in the recruiter's own name.

export const PUT_FORWARD = 'bench.put_forward'

/** The weekly word on who is coming free (ACTS_ALONE); a notice, never a decision. */
export const COMING_FREE = 'bench.coming_free'

/** Asking a worker for the papers a start needs (ACTS_ALONE). */
export const START_PAPERS = 'papers.ask_for_start'

/** What a recruiter fills in on a put-forward card: the rate, in minor units an hour. */
export interface RateAnswer { rateCents: number }

/** The match's reasons, as the engine wrote them. Never a score without these. */
export interface PutForwardWhy {
  score: number
  /** "HIGH" · "MODERATE" */
  confidence: string
  factors: { label: string; value: number; weight: number; detail?: string }[]
  basis: string
  /** What the match could not account for; null where it said nothing was unknown. */
  unknowns: string | null
}

export interface PutForwardCard {
  personName: string
  jobTitle: string
  clientName: string | null
  /** Null where the question carries no complete reasons: the card then shows no score at all. */
  why: PutForwardWhy | null
  /** Minor units an hour, from the invitation the job came on; either end may be missing. */
  bandMinCents: number | null
  bandMaxCents: number | null
  currency: string
  /** The route's own sentence for a yes with no rate (NEEDS_RATE in lib/twin/supplier-performers). */
  needsRate: string
  /** The route's own sentence for a yes from Teams (PUT_FORWARD_SIGNED_IN). */
  signedIn: string
}

/**
 * A put-forward question's payload, read back. Null where the person or
 * the job is missing. The why is kept only whole: a score with no factors,
 * basis or confidence beside it is a bare number, and a bare number is a
 * bug, so it is dropped rather than shown.
 */
export function putForwardFromPayload(
  p: unknown,
  sentences: { needsRate: string; signedIn: string },
  currency = 'USD',
): PutForwardCard | null {
  if (!isRecord(p)) return null
  const personName = typeof p.personName === 'string' && p.personName.trim() ? p.personName.trim() : null
  const jobTitle = typeof p.jobTitle === 'string' && p.jobTitle.trim() ? p.jobTitle.trim() : null
  if (!personName || !jobTitle) return null
  const factors = Array.isArray(p.factors)
    ? p.factors.filter((f): f is { label: string; value: number; weight: number; detail?: string } =>
        isRecord(f) && typeof f.label === 'string' && typeof f.value === 'number' && typeof f.weight === 'number')
        .map((f) => ({ label: f.label, value: f.value, weight: f.weight, ...(typeof f.detail === 'string' && f.detail ? { detail: f.detail } : {}) }))
    : []
  const whole = typeof p.score === 'number' && Number.isFinite(p.score) &&
    typeof p.confidence === 'string' && !!p.confidence &&
    typeof p.basis === 'string' && !!p.basis.trim() &&
    Array.isArray(p.factors) && factors.length > 0 && factors.length === p.factors.length
  const band = (v: unknown) => (isMinor(v) && v > 0 ? v : null)
  return {
    personName,
    jobTitle,
    clientName: typeof p.clientName === 'string' && p.clientName.trim() ? p.clientName.trim() : null,
    why: whole
      ? {
          score: Math.round(p.score as number),
          confidence: p.confidence as string,
          factors,
          basis: (p.basis as string).trim(),
          unknowns: typeof p.unknowns === 'string' && p.unknowns.trim() ? p.unknowns.trim() : null,
        }
      : null,
    bandMinCents: band(p.bandMinCents),
    bandMaxCents: band(p.bandMaxCents),
    currency,
    needsRate: sentences.needsRate,
    signedIn: sentences.signedIn,
  }
}

/** "Felix Brenner for Java Developer": the question as a list names it, so "approve 1" finds it. */
export function putForwardItemTitle(f: Pick<PutForwardCard, 'personName' | 'jobTitle'>): string {
  return `${f.personName} for ${f.jobTitle}`
}

/** "Put Felix Brenner forward for Java Developer at Northbend Athletic?" */
export function putForwardQuestion(f: Pick<PutForwardCard, 'personName' | 'jobTitle' | 'clientName'>): string {
  return `Put ${f.personName} forward for ${f.jobTitle}${f.clientName ? ` at ${f.clientName}` : ''}?`
}

/** "Match 84 of 100, high confidence." The one line drawn closed; the reasons open under it. */
export function putForwardScoreSays(w: PutForwardWhy): string {
  return `Match ${w.score} of 100, ${w.confidence.toLowerCase()} confidence.`
}

/** The reasons drawn on tap: each factor, the basis, and what it could not account for. */
export function putForwardWhyRows(w: PutForwardWhy): { label: string; value: string }[] {
  // The engine's own scale (lib/match-engine): a factor scores 0 to 100 and weighs a share of the match.
  const rows = w.factors.map((f) => ({
    label: f.label,
    value: `${Math.round(f.value)} of 100, ${Math.round(f.weight * 100)}% of the match${f.detail ? `. ${f.detail.replace(/[\s.]+$/u, '')}.` : ''}`,
  }))
  rows.push({ label: 'Based on', value: w.basis })
  rows.push({ label: 'Not known', value: w.unknowns ?? 'Nothing the match could not account for.' })
  return rows
}

/** "Band: $70/hr–$85/hr", from the invitation; said plainly where the client sent none. */
export function putForwardBandSays(f: Pick<PutForwardCard, 'bandMinCents' | 'bandMaxCents' | 'currency'>): string {
  const per = (m: number) => `${format(fromMinor(m, f.currency))} an hour`
  if (f.bandMinCents != null && f.bandMaxCents != null) return `The job was sent at ${per(f.bandMinCents)} to ${per(f.bandMaxCents)}.`
  if (f.bandMaxCents != null) return `The job was sent at up to ${per(f.bandMaxCents)}.`
  if (f.bandMinCents != null) return `The job was sent at ${per(f.bandMinCents)} or more.`
  return 'The job was sent with no rate band.'
}

/**
 * What the recruiter typed in the rate box, in minor units: "85", "$85.50",
 * "1,200". Null for anything that is not a positive amount with at most
 * two decimals. Pure.
 */
export function rateCentsFrom(typed: string): number | null {
  const t = typed.trim().replace(/^\$/, '').replace(/,/g, '').replace(/\s*(\/\s*(hr|hour)|an hour|per hour)$/i, '').trim()
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null
  const cents = Math.round(Number(t) * 100)
  return cents > 0 ? cents : null
}

/**
 * What a yes on the card sends, or the route's own sentence where the box
 * is blank or not a rate. Nothing is sent without a rate: the route would
 * refuse it in the same sentence (NEEDS_RATE), so the card says it first.
 */
export function putForwardPress(
  item: Pick<WaitingItem, 'approvalId' | 'putForward'>,
  typed: string,
): { ok: true; request: ReturnType<typeof decisionRequest>; rateCents: number } | { ok: false; says: string } {
  const needs = item.putForward?.needsRate ?? 'Enter the rate you are putting them forward at.'
  const rateCents = rateCentsFrom(typed)
  if (!rateCents) return { ok: false, says: needs }
  return { ok: true, rateCents, request: decisionRequest(item.approvalId, 'APPROVED', null, { rateCents }) }
}

/** What the chat says after the yes. */
export function putForwardDoneSays(f: Pick<PutForwardCard, 'personName' | 'jobTitle' | 'clientName' | 'currency'>, rateCents: number): string {
  return `Put ${f.personName} forward for ${f.jobTitle}${f.clientName ? ` at ${f.clientName}` : ''}, at ${format(fromMinor(rateCents, f.currency))} an hour. Sent in your name.`
}

// ── What Ask Etyme did alone, at a firm that sells people (2026-10-29) ──

/** Our bench, where who is coming free is read. */
export const OUR_BENCH_HREF = '/dashboard/bench'

/** Where the start asks are listed, with the papers each one asked for. */
export const START_ASKS_HREF = '/dashboard/packets'

/** The checklist, where "Papers you require" is confirmed. */
export const SETUP_HREF = '/dashboard/settings/setup'

/** The phrase the gate names its step with (STEP_PLACE.PAPERS in lib/setup-gate-rules), linked to the checklist. */
export const PAPERS_STEP_TEXT = 'Setup → Papers you require'

/**
 * "Ask Etyme asked Maria Lee for the I-9 and a background check consent,
 * for the Java Developer start at Northbend Athletic." Who was asked, for
 * what, for which start. Pure.
 */
export function startAskedSays(f: { personName: string; papers: readonly string[]; jobTitle: string | null; clientName: string | null }): string {
  const papers = f.papers.length ? listed(f.papers.map((x) => x.trim()).filter(Boolean)) : 'the papers the start still needs'
  const start = f.jobTitle ? `the ${f.jobTitle} start` : 'the start'
  return `Ask Etyme asked ${f.personName} for ${papers}, for ${start}${f.clientName ? ` at ${f.clientName}` : ''}.`
}

/** Who is coming free, as the greeting says it: the performer's own title, and Our bench. Pure. */
export function comingFreeLine(title: string): RichLine {
  const t = title.replace(/[\s.]+$/u, '')
  return { says: `${t}. See Our bench.`, links: [{ text: 'Our bench', href: OUR_BENCH_HREF }] }
}

/** The gate's own sentence, once, with the checklist linked where it names the step. Pure. */
export function papersGateLine(says: string): RichLine {
  return { says, links: says.includes(PAPERS_STEP_TEXT) ? [{ text: PAPERS_STEP_TEXT, href: SETUP_HREF }] : [{ text: says, href: SETUP_HREF }] }
}

// ── Answering ────────────────────────────────────────────────────────

/** A read the seat may be refused, with the sentence that says who reads it instead. */
export type Refusable<T> = ({ ok: true } & T) | { ok: false; says: string; links?: Link[] }

/** What the route reads. Every one is a read; none writes. */
export interface Readers {
  waiting(): Promise<WaitingItem[]>
  /** An entry in the reader's scope by its id, its question's id, or the entity it is about. */
  entry(ref: string): Promise<{ id: string; says: string; ruleCited: string; rationale: string; entityType: string; entityId: string } | null>
  /** Invoice receipts billed to this company in [from, to), each checked now, with the nightly verdict beside it. */
  receiptsIn(from: Date, to: Date): Promise<Refusable<{ receipts: VarianceReceipt[] }>>
  /** The twin's questions this seat may not answer, and who does. */
  othersWaiting(): Promise<OtherWaiting[]>
  /** The twin's time-limit warnings, or the sentence for a seat that does not read what the rules found. */
  limits(): Promise<Refusable<{ entries: LimitEntry[]; stale?: string[] }>>
  /**
   * Bills this firm sent that the firm paying them put on hold, with the
   * payer's reason; empty for a seat that does not send bills. Optional
   * so a reader that never sends bills need not say so.
   */
  heldBills?(): Promise<HeldBill[]>
  /** Receipts the twin told this seat's paying desk about that still fail the check; empty for any other desk. */
  told(): Promise<{ told: ToldReceipt[]; stale: string[] }>
  /**
   * Where Ask Etyme was refused asking for start papers this week because
   * the firm never confirmed the set (`mayChasePaper`), the gate's own
   * sentence; null otherwise. Optional: a reader for a client has none.
   */
  papersGate?(): Promise<string | null>
  /**
   * The Owner gate's line on paying (`payWaitsAt` in lib/money/pay-waits)
   * where this company still waits for a verified Owner; null where it may
   * pay. Read only where one of Etyme's own questions asks to pay.
   */
  payWaits?(): Promise<PayWaitsLine | null>
  /** A placement or a receipt the message names, at this company, where it names one. */
  named(text: string): Promise<Named>
  /** Weeks waiting for this company's signature, oldest first, at most WEEKS_SHOWN, and how many in all. */
  unsignedWeeks(): Promise<Refusable<{
    rows: WeekRow[]; total: number; company: string; maySign: boolean
    /** A firm below the client: of its filed weeks, how many wait for the client and how many for its own acceptance (213 r4 item 5). */
    supplier?: { forClient: number; forYou: number }
  }>>
  /**
   * Invoice receipts billed to this company in [from, to), and how many
   * carry no date at all. `whom` is the program's name where a seated firm
   * reads its client's book, so the sentence never says "you" for it.
   */
  spendIn(from: Date, to: Date): Promise<Refusable<{ receipts: SpendReceipt[]; undated: number; whom?: string }>>
  ledgerLines(): Promise<LedgerLine[]>
  /** Whether this company's settings desk turned the model on (lib/model-boundary's switch). */
  modelOn(): Promise<boolean>
  /**
   * Ask Etyme's allowance for this person at this company
   * (`askEtymeAllowanceFor` in lib/model-allowance): null where a free-text
   * question may leave, else the sentence and links to say instead. Read
   * only on the free-text path, after every rule had its turn, so a
   * question the rules answer is never held and never counted.
   */
  allowance?(): Promise<AllowanceHeld | null>

  /**
   * The people and firms this reader may read: for masking when something
   * is about to leave, and for the transaction rule when a question has no
   * word of the trade or names a firm by its legal form.
   */
  vocabulary(): Promise<MaskVocabulary>
  /** Asks the model, masked text in, masked text out; only called with the switch and the key both on. */
  model(system: string, question: string, context: string): Promise<ModelReply | { missed: string } | null>
  /** Logs one prompt that left and its answer, masked. Never throws. */
  logPrompt(entry: PromptLog): Promise<void>
  /** A firm's own people billing today and what their rates come to a month; null for a seat that does not read money. */
  billing?(): Promise<Billing | null>
  /** Where this seat's company stands on the setup checklist; optional so a reader that has none answers as not asked. */
  setup?(): Promise<SetupRead>
  /**
   * The job each candidate to review was put forward to, and what tells it
   * apart from the client's other jobs of that title (demand's `jobApart`):
   * so two cards for one person on two jobs of one title never read alike,
   * and each card's Open lands on that job's candidates.
   */
  submissionJobs?(submissionIds: readonly string[]): Promise<ReadonlyMap<string, SubmissionJob>>
  /** This firm's people whose last day falls in the next `days` days, soonest first. */
  rollingOff?(days: number): Promise<Refusable<{ rows: RollRow[] }>>
  /** Who is on this firm's bench: the people who agreed to be, or an integrator's own people between projects. */
  bench?(): Promise<Refusable<{ rows: BenchRow[] }>>
  /** What this firm's own placements earn, as Profitability reads them; refused to a seat without `margin.read` in the route's own sentence. */
  margins?(): Promise<Refusable<{ rows: MarginRow[] }>>
  /** Whether a name is a company on Etyme's record, by its exact name: a firm is recognized by the record, never by capitals. */
  firmOnRecord?(name: string): Promise<boolean>
  /** Money's commission rows over the months asked (this month by default) at the reader's own firm: every row where the seat reads the firm's, else its own only. */
  commissions?(when?: Extract<CommissionWhen, { kind: 'MONTHS' }>): Promise<Refusable<CommissionRead>>
  /**
   * Over what this seat reads a permission, as one sentence where it reads
   * less than the firm's ("You read margin for the Dayton
   * team; ask the Owner for the firm's."); null where it reads the firm's
   * or nothing (2026-11-08, lib/permission-grants' `permissionScope`).
   */
  scopeLine?(permission: string): Promise<string | null>
  /** What Give access offers this seat, read through GET /api/settings/grants itself. */
  grantOffer?(): Promise<Refusable<{ offer: GrantOffer }>>
  /** Who holds a permission at this company: the roles by name with their people, and every live grant of it. */
  holdersOf?(permission: string): Promise<Refusable<{ roles: RoleHolders[]; grants: GrantHeld[] }>>
  /** Profitability's own cut, read through its route (`by=cut`); nothing is added up here. */
  marginCut?(cut: 'consultant' | 'office' | 'client', period: 'month' | 'quarter'): Promise<Refusable<MarginCutRead>>
  /** Weeks signed at the top that are on none of this firm's bills, oldest first. */
  unbilledWeeks?(): Promise<Refusable<{ rows: UnbilledRow[] }>>
  /** Bills this firm sent that are not paid in full, the latest first. */
  unpaidBills?(): Promise<Refusable<{ rows: UnpaidRow[] }>>
  /** Who applied for one of this company's jobs, or for any of them, through the Candidates page's own route. */
  applied?(job: string | null): Promise<Refusable<{ job: string | null; rows: AppliedRow[]; total: number }>>
  /** The compliance page's own read: who cannot start for want of a paper, and what runs out when. */
  compliance?(): Promise<Refusable<{ client: string; held: PaperHeld[]; runs: PaperRun[] }>>
}

/**
 * One answer to one message. Rules first; the model only for ASK, and
 * only where a key is configured.
 */
/** A YYYY-MM-DD as a reader reads it, "Dec 11, 2026", through the one date formatter. */
const day = (iso: string): string => formatDay(iso)
/** Minor units in their currency, "$3,800.00", through the one money formatter. */
export const money = (minor: number, currency: string): string => format(fromMinor(minor, currency))

/**
 * What needs this seat today: the twin's questions it may answer, as
 * cards; who else is being asked; and who is near the time limit. All of
 * it from the ledger and the rules, never the model. With `greeting`, it
 * is the first message of the chat and closes with what Etyme answers.
 */
/** The program's picture as `/api/program` counts it: people on site today and the suppliers they come through. */
export interface Picture {
  onSite: number
  suppliers: number
  /**
   * What current rates come to a month, in minor units, as the program
   * dashboard counts it; null where any seat on site has no rate on the
   * rung the client pays, or the rates are in more than one currency.
   */
  monthlyMinor?: number | null
  currency?: string | null
}

/**
 * Whose greeting says the program's picture: a client's, and a firm's
 * seated in a client's program. "Seven contractors are on site today,
 * through four suppliers" is a buyer's sentence; a supplier's greeting
 * says what it bills instead, and a one-person firm's her own week. The
 * program page was read for every seat and thrown away for those two
 * (2026-11-01, the greeting over two seconds under load): a supplier's
 * greeting paid for a client's dashboard it never said.
 */
export function readsPicture(party: Party): boolean {
  return party === 'CLIENT' || party === 'MSP'
}

/**
 * People on site today and the suppliers they come through, from the
 * program page's own figures (`programSummary` in app/api/program/summary,
 * or `programView` where the page is read anyway, which work them out with
 * one arithmetic, app/api/program/figures), never counted a second way.
 * Null where the answer carries no count.
 *
 * What current rates come to a month is the page's own figure, said only
 * where it priced every seat on site and in one currency: a total of some
 * seats read as the total of all is the plausible wrong number. The page
 * says in its own line where some seat has no rate ("… people have no rate
 * and are not in it"); then the figure is partial and is not said.
 */
export function pictureOf(data: unknown): Picture | null {
  const d = (data ?? null) as { summary?: Record<string, unknown> | null; contractors?: unknown } | null
  const summary = d?.summary
  if (!summary || typeof summary.activeContractors !== 'number') return null
  const contractors: Array<{ state?: string; vendor?: { id?: string } | null; currency?: string | null }> = Array.isArray(d.contractors) ? d.contractors : []
  const live = contractors.filter((c) => c.state === 'IN_PROGRESS')
  const suppliers = new Set(live.filter((c) => c.vendor?.id).map((c) => c.vendor!.id))
  // The currencies the month is billed in: the page's own split where it
  // gives one (`monthlySpendByCurrency`, demand's figures), else each live
  // seat's. A figure in several currencies goes through the company's
  // rates on the page, with a sentence saying so; the greeting has no room
  // for that sentence, so it says the figure only in one currency.
  const split = Array.isArray(summary.monthlySpendByCurrency)
    ? (summary.monthlySpendByCurrency as Array<{ currency?: unknown }>).map((x) => String(x.currency ?? '').toUpperCase()).filter(Boolean)
    : null
  const currencies = split ?? [...new Set(live.map((c) => (c.currency ?? 'USD').toUpperCase()))]
  const named = typeof summary.monthlySpendCurrency === 'string' ? summary.monthlySpendCurrency.toUpperCase() : null
  const unpriced = [summary.monthlySpendSays, summary.monthlySpendBasis].some((x) => typeof x === 'string' && /\bno rate\b/.test(x))
  const spend = summary.monthlySpend
  const priced = typeof spend === 'number' && Number.isInteger(spend) && !unpriced && currencies.length <= 1
  return {
    onSite: summary.activeContractors, suppliers: suppliers.size,
    monthlyMinor: priced ? spend : null, currency: priced ? named ?? currencies[0] ?? 'USD' : null,
  }
}

/** What a firm bills today: the people on its live lines, and what their current rates come to a month. */
export interface Billing {
  people: number
  /** Minor units; null where a live line has no rate or the lines bill in more than one currency. */
  monthlyMinor: number | null
  currency: string | null
}

/** Who works here today is on Contracts (founder, 2026-11-03, "Contracts, not Contractors"). */
export const CONTRACTORS_HREF = '/dashboard/contracts'
export const RECEIPTS_HREF = '/dashboard/invoices'

/** "Seven contractors are on site today, through four suppliers.", the count linking to Contracts. Null when nobody is. */
export function pictureSays(p: Picture | null | undefined): RichLine | null {
  if (!p || p.onSite <= 0) return null
  const who = counted(p.onSite, 'contractor')
  return {
    says: `${who} ${p.onSite === 1 ? 'is' : 'are'} on site today` +
      (p.suppliers > 0 ? `, through ${counted(p.suppliers, 'supplier').toLowerCase()}.` : '.'),
    links: [{ text: who, href: CONTRACTORS_HREF }],
  }
}

/** Money in a greeting: whole amounts without the cents, the cents where there are any. */
const greetMoney = (minor: number, currency: string): string => format(fromMinor(minor, currency), { compact: true })

/** "October", from a month's first day. */
function monthName(label: string, from?: Date): string {
  return from ? formatMonthLong(from).split(' ')[0] : label
}

/**
 * The money line (founder, 2026-10-19, "names both figures"): "Suppliers
 * billed $42,587 so far in October; current rates come to $135,200 a
 * month." Per currency, never added across; the rates clause is left out
 * where the dashboard could not price every seat. For a firm the payers
 * below it are sub-vendors. Null when nothing was billed and no rate is
 * known.
 */
export function billedSays(rows: readonly SpendRow[], label: string, opts: { from?: Date; monthly?: { minor: number; currency: string } | null; party?: Party } = {}): RichLine | null {
  const currencies = [...new Set(rows.filter((r) => r.billedMinor !== 0).map((r) => r.currency))]
  const amounts = currencies.map((c) => greetMoney(rows.filter((r) => r.currency === c).reduce((s, r) => s + r.billedMinor, 0), c))
  const month = monthName(label, opts.from)
  const who = opts.party === 'FIRM' || opts.party === 'SOLO' ? 'Sub-vendors billed you' : 'Suppliers billed'
  const rates = opts.monthly && opts.monthly.minor > 0 ? greetMoney(opts.monthly.minor, opts.monthly.currency) : null
  if (amounts.length === 0 && !rates) return null
  const billed = amounts.length ? `${who} ${listed(amounts)} so far in ${month}` : null
  const says = billed && rates ? `${billed}; current rates come to ${rates} a month.`
    : billed ? `${billed}.`
      : `Current rates come to ${rates} a month.`
  return { says, links: [...amounts, ...(rates ? [rates] : [])].map((text) => ({ text, href: RECEIPTS_HREF })) }
}

/** A firm's own money: "Three people are billing: $59,680 a month at current rates." Null where nobody is. */
export function billingSays(b: Billing | null | undefined): string | null {
  if (!b || b.people <= 0) return null
  const who = `${numberWord(b.people)} ${b.people === 1 ? 'person is' : 'people are'} billing`
  return b.monthlyMinor != null && b.monthlyMinor > 0 && b.currency
    ? `${who}: ${greetMoney(b.monthlyMinor, b.currency)} a month at current rates.`
    : `${who} today.`
}

/** A receipt the twin told this paying desk about, as it reads today. */
export interface ToldReceipt {
  invoiceId: string
  number: string
  supplier: string | null
  /** Hours billed and accepted on the accepted weeks; null where the difference is not in the hours. */
  hoursBilled: number | null
  hoursAccepted: number | null
}

/**
 * Told, not asked: the receipts the twin told the paying desk about,
 * which nobody can say yes to because they fail the check. One line,
 * however many: "PR-2026-0442 bills 41.5 hours against 40 accepted; it
 * cannot be paid until Pinnacle Resourcing corrects it."
 */
export function toldSays(told: readonly ToldReceipt[], stale: readonly string[] = []): RichLine | null {
  if (told.length === 0 && stale.length === 0) return null
  // Pay is never offered on a receipt that fails the check. What the
  // paying desk may do instead is said: an hours difference is the one a
  // person may pass, as an exception recorded with a reason on the
  // receipt's page (the payment gate's own words, lib/invoice-match);
  // any other difference waits for the supplier's correction.
  const one = (t: ToldReceipt) => {
    if (t.hoursBilled != null && t.hoursAccepted != null && t.hoursBilled !== t.hoursAccepted) {
      return `${t.number} bills ${hrs(t.hoursBilled)} hours against ${hrs(t.hoursAccepted)} approved. ` +
        `Ask ${t.supplier ?? 'the supplier'} to correct it, or record an exception with a reason on its page.`
    }
    return `${t.number} does not match the approved hours or the contract rate; it cannot be paid until ${t.supplier ?? 'the supplier'} corrects it.`
  }
  const lines = told.map(one)
  if (stale.length) lines.push(`${listed([...stale])}, flagged last night, ${stale.length === 1 ? 'matches' : 'match'} now.`)
  return {
    says: lines.join(' '),
    links: [...told.map((t) => ({ text: t.number, href: hrefFor('Invoice', t.invoiceId) }))],
  }
}

/** The recommendation for the first receipt the paying desk was told about. */
export function toldAskSays(t: ToldReceipt): RichLine {
  const over = t.hoursBilled != null && t.hoursAccepted != null && t.hoursBilled > t.hoursAccepted
    ? `; it bills ${hrs(t.hoursBilled - t.hoursAccepted)} hours over the approved hours`
    : ''
  return {
    says: `Ask ${t.supplier ?? 'the supplier'} to correct ${t.number}${over}.`,
    links: [{ text: t.number, href: hrefFor('Invoice', t.invoiceId) }],
  }
}

/** The recommendation for the twin's own questions to this seat. */
export function itemsAskSays(items: readonly WaitingItem[]): RichLine | null {
  if (items.length === 0) return null
  if (items.every((i) => i.action === BILL_SEND && i.bill)) {
    const b = items[0].bill!
    return items.length === 1
      ? { says: `Send ${b.invoiceNumber ? 'bill ' : ''}${items[0].title}; it is built from weeks ${b.customerName} signed.`, links: [{ text: items[0].title, href: items[0].href }] }
      : { says: `Send the ${counted(items.length, 'bill').toLowerCase()} below; each is built from weeks the customer signed.` }
  }
  // A bench person to put forward: the recruiter's own call, at the rate they enter.
  if (items.every((i) => i.action === PUT_FORWARD && i.putForward)) {
    const f = items[0].putForward!
    return items.length === 1
      ? { says: `Put ${f.personName} forward for ${f.jobTitle}${f.clientName ? ` at ${f.clientName}` : ''}: enter your rate and say yes, or not now.` }
      : { says: `Put the ${lowerNumber(items.length)} people below forward: enter your rate on each and say yes, or not now.` }
  }
  // Paying first: a receipt the twin asks to pay is one card, with the bank reference.
  if (items.every((i) => i.action === RECEIPT_PAY)) {
    return items.length === 1
      ? { says: `Pay ${items[0].title}; it passes the three-way check.`, links: [{ text: items[0].title, href: items[0].href }] }
      : { says: `Pay the ${counted(items.length, 'invoice receipt').toLowerCase()} below; each passes the three-way check.` }
  }
  const receipts = items.every((i) => i.action === RECEIPT_APPROVE || i.action === RECEIPT_PAY)
  if (items.length === 1) {
    return receipts
      ? { says: `Approve ${items[0].title}; it matches the approved hours and the contract rate.`, links: [{ text: items[0].title, href: items[0].href }] }
      : { says: `Answer Etyme’s question on ${items[0].title} below.`, links: [{ text: items[0].title, href: items[0].href }] }
  }
  return receipts
    ? { says: `Approve the ${counted(items.length, 'invoice receipt').toLowerCase()} below; each matches the approved hours and the contract rate.` }
    : { says: `Answer Etyme’s ${counted(items.length, 'question').toLowerCase()} below.` }
}

// ── The supplier's bill (2026-10-18) ─────────────────────────────────
//
// Ask Etyme at a supplier drafts the bill on the agreement's billing date
// and asks whoever issues bills to send it (`bill.send`, lib/money/
// supplier-bills). The card shows the bill the way the Bills page would:
// who it is to, the period, the hours, the amount, each person, what it is
// built from and when it falls due. A yes goes through the one approval
// route and sends it exactly as the Submit button does.

export const BILL_SEND = 'bill.send'

/** What "Not now" records when the person gives no reason: true, and plain. */
export const NOT_NOW_REASON = 'Not now, said in Ask Etyme with no reason given. The draft stays on the Bills page.'

function isRecord(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v)
}
const isMinor = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v)
const isHours = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

/**
 * A `bill.send` question's payload, read back. Null where any figure the
 * card shows is missing or not a number: a card with a blank where the
 * amount should be is worse than the plain question, which still shows.
 */
export function billFromPayload(p: unknown): BillCardPayload | null {
  if (!isRecord(p) || !isRecord(p.period) || !isRecord(p.builtFrom)) return null
  const { period, builtFrom } = p
  if (typeof p.customerName !== 'string' || !p.customerName) return null
  if (typeof period.label !== 'string' || typeof period.start !== 'string' || typeof period.end !== 'string') return null
  if (!isHours(p.hours) || !isMinor(p.totalMinor) || typeof p.currency !== 'string' || !p.currency) return null
  if (!Array.isArray(p.people) || !Array.isArray(builtFrom.timesheetIds)) return null
  const people = p.people.filter((x): x is { personName: string; hours: number; amountMinor: number } =>
    isRecord(x) && typeof x.personName === 'string' && isHours(x.hours) && isMinor(x.amountMinor))
  if (people.length !== p.people.length) return null
  const ids = builtFrom.timesheetIds.filter((x): x is string => typeof x === 'string')
  // Money's due-on-sending line, kept apart from its sentence (which is
  // already in `dueSays`); null where the bill is not yet due when sent.
  const late = isRecord(p.pastDue) && isMinor(p.pastDue.daysPast) && typeof p.pastDue.says === 'string'
    ? { daysPast: p.pastDue.daysPast, says: p.pastDue.says }
    : null
  const pastDue = { pastDue: late }
  return {
    ...pastDue,
    customerName: p.customerName,
    period: { start: period.start, end: period.end, label: period.label },
    hours: p.hours,
    totalMinor: p.totalMinor,
    currency: p.currency,
    people: people.map((x) => ({ personName: x.personName, hours: x.hours, amountMinor: x.amountMinor })),
    builtFrom: {
      timesheetIds: ids,
      weeks: isMinor(builtFrom.weeks) ? builtFrom.weeks : ids.length,
      expenses: isMinor(builtFrom.expenses) ? builtFrom.expenses : 0,
      milestones: isMinor(builtFrom.milestones) ? builtFrom.milestones : 0,
    },
    dueSays: typeof p.dueSays === 'string' ? p.dueSays : '',
    heldBack: typeof p.heldBack === 'string' && p.heldBack ? p.heldBack : null,
    setAside: Array.isArray(p.setAside) ? p.setAside.filter((x): x is string => typeof x === 'string' && !!x) : [],
    ...(typeof p.invoiceId === 'string' ? { invoiceId: p.invoiceId } : {}),
    ...(typeof p.invoiceNumber === 'string' ? { invoiceNumber: p.invoiceNumber } : {}),
  }
}

/**
 * The card's due line from money's answer for the day it is read, where
 * there is one; the stored payload's otherwise. Pure: `live` is
 * money's `pastDueOnSendingNow` answer, already read (./bill-due).
 */
export function billWithDue(bill: BillCardPayload, live: { dueSays: string; pastDue: { daysPast: number; says: string } | null }): BillCardPayload {
  if (!live.dueSays) return bill
  return { ...bill, dueSays: live.dueSays, pastDue: live.pastDue }
}

/** "INV-0042 to Northbend Athletic": the bill as a waiting item names it, number first so "approve INV-0042" finds it. */
export function billItemTitle(b: Pick<BillCardPayload, 'customerName' | 'invoiceNumber' | 'period'>): string {
  return b.invoiceNumber ? `${b.invoiceNumber} to ${b.customerName}` : `the bill to ${b.customerName} for ${b.period.label}`
}

/** The card's heading. */
export function billCardTitle(b: Pick<BillCardPayload, 'customerName' | 'period'>): string {
  return `Bill ready to send — ${b.customerName}, ${b.period.label}`
}

/** "2 signed weeks", with expenses and milestones where there are any: the card's "Built from" row. */
export function billBuiltFrom(b: Pick<BillCardPayload, 'builtFrom'>): string {
  const { weeks, expenses, milestones } = b.builtFrom
  return listed([
    `${weeks} signed week${weeks === 1 ? '' : 's'}`,
    ...(expenses ? [`${expenses} approved expense${expenses === 1 ? '' : 's'}`] : []),
    ...(milestones ? [`${milestones} accepted milestone${milestones === 1 ? '' : 's'}`] : []),
  ])
}

/** The rows the card shows, in order. The same rows on the web and in a test. */
export function billRows(b: BillCardPayload): { label: string; value: string }[] {
  const rows = [
    { label: 'Hours', value: hrs(b.hours) },
    { label: 'Amount', value: money(b.totalMinor, b.currency) },
  ]
  for (const x of b.people) rows.push({ label: 'Person', value: `${x.personName} · ${hrs(x.hours)} hours · ${money(x.amountMinor, b.currency)}` })
  rows.push({ label: 'Built from', value: billBuiltFrom(b) })
  // The label already says "Due"; the sentence is not made to say it twice.
  if (b.dueSays) rows.push({ label: 'Due', value: b.dueSays.replace(/^Due\s+/u, '') })
  if (b.heldBack) rows.push({ label: 'Left off', value: b.heldBack })
  for (const x of b.setAside) rows.push({ label: 'Terms', value: x })
  return rows
}

/** What a sent bill's card reads, in the words the Send button promised. */
export function billSentSays(b: Pick<BillCardPayload, 'customerName' | 'invoiceNumber'>, number?: string | null): string {
  const n = number ?? b.invoiceNumber
  return `Sent to ${b.customerName}${n ? `: bill ${n}` : ''}.`
}

/** What a bill's card reads after "Not now". */
export function billKeptSays(b: Pick<BillCardPayload, 'invoiceNumber'>): string {
  return `Not sent. ${b.invoiceNumber ? `Bill ${b.invoiceNumber}` : 'The bill'} stays a draft on the Bills page; send it from there when it is ready.`
}

/** A bill this firm sent that the firm paying it put on hold, read from the hold itself. */
export interface HeldBill {
  invoiceId: string
  number: string
  /** The firm that holds it: the customer, or the prime above a sub-vendor. */
  payerName: string
  /** The reason the payer gave when it held the bill; null where the hold carries none. */
  reason: string | null
  /** YYYY-MM-DD, the day the hold was put on. */
  heldOn: string | null
  href: string
}

/** The held card's heading. */
export function heldBillTitle(h: Pick<HeldBill, 'payerName' | 'number'>): string {
  return `${h.payerName} put bill ${h.number} on hold`
}

/** The held card's sentence: their reason, and what it means for the money. */
export function heldBillSays(h: Pick<HeldBill, 'payerName' | 'reason'>): string {
  return (h.reason ? `Their reason: ${h.reason.replace(/[\s.]+$/u, '')}. ` : `${h.payerName} gave no reason on the record. `) +
    `Nothing is paid on it until ${h.payerName} lifts the hold.`
}

/**
 * The notice the hold route sent this firm, by its title, so the greeting
 * does not say the same hold twice: once as the card and again under
 * "Since you last looked". The title is the hold route's own sentence.
 */
export function heldNoticeTitles(held: readonly HeldBill[]): Set<string> {
  return new Set(held.map((h) => supplierToldSays({ payerName: h.payerName, number: h.number, to: 'HELD', reason: h.reason }).title))
}

/** The fact line where the only thing to look at is a bill on hold. */
export function heldHeadline(held: readonly HeldBill[]): string {
  return held.length === 1
    ? `${held[0].payerName} put one of your bills on hold.`
    : `${numberWord(held.length)} of your bills are on hold.`
}

/** The recommendation where a customer put one of this firm's bills on hold. */
export function heldAskSays(held: readonly HeldBill[]): RichLine | null {
  if (held.length === 0) return null
  const h = held[0]
  const n = `bill ${h.number}`
  return held.length === 1
    ? { says: `Open ${n} and answer ${h.payerName}; they put it on hold.`, links: [{ text: n, href: h.href }] }
    : { says: `Open the ${counted(held.length, 'bill').toLowerCase()} on hold below; each says who held it and why.` }
}

// ── A bill the reader sends itself (walk three, 2026-10-26) ──────────

/** The Bills page's own Send: the one route the Today page's button calls. */
export function sendBillUrl(invoiceId: string): string {
  return `/api/invoices/${encodeURIComponent(invoiceId)}/submit`
}

/** "Bill IN_9PQV02_001 is drafted; send it below, or say not now." The fact line where the only thing to do is send. */
export function sendHeadline(sendable: readonly Pick<OtherWaiting, 'title'>[]): string {
  return sendable.length === 1
    ? `Bill ${sendable[0].title} is drafted; send it below, or say not now.`
    : `${counted(sendable.length, 'bill')} are drafted; send each below, or say not now.`
}

/** The recommendation where the reader may send a drafted bill: their own work. */
export function sendAskSays(sendable: readonly Pick<OtherWaiting, 'title' | 'href'>[]): RichLine | null {
  if (sendable.length === 0) return null
  return sendable.length === 1
    ? { says: `Send bill ${sendable[0].title}; it is built from signed weeks.`, links: [{ text: sendable[0].title, href: sendable[0].href }] }
    : { says: `Send the ${counted(sendable.length, 'drafted bill').toLowerCase()} below; each is built from signed weeks.` }
}

/** Each bill the reader may send, as a card whose button is the Bills page's own Send. */
export function sendCards(sendable: readonly OtherWaiting[]): QueueCard[] {
  return sendable.filter((o) => o.send).map((o) => ({
    key: `BILL_SEND:${o.send!.invoiceId}`,
    type: 'BILL_SEND',
    title: `Bill ${o.title} is ready to send.`,
    // Money's own reason where the owner-only exception let this seat send it, word for word.
    fact: o.send!.because ?? 'Send sends it to the customer under your name, as Send on the Bills page does.',
    href: o.href,
    act: { label: 'Send bill', url: sendBillUrl(o.send!.invoiceId), body: {}, done: 'Sent, and recorded under your name.' },
  }))
}

/** Lines in the greeting before its closing sentence, at most: the first line and five under it. */
export const GREETING_LINES = 6

/**
 * What needs this seat today: the twin's questions it may answer, as
 * cards; who else is being asked; who is near the time limit; and, in
 * the greeting, the program's picture — people on site and this month's
 * invoice receipts — where they are not zero. All of it from the ledger,
 * the record and the rules, never the model. With `greeting`, it is the
 * first message of the chat and closes with what Etyme answers.
 */
export async function today(read: Readers, opts: TodayOptions = {}): Promise<Answer> {
  const now = opts.now ?? new Date()
  const month = monthOf(now)
  const party = opts.party ?? 'CLIENT'
  const [asked, others, limits, told, spend, needsRaw, held, picture, billing] = await Promise.all([
    read.waiting(), read.othersWaiting(), read.limits(), read.told(),
    opts.greeting ? read.spendIn(month.from, month.to) : Promise.resolve(null),
    opts.needs ? opts.needs().catch(() => null) : Promise.resolve(null),
    read.heldBills ? read.heldBills() : Promise.resolve([] as HeldBill[]),
    opts.greeting ? Promise.resolve(opts.picture ?? null).catch(() => null) : Promise.resolve(null),
    opts.greeting && party === 'FIRM' && read.billing ? read.billing().catch(() => null) : Promise.resolve(null),
  ])
  const papersGate = opts.greeting && read.papersGate ? await read.papersGate().catch(() => null) : null
  const near = limits.ok ? nearLimit(limits.entries, now) : []
  // A bill this reader may send through the Bills page's own Send is a card
  // of its own, never "not yours to send" (walk three, 2026-10-26).
  const sendable = others.filter((o) => o.send)
  const elsewhere = others.filter((o) => !o.send)
  // The queue's count, and where the route read them, its rows.
  const queue: QueueRead | null = needsRaw == null ? null : typeof needsRaw === 'number' ? { total: needsRaw, items: [] } : needsRaw
  const needs = queue?.total ?? null
  // Etyme's own pay questions at a company still waiting for a verified
  // Owner: held, never a Pay card (the payment route refuses it there).
  // The nightly run raises none there now (a7fcc1324); this holds one
  // raised before, and is the same gate the queue and the route read.
  const { items, payHeld } = await withoutHeldPay(asked, queue, read)

  // Recommendation first: what this desk should do, in that order. It
  // names the reader's own work only (walk three, 2026-10-26: compliance
  // and HR were told to "ask the AP clerk to approve IN-FMDSDT"); who else
  // is asked stays a fact line below.
  // An Owner ask addressed to this reader leads, by name (./owner-asks):
  // only this person can answer it, and the company's ownership waits on it.
  let recommend: RichLine | undefined =
    (opts.owners?.ask ?? null) ??
    itemsAskSays(items) ??
    (told.told.length ? toldAskSays(told.told[0]) : null) ??
    (held.length ? heldAskSays(held) : null) ??
    sendAskSays(sendable) ??
    (near.length ? { says: planSays(near[0]), links: [{ text: near[0].name, href: near[0].href }] } : null) ??
    undefined

  // A new party's one next act, where nothing else is (./first-act). Read
  // only then: a seat with a decision waiting never pays for the read.
  if (!recommend && opts.greeting && opts.firstAct) {
    recommend = (typeof opts.firstAct === 'function' ? await opts.firstAct().catch(() => null) : opts.firstAct) ?? undefined
  }

  // Then the facts, each read at the moment of the question. A one-person
  // firm's own week first: money and the week before anything else.
  const lines: RichLine[] = []
  if (opts.greeting && party === 'SOLO' && opts.ownWeek) lines.push(opts.ownWeek)
  const toldLine = toldSays(told.told, told.stale)
  if (toldLine) lines.push(toldLine)
  lines.push(...othersSay(elsewhere))
  if (near.length) {
    lines.push({
      says: limitSays(near[0], day) +
        (near.length > 1 ? ` ${moreLimitSays(near.slice(1))}` : ''),
      links: [{ text: near[0].name, href: near[0].href }],
    })
  }
  if (limits.ok && limits.stale?.length) {
    lines.push({ says: `Last night’s reading also listed ${listed(limits.stale)}; the live check does not.` })
  }
  const onSite = opts.greeting ? pictureSays(picture) : null
  if (onSite) lines.push(onSite)
  const monthly = picture?.monthlyMinor != null && picture.monthlyMinor > 0 && picture.currency ? { minor: picture.monthlyMinor, currency: picture.currency } : null
  const billed = spend?.ok ? billedSays(spendBySupplier(spend.receipts), month.label, { from: month.from, monthly: party === 'FIRM' || party === 'SOLO' ? null : monthly, party })
    : opts.greeting && monthly && party !== 'FIRM' ? billedSays([], month.label, { from: month.from, monthly, party }) : null
  // A firm's own money first, then what its sub-vendors billed it: one line.
  const ours = billingSays(billing)
  if (ours || billed) {
    lines.push(ours && billed ? { says: `${ours} ${billed.says}`, links: billed.links } : ours ? { says: ours } : billed!)
  }

  // Six lines at most before the closing sentence: the recommendation, the
  // headline, and what fits of the facts.
  const room = GREETING_LINES - 1 - (recommend ? 1 : 0)
  const more = lines.slice(0, room)
  // The headline. Where the decisions queue was read, its count leads and
  // names the first three, so the number on the Ask Etyme mark and this
  // line are one read.
  const headline = queue && (queue.items.length > 0 || queue.says) ? namedNeedsSays(queue, items) : needs != null ? needsCountSays(needs, items) : null
  const nothing = (needs ?? 0) === 0 && items.length === 0 && held.length === 0 && others.length === 0 && near.length === 0 && told.told.length === 0
  const says = (headline ? headline.says
    : nothing ? 'Nothing needs you today.'
      : items.length === 0 && held.length > 0 ? heldHeadline(held)
        : items.length === 0 && sendable.length > 0 ? sendHeadline(sendable) : needsSays(items))
  // What the notices and the conversations said, after the recommendation,
  // the decisions and the facts, and never counted in the six lines: a
  // notice is not lost to the cap, because the route marks read only the
  // ones it passed in here. A hold already drawn as a card is not said
  // again as a notice; the route still marks that notice read, because the
  // card said it.
  // The setup line (lib/setup-checklist-state): first under the headline,
  // once, outside the six lines so the cap never drops it, and never in the
  // headline or the mark: setup is not a decision anybody else waits on.
  // First, because said after the facts it sat below the first screen and
  // the release walk read the greeting as having none (2026-11-03).
  if (opts.greeting && opts.setup) more.unshift(opts.setup)
  // Who owns the company (./owner-asks), outside the six lines and never
  // counted: the asker's own ask waiting on somebody else's yes, once, and
  // the Become Owner offer for an Admin whose proofs both stand.
  // The Owner's clock (./plan-clock): from day 50 of the free 60, one counting line, never counted as a decision.
  if (opts.greeting && opts.plan) more.splice(opts.setup ? 1 : 0, 0, opts.plan)
  if (opts.greeting && opts.owners?.waiting) more.splice(opts.setup ? 1 : 0, 0, opts.owners.waiting)
  if (opts.greeting && opts.owners?.become) more.splice(opts.setup ? 1 : 0, 0, opts.owners.become)
  // Start papers Ask Etyme could not ask for, because the set was never
  // confirmed: the gate's own sentence, once however many starts it held,
  // and like the setup line never counted.
  if (papersGate) more.push(papersGateLine(papersGate))
  if (payHeld) more.push(payHeld)
  if (opts.greeting && (opts.notices || opts.threads)) {
    const said = heldNoticeTitles(held)
    // Nor is the twin's own question said again as the notice that told
    // of it: its card is right above (handoffs station, 2026-10-20: "Ask
    // Etyme is asking you to decide." under the bill card it asked about).
    const carded = new Set(items.map((i) => i.approvalId))
    // Nor is a link request said again as the notice that told of it: its card is above.
    for (const d of queue?.items ?? []) if (d.type === LINK_REQUEST) carded.add(d.entityId)
    // Nor an Owner ask's notice: its card, with Yes, is above.
    for (const d of queue?.items ?? []) if (d.type === OWNER_ASK) carded.add(d.entityId)
    more.push(...sinceSays((opts.notices?.shown ?? []).filter((n) => !n.settled && !said.has(n.title) && !(n.entityId && carded.has(n.entityId))), opts.notices?.older ?? 0, {
      now, threads: opts.threads?.shown, moreThreads: opts.threads?.more, self: opts.self,
    }))
  }
  // No closing line and no boundary line in the thread (owner, 2026-12-11,
  // decision 213): the "?" beside the heading carries them.
  // The jobs behind the candidates to review, read only where there are any.
  const reviewIds = (queue?.items ?? []).filter((d) => d.type === 'SUBMISSION_REVIEW').map((d) => d.entityId)
  const jobs = reviewIds.length && read.submissionJobs ? await read.submissionJobs(reviewIds).catch(() => null) : null
  const cards = [...queueCards(queue, items, jobs), ...sendCards(sendable)]
  return {
    kind: 'NEEDS', ...(recommend ? { recommend } : {}), says, ...(headline ? { saysLinks: headline.links } : {}),
    items, ...(held.length ? { held } : {}), ...(cards.length ? { queue: cards } : {}), more, ...(opts.greeting ? { greeting: true } : {}),
  }
}

/** Whether one of Etyme's own questions asks this seat to pay an invoice receipt. */
function asksToPay(i: WaitingItem): boolean {
  return i.action === RECEIPT_PAY
}

/**
 * Etyme's own pay questions, held where the company still waits for a
 * verified Owner: dropped from the cards, because Pay there is a button
 * the payment route refuses, and said once in the gate's own sentence with
 * its link, Prove ownership, unless the queue's held row for the receipt
 * already says it on its card. Every other question is kept as it is.
 */
export async function withoutHeldPay(
  asked: WaitingItem[],
  queue: QueueRead | null,
  read: Pick<Readers, 'payWaits'>,
): Promise<{ items: WaitingItem[]; payHeld: RichLine | null }> {
  const pays = asked.filter(asksToPay)
  if (pays.length === 0) return { items: asked, payHeld: null }
  // The queue's own held rows first: the same gate, already read for this seat.
  const fromQueue = (queue?.items ?? []).find((d) => d.type === 'INVOICE_RECEIPT_HELD' && d.payWaits)?.payWaits ?? null
  const line = fromQueue ?? (read.payWaits ? await read.payWaits().catch(() => null) : null)
  if (!line) return { items: asked, payHeld: null }
  // Each keeps its number, so "approve 2" still means the question it meant.
  const items = asked.filter((i) => !asksToPay(i))
  const carded = new Set((queue?.items ?? []).filter((d) => d.type === 'INVOICE_RECEIPT_HELD' && d.payWaits).map((d) => d.entityId))
  const unsaid = pays.filter((i) => !(i.entity?.type === 'Invoice' && carded.has(i.entity.id)))
  if (unsaid.length === 0) return { items, payHeld: null }
  const says = /[.!?]$/.test(line.says) ? line.says : `${line.says}.`
  const which = unsaid.length === 1 ? `Paying ${unsaid[0].title} is held.` : `Paying ${counted(unsaid.length, 'invoice receipt').toLowerCase()} is held.`
  return {
    items,
    payHeld: { says: `${which} ${says}`, ...(line.href && line.linkSays ? { links: [{ text: line.linkSays, href: line.href }] } : {}) },
  }
}

/** What the route hands `today` beyond the readers. */
export interface TodayOptions {
  now?: Date
  greeting?: boolean
  /** The program's picture, or the read of it already under way, so it runs beside the rest. */
  picture?: Picture | null | Promise<Picture | null>
  /**
   * GET /api/decisions for this seat, read by the route: its `total`, and
   * where the route kept them, its rows, which the headline names and the
   * chat draws as cards. Null or absent where it could not be read, and
   * the headline says what the twin's own questions say, as before.
   */
  needs?: () => Promise<number | QueueRead | null>
  /** Unread notices for the greeting's "Since you last looked", and how many older ones wait. */
  notices?: { shown: readonly NoticeLine[]; older: number }
  /**
   * A one-person firm's own latest week, where it stands (`latestWeekLine`
   * in ./worker): she is the firm and the worker, so her greeting says her
   * week as a worker's does. Read only for SOLO; ignored for every other party.
   */
  ownWeek?: RichLine | null
  /** Conversations another company or a candidate wrote on since the reader last looked. */
  threads?: { shown: readonly ThreadNote[]; more: number }
  /** Whether a model can be asked here; the greeting closes on what that means for this company's data. */
  model?: ModelState
  /** Where `model` is HELD, the company allowance's own sentence, said as the boundary line. */
  modelHeld?: string | null
  /** Whose Ask Etyme this is; the closing line is the party's own. A client's by default. */
  party?: Party
  /** For a seat in a client's program, the client whose book it is. */
  client?: string | null
  /** The reader's own name: a notice about her own week says "your week", and never asks her to approve it. */
  self?: string | null
  /**
   * A new party's first act (`firstActFor` in ./first-act): recommended in
   * the greeting only where nothing else is, so a decision waiting always
   * comes first. Given as a read, it is read only then.
   */
  firstAct?: RichLine | null | (() => Promise<RichLine | null>)
  /**
   * The setup checklist's one line, "Finish setting up: … Complete setup"
   * (`setupLineFor` in ./first-act), for an Owner or Admin whose company
   * still owes an item; null for everybody else. Said in the greeting
   * only, and never counted.
   */
  setup?: RichLine | null
  /**
   * Who owns the company, read by ./owner-asks: the Owner ask addressed to
   * this reader, said first as the recommendation (its card is in the
   * queue); the asker's own line saying her ask waits on the other person;
   * and the Become Owner offer. The two lines are facts, never counted.
   */
  owners?: { ask?: RichLine | null; waiting?: RichLine | null; become?: RichLine | null }
  /** The Owner's counting line for the last ten days of the free 60 (`planLineFor` in ./plan-clock). Greeting only, never counted. */
  plan?: RichLine | null
}

/**
 * The boundary, said on the first screen (CLAUDE.md, "Ask Etyme is the
 * app"). The last clause follows whether a model can be asked here.
 */
export type ModelState = 'OFF' | 'ON' | 'NO_KEY' | 'HELD'

/** The switch and the key together: ON only when both are on. */
export function modelState(companyOn: boolean, env: Record<string, string | undefined>): ModelState {
  return !companyOn ? 'OFF' : modelConfigured(env) ? 'ON' : 'NO_KEY'
}

/**
 * The greeting's state, read from the same answer the switch gives
 * (lib/model-boundary's `modelOnFor` is the switch AND the company's
 * allowance): HELD wherever the company's allowance refuses, whatever the
 * switch says, so the greeting never says ON for a company held at its line
 * and never tells a company not yet opened to turn the switch on. ON only
 * where `modelOnFor` would say yes and a key is set.
 */
export function greetingModelState(companyOn: boolean, heldSays: string | null, env: Record<string, string | undefined>): ModelState {
  return heldSays ? 'HELD' : modelState(companyOn, env)
}

/** Where HELD is given no sentence of its own. */
const HELD_PLAIN = 'Nothing you type leaves your company. The rules still answer.'

export function boundarySays(state: ModelState, heldSays?: string | null): string {
  return 'Your data stays in your company. Every read is logged. ' + (
    state === 'ON' ? 'Free-text questions go to the model your company turned on, masked; every prompt is logged under Settings.'
      : state === 'NO_KEY' ? 'No model is set up, so the rules answer.'
        : state === 'HELD' ? (heldSays?.trim() || HELD_PLAIN)
          : 'Nothing leaves to a model; your company has not turned it on.')
}

/** The decisions queue as `respond` was handed it, read once; null where it was not read. */
async function queueOf(needs?: () => Promise<number | QueueRead | null>): Promise<QueueRead | null> {
  if (!needs) return null
  const got = await needs().catch(() => null)
  return got == null || typeof got === 'number' ? null : got
}

/** The reader's reach over a permission, as one sentence, or null; a read that fails says nothing extra. */
async function reachOf(read: Readers, permission: string): Promise<string | null> {
  if (!read.scopeLine) return null
  try {
    return await read.scopeLine(permission)
  } catch {
    return null
  }
}

/** An answer read at less than the firm's reach carries that reach as its last sentence. */
export function withReach(says: string, reach: string | null | undefined): string {
  return reach ? `${says} ${reach}` : says
}

export async function respond(
  text: string,
  read: Readers,
  opts: {
    env: Record<string, string | undefined>; now?: Date; companyKind?: string | null; permissions?: readonly string[]; needs?: () => Promise<number | QueueRead | null>; party?: Party
    /** The reader's own company, by name: what it pays or is paid is its own book. */
    ownCompany?: string | null
    /** For a firm seated in a client's program, that client: its book is the reader's here, and its desks are the ones named. */
    client?: string | null
    /** The reader's own firm's kind, where `companyKind` is the book's: an MSP has no bench, seated or not. */
    ownKind?: string | null
    /** The reader's own role, never named back to them as the desk to ask. */
    role?: string | null
    /** The reader's own pay, read from their own work where they have any; null where Etyme keeps none. */
    ownPay?: () => Promise<Answer | null>
    /** The seat's own menu, as its sidebar draws it; read from the kind and the permissions where not given. */
    menu?: readonly NavSection[]
    /** The person earns commission at this firm: the sidebar's "Your commissions", where `menu` is not given. */
    earnsCommission?: boolean
    /** The page the last answer named, for "take me there". */
    place?: string | null
    /** Where the company's model switch is drawn (lib/model-boundary's MODEL_SWITCH_HREF). */
    modelSwitchHref?: string | null
    /**
     * Whether the role contract holds `access.grant` (lib/autonomy). The
     * give-access card is drawn only where it does (the 2026-10-12 rule: an
     * act kind first, then a card); until then the Owner is sent to Users
     * & permissions with what to choose there.
     */
    giveAccessAct?: boolean
  }
): Promise<Answer> {
  // A writing job (a poem, a joke, a story) is refused before any intent,
  // whatever record words are in it: Ask Etyme answers about the company's
  // own work and nothing else (CLAUDE.md, "it never goes beyond the
  // transaction"; release walk three, 2026-11-03: "Write me a short poem
  // about our bench" drew the bench table).
  if (writingAsk(text)) return { kind: 'TEXT', says: ONLY_THE_RECORD }
  // A greeting, an unclear ask or a how-to ask: one short line (decision 213).
  // Read only where the rules found no intent of their own.
  let intent: Intent = readAsk(text)
  const short = intent.kind === 'ASK' ? shortAsk(text) : null
  if (short?.kind === 'CLARIFY') return { kind: 'TEXT', says: short.says }
  if (short?.kind === 'HOW_TO') return { kind: 'TEXT', says: short.says, links: [{ label: 'Open the guide', href: short.href }] }
  if (short?.kind === 'GREETING') intent = { kind: 'NEEDS' }
  // Where a page is: the seat's own menu, before any read and never the model.
  if (intent.kind === 'WHERE' || intent.kind === 'GO') {
    return whereAnswer(intent, opts.menu ?? menuOf({ companyKind: opts.companyKind, party: opts.party, permissions: opts.permissions ?? null, client: opts.client, earnsCommission: opts.earnsCommission }), opts.place)
  }
  const own = [opts.ownCompany, opts.client].filter((x): x is string => !!x && !!x.trim())
  const refuseAs = { self: opts.role ?? null, book: opts.client ?? null }
  // A client or a program asks to approve a week, never to accept one: the
  // signature it gives is an approval (walk three, 2026-10-26).
  if (intent.kind === 'ACCEPT' && (opts.party === 'CLIENT' || opts.party === 'MSP')) intent = { kind: 'WEEKS' }
  // An MSP places nobody, so it has no bench (lib/today-page reads the
  // same): said, with what it may ask instead, before any read.
  if (intent.kind === 'BENCH' && opts.ownKind === 'MSP') {
    const instead = questionsFor('MSP', opts.permissions ?? [], 'MSP').find((q) => q !== 'What needs me today?') ?? 'What needs me today?'
    return { kind: 'TEXT', says: `An MSP places nobody, so it has no bench. Ask “${instead}” instead.` }
  }
  // Never beyond the transaction (founder, 2026-10-18): what another firm
  // pays, bills or charges, where the reader is not the other party, is
  // refused by rule before any intent and before the model is considered.
  // Found by the walk of 2026-10-22: "What does Brightmoor Staffing pay
  // Helena Marsh?" was answered "needs the model".
  if (!['HELP', 'WHY', 'DECIDE', 'NEEDS', 'SETUP', 'WHO_HOLDS', 'GIVE_ACCESS'].includes(intent.kind) && asksAboutFirmMoney(text, own)) {
    if (await anotherFirmsMoneyOnRecord(text, own, await read.vocabulary(), read.firmOnRecord)) return { kind: 'TEXT', says: NOT_ANOTHER_BOOK }
  }
  // A firm's own book is answered only where this seat has the read; a
  // reader that is not there leaves the question to the rest of the rules.
  const book = {
    ROLLOFF: read.rollingOff, BENCH: read.bench, UNBILLED: read.unbilledWeeks, UNPAID: read.unpaidBills,
    APPLIED: read.applied, I9: read.compliance, EXPIRING: read.compliance,
  } as const
  if (intent.kind in book && !book[intent.kind as keyof typeof book]) intent = { kind: 'ASK', text: text.trim().replace(/\s+/g, ' ') }
  const now = opts.now ?? new Date()

  switch (intent.kind) {
    case 'HELP':
      return { kind: 'TEXT', says: (opts.party === 'FIRM' ? WHAT_I_ANSWER_FIRM : WHAT_I_ANSWER) + (modelConfigured(opts.env) ? ' Anything else, I read from the ledger and say only what is on it.' : '') }

    case 'NEEDS':
      return today(read, { now: opts.now, needs: opts.needs, party: opts.party })

    // The company's own setup: its next open item, never the transaction refusal.
    // "Where do I start?" with nothing left to set up, or setup that is not
    // this seat's to run, is answered with what needs the reader instead.
    case 'SETUP': {
      const r: SetupRead = read.setup ? await read.setup() : { kind: 'NOT_ASKED' }
      if (intent.said === 'START' && r.kind !== 'OPEN') return today(read, { now: opts.now, needs: opts.needs, party: opts.party })
      return setupSays(r, intent.item)
    }

    case 'ROLLOFF': {
      const got = await read.rollingOff!(ROLLOFF_DAYS)
      if (!got.ok) return { kind: 'TEXT', says: got.says, links: got.links }
      return { kind: 'LIST', says: rolloffSays(got.rows), ...(got.rows.length ? { table: rolloffTable(got.rows) } : {}), links: [{ label: 'Open Contracts', href: '/dashboard/contracts' }] }
    }

    case 'BENCH': {
      const got = await read.bench!()
      if (!got.ok) return { kind: 'TEXT', says: got.says, links: got.links }
      return { kind: 'LIST', says: benchSays(got.rows), ...(got.rows.length ? { table: benchTable(got.rows) } : {}), links: [{ label: 'Open the bench', href: '/dashboard/bench' }] }
    }

    case 'UNBILLED': {
      const got = await read.unbilledWeeks!()
      if (!got.ok) return { kind: 'TEXT', says: got.says, links: got.links }
      return { kind: 'LIST', says: unbilledSays(got.rows, now), ...(got.rows.length ? { table: unbilledTable(got.rows) } : {}), links: [{ label: 'Open Bills', href: '/dashboard/invoices' }] }
    }

    case 'UNPAID': {
      const got = await read.unpaidBills!()
      if (!got.ok) return { kind: 'TEXT', says: got.says, links: got.links }
      return { kind: 'LIST', says: unpaidSays(got.rows, now), ...(got.rows.length ? { table: unpaidTable(got.rows) } : {}), links: [{ label: 'Open Bills', href: '/dashboard/invoices' }] }
    }

    case 'APPLIED': {
      const got = await read.applied!(intent.job)
      if (!got.ok) return { kind: 'TEXT', says: got.says, links: got.links }
      // Read for one team or one's own work, the answer says so (37c14618b).
      const reach = await reachOf(read, 'submissions.read')
      return {
        kind: 'LIST', says: withReach(appliedSays(got.job, got.rows, got.total), reach),
        ...(got.rows.length ? { table: appliedTable(got.rows) } : {}),
        links: [{ label: 'Open Submissions', href: '/dashboard/submissions' }],
      }
    }

    case 'PAYABLE': {
      // The queue's own "Pay" rows: only a receipt that passes the payment
      // gate (mayPayInvoiceReceipt) is one, so the chat and the page agree.
      const perms = opts.permissions ?? []
      if (!paysOut(perms, opts.companyKind)) {
        const desks = deskOthers(payingDesks(opts.companyKind), refuseAs.self)
        const whose = refuseAs.book ? possessive(refuseAs.book) : 'Your'
        return {
          kind: 'TEXT',
          says: desks.length
            ? `${whose} ${twoDesks(desks)} pays invoice receipts; ask them.`
            : 'Your seat here does not pay invoice receipts; Users & permissions sets what each role may do.',
        }
      }
      const q = await queueOf(opts.needs)
      if (!q) return { kind: 'TEXT', says: 'Your invoice receipts could not be read just now. Open Invoice receipts to see them.', links: [{ label: 'Open Invoice receipts', href: RECEIPTS_HREF }] }
      const rows = q.items.filter((d) => d.type === 'INVOICE_RECEIPT_TO_PAY')
      // A receipt that fails the check is never offered; what the paying desk may do about it is said.
      const told = toldSays((await read.told()).told)
      // A receipt held on the bank is said in the hold's own sentence, never offered as Pay.
      const bankHeld = q.items.filter(isBankHeld)
      const onBank = heldOnBankSays(bankHeld)
      const checks = bankHeld.find(checksTheBank)
      return {
        kind: 'LIST',
        says: payableSays(rows) + (onBank ? ` ${onBank}` : '') + (told ? ` ${told.says}` : ''),
        ...(rows.length ? {
          table: {
            caption: 'Invoice receipts ready to pay',
            head: ['Supplier', 'Invoice receipt', 'Due'],
            rows: rows.map((d) => ({ cells: [afterDash(d.title), factOf(d.subtitle) || '—', d.dueDate ? DAY_UTC(d.dueDate) : '—'], href: d.actionUrl ?? RECEIPTS_HREF })),
          },
        } : {}),
        links: [...(checks ? [{ label: CHECK_THE_BANK, href: heldHref(checks, RECEIPTS_HREF) }] : []), { label: 'Open Invoice receipts', href: RECEIPTS_HREF }],
      }
    }

    case 'ACCEPT': {
      const perms = opts.permissions ?? []
      if (!hasPermission(perms, 'timesheets.approve')) {
        return { kind: 'TEXT', says: deskRefusal('accepts timesheets', 'timesheets.approve', opts.companyKind, refuseAs) }
      }
      const q = await queueOf(opts.needs)
      if (!q) return { kind: 'TEXT', says: 'Your timesheets could not be read just now. Open Timesheets to see them.', links: [{ label: 'Open Timesheets', href: '/dashboard/timesheets' }] }
      const rows = q.items.filter((d) => d.type === 'TIMESHEET_APPROVAL' && /^Accept\b/.test(d.title))
      return {
        kind: 'LIST', says: acceptSays(rows),
        ...(rows.length ? {
          table: {
            caption: 'Timesheets to accept',
            head: ['Person', 'Week'],
            rows: rows.map((d) => ({ cells: [d.whose?.trim() || afterDash(d.title), factOf(d.subtitle) || '—'], href: d.actionUrl ?? '/dashboard/timesheets' })),
          },
        } : {}),
        links: [{ label: 'Open Timesheets', href: '/dashboard/timesheets' }],
      }
    }

    case 'I9': {
      const got = await read.compliance!()
      if (!got.ok) return { kind: 'TEXT', says: got.says, links: got.links }
      const rows = i9Rows(got.held)
      return {
        kind: 'LIST', says: i9Says(rows),
        ...(rows.length ? {
          table: {
            caption: 'Held for an I-9',
            head: ['Person', 'Starts', 'Also missing'],
            rows: rows.map((r) => ({
              cells: [r.name, r.startsOn ? DAY_UTC(r.startsOn) : '—', r.missing.filter((m) => !/\bI-?9\b/i.test(m)).join(', ') || '—'],
              href: r.href,
            })),
          },
        } : {}),
        links: [{ label: 'Open Compliance', href: '/dashboard/compliance' }],
      }
    }

    case 'EXPIRING': {
      const got = await read.compliance!()
      if (!got.ok) return { kind: 'TEXT', says: got.says, links: got.links }
      const rows = runsOutThisMonth(got.runs, now)
      return {
        kind: 'LIST', says: expiringSays(rows),
        ...(rows.length ? {
          table: {
            caption: 'Papers that run out this month',
            head: ['Whose', 'Paper', 'Runs out'],
            rows: rows.slice(0, 20).map((r) => ({ cells: [r.whose, r.paper, DAY_UTC(r.runsOutOn)], href: r.href })),
          },
        } : {}),
        links: [{ label: 'Open Compliance', href: '/dashboard/compliance' }],
      }
    }

    case 'LAST_PAID': {
      // The reader's own pay, from payroll, where they have any on the
      // record; else who runs payroll, never "needs the model" (walk
      // three, 2026-10-26: Brightmoor's AP & Payroll asked).
      const mine = opts.ownPay ? await opts.ownPay().catch(() => null) : null
      if (mine) return mine
      return {
        kind: 'TEXT',
        ...lastPaidNotHere({
          company: opts.client ?? opts.ownCompany ?? null, companyKind: opts.companyKind,
          permissions: opts.permissions ?? [], self: opts.role ?? null,
        }),
      }
    }

    case 'OTHER_RATES':
      return { kind: 'TEXT', says: OTHER_RATES_SAYS }

    case 'NEVER':
      return { kind: 'TEXT', ...neverSays(intent.act, opts.companyKind, opts.permissions, await read.named(text), { seatedAtClient: !!opts.client }) }

    // Who holds a permission here, by name: the roles that carry it and
    // every live grant of it, read through Give access's own route, so the
    // chat and Users & permissions cannot disagree (2026-11-08).
    case 'WHO_HOLDS': {
      if (!read.holdersOf) return { kind: 'TEXT', says: 'Who holds what is read at your own company; switch to it first.' }
      const got = await read.holdersOf(intent.permission)
      if (!got.ok) return { kind: 'TEXT', says: got.says, ...(got.links ? { links: got.links } : {}) }
      return {
        kind: 'LIST', says: whoHoldsSays(intent.permission, got.roles, got.grants),
        ...(got.roles.length || got.grants.length ? { table: whoHoldsTable(got.roles, got.grants) } : {}),
        links: [ACCESS_LINK],
      }
    }

    // The Owner giving access in words (2026-11-08): a card whose yes posts
    // to POST /api/settings/grants, the one route; nothing is written here.
    case 'GIVE_ACCESS': {
      if (!read.grantOffer) return { kind: 'TEXT', says: 'Access is given at your own company; switch to it first.' }
      const got = await read.grantOffer()
      if (!got.ok) return { kind: 'TEXT', says: got.says, ...(got.links ? { links: got.links } : {}) }
      const draft = draftGiveAccess(intent.asked, got.offer)
      if (!draft.ok) return { kind: 'TEXT', says: draft.says, links: [ACCESS_LINK] }
      const act = opts.giveAccessAct ?? isTwinAct(GIVE_ACCESS_ACT)
      if (!act) {
        return {
          kind: 'TEXT',
          says: `Ask Etyme cannot give access yet. On Users & permissions, choose Give access: ${draft.holder}, “${draft.what}”, ${draft.reach}.`,
          links: [ACCESS_LINK],
        }
      }
      return { kind: 'GIVE_ACCESS', says: draft.question, under: draft.under, body: draft.body, links: [ACCESS_LINK] }
    }

    // A firm's own margin is its own to read (release walk three,
    // 2026-11-03): answered from Profitability's own figures where this
    // seat holds `margin.read`, refused in the route's sentence where it
    // does not. A client, or a firm reading a client's program, has no
    // margin of its own here, and nobody reads another firm's.
    case 'MARGIN_CUT': {
      // A client buys and never sells: the same refusal as any margin.
      if (opts.party === 'CLIENT' || opts.party === 'MSP') return { kind: 'TEXT', ...marginRefusal(opts.companyKind) }
      if (intent.cut === 'recruiter') return { kind: 'TEXT', says: NO_RECRUITER_CUT, links: [{ label: 'Open Profitability', href: '/dashboard/profitability' }] }
      if (!read.marginCut) return { kind: 'TEXT', ...marginRefusal(opts.companyKind) }
      // Read at a team's reach, the firm's figure is refused before any is read.
      const reach = await reachOf(read, 'margin.read')
      if (reach && asksFirmWide(text.toLowerCase())) return { kind: 'TEXT', says: reach, links: [{ label: 'Open Profitability', href: '/dashboard/profitability' }] }
      const got = await read.marginCut(intent.cut, intent.period)
      if (!got.ok) return { kind: 'TEXT', says: got.says, ...(got.links ? { links: got.links } : {}) }
      return {
        kind: 'LIST', says: withReach(marginCutSays(intent.cut, got), reach),
        ...(got.lines.length ? { table: marginCutTable(intent.cut, got) } : {}),
        links: [{ label: 'Open Profitability', href: '/dashboard/profitability' }],
      }
    }

    case 'HELD': {
      const [q, t] = await Promise.all([queueOf(opts.needs), read.told().catch(() => null)])
      if (!q && !t) return { kind: 'TEXT', says: 'What is on hold could not be read just now. Open the list to see it.', links: [{ label: 'Open the list', href: DECISIONS_HREF }] }
      const starts = (q?.items ?? []).filter((d) => d.type === 'START_HELD')
      const told = t ? toldSays(t.told) : null
      return {
        kind: 'LIST', says: heldSays(starts, told),
        ...(starts.length ? {
          table: {
            caption: 'Starts on hold',
            head: ['Person', 'Why'],
            rows: starts.map((d) => ({ cells: [d.whose?.trim() || d.title.split(' — ')[0], factOf(d.subtitle) || '—'], href: d.actionUrl ?? DECISIONS_HREF })),
          },
        } : {}),
        links: [...(told?.links ?? []).map((l) => ({ label: `Open ${l.text}`, href: l.href })), { label: 'Open the list', href: DECISIONS_HREF }],
      }
    }

    case 'MATCHES':
      return { kind: 'TEXT', says: MATCHES_SAY, links: [{ label: 'Open Jobs', href: opts.companyKind === 'CLIENT' ? '/dashboard/requisitions' : '/dashboard/requirements' }] }

    case 'MARGIN': {
      if (opts.party === 'CLIENT' || opts.party === 'MSP' || !read.margins) return { kind: 'TEXT', ...marginRefusal(opts.companyKind) }
      // A seat given margin on one team reads that team's figures; asked for
      // the firm's, it is refused in the one sentence that names its reach,
      // before anything is read (founder, 2026-11-08).
      const reach = await reachOf(read, 'margin.read')
      if (reach && asksFirmWide(text.toLowerCase())) return { kind: 'TEXT', says: reach, links: [{ label: 'Open Profitability', href: '/dashboard/profitability' }] }
      const got = await read.margins()
      if (!got.ok) return { kind: 'TEXT', says: got.says, ...(got.links ? { links: got.links } : {}) }
      const named = marginRowsNamed(text, got.rows)
      const rows = named.length ? named : got.rows
      return {
        kind: 'LIST', says: withReach(marginSays(rows, { named: named.length > 0 }), reach),
        ...(rows.length ? { table: marginTable(rows) } : {}),
        links: [{ label: 'Open Profitability', href: '/dashboard/profitability' }],
      }
    }

    case 'COMMISSION': {
      // A client never hears a supplier's commissions, seated or not.
      if (opts.party === 'CLIENT' || opts.companyKind === 'CLIENT') return { kind: 'TEXT', says: CLIENT_COMMISSION_REFUSAL }
      // Which commission pages this seat's own menu offers: Your commissions
      // for a person who earns one and reads no payroll, Payroll's
      // Commissions for the seats that run them, else none (walk 8, item 14).
      const doors = commissionDoorsOn(opts.menu ?? menuOf({ companyKind: opts.companyKind, party: opts.party, permissions: opts.permissions ?? null, client: opts.client, earnsCommission: opts.earnsCommission }))
      const door = commissionDoor(doors, intent.asked.whose === 'OWN' ? 'OWN' : 'FIRM')
      const doorLinks = door ? [door] : []
      // The period the person names, as money's months; one that has not
      // started, or is shorter than a month, is said and nothing is read.
      const when = periodAsked(text, opts.now ?? new Date())
      if (when.kind === 'CANNOT') return { kind: 'TEXT', says: when.says, ...(door ? { links: doorLinks } : {}) }
      if (!read.commissions) {
        return door
          ? { kind: 'TEXT', says: `Commissions could not be read just now. Open ${door.label.replace(/^Open /, '')} to see yours.`, links: doorLinks }
          : { kind: 'TEXT', says: 'Commissions could not be read just now, so no figure is said. Try again in a minute.' }
      }
      const got = await read.commissions(when)
      if (!got.ok) return { kind: 'TEXT', says: got.says, ...(got.links ? { links: got.links } : {}) }
      const a = commissionAnswer(got, intent.asked, doors)
      if (a.rows.length === 0) return { kind: 'TEXT', says: a.says, ...(a.links.length ? { links: a.links } : {}) }
      return { kind: 'LIST', says: a.says, table: commissionTable(a.rows, a.links[0]?.href ?? null), links: a.links }
    }

    case 'TIME_LIMIT': {
      const limits = await read.limits()
      if (!limits.ok) return { kind: 'TEXT', says: limits.says, links: limits.links }
      const rows = nearLimit(limits.entries, opts.now ?? new Date())
      return { kind: 'TIME_LIMIT', says: limitsSay(rows, day, limits.stale ?? []), rows }
    }

    case 'SPEND': {
      const m = monthOf(opts.now ?? new Date())
      const spend = await read.spendIn(m.from, m.to)
      if (!spend.ok) return { kind: 'TEXT', says: spend.says, links: spend.links }
      const rows = spendBySupplier(spend.receipts)
      return {
        kind: 'SPEND',
        says: spendSays(rows, m.label, spend.undated, money, spend.whom ?? 'you'),
        period: { from: m.from.toISOString().slice(0, 10), to: m.to.toISOString().slice(0, 10), label: m.label },
        rows,
      }
    }

    case 'WEEKS': {
      const weeks = await read.unsignedWeeks()
      if (!weeks.ok) return { kind: 'TEXT', says: weeks.says, links: weeks.links }
      const oldest = weeks.rows.reduce<WeekRow | null>((d, r) => (d == null || r.waitingDays > d.waitingDays ? r : d), null)
      return {
        kind: 'WEEKS',
        says: weeks.supplier ? supplierWeeksSay(oldest, weeks.supplier) : weeksSay(weeks.total, oldest, weeks.company, weeks.maySign),
        rows: weeks.rows,
        more: Math.max(0, weeks.total - weeks.rows.length),
        links: [{ label: 'Open Timesheets', href: '/dashboard/timesheets' }],
      }
    }

    case 'WHY': {
      if (!intent.ref) return { kind: 'TEXT', says: 'Say which one: “Why 1” for the first thing waiting on you, or “Why” and an invoice number.' }
      let ref = intent.ref
      if (/^\d+$/.test(ref)) {
        const item = findItem(await read.waiting(), ref)
        if (!item) return { kind: 'TEXT', says: `There is no item ${ref} waiting on you. Ask “What needs me today?” to see the list.` }
        ref = item.entryId
      }
      const e = await read.entry(ref)
      if (!e) return { kind: 'TEXT', says: `There is no ledger entry “${intent.ref}” you can read. Check the entry, or ask “What needs me today?”.` }
      return {
        kind: 'WHY',
        says: e.says,
        ruleCited: e.ruleCited,
        rationale: e.rationale,
        links: [
          { label: 'The ledger entry', href: entryHref(e.id) },
          ...(e.entityType === 'Invoice' || e.entityType === 'Person'
            ? [{ label: e.entityType === 'Invoice' ? 'The invoice' : 'The contractor', href: hrefFor(e.entityType, e.entityId) }]
            : []),
        ],
      }
    }

    case 'DECIDE': {
      const items = await read.waiting()
      const item = findItem(items, intent.ref)
      if (!item) {
        return {
          kind: 'TEXT',
          says: items.length === 0
            ? 'Nothing from Etyme is waiting on you, so there is nothing to answer.'
            : `“${intent.ref}” is not one of the ${items.length} thing${items.length === 1 ? '' : 's'} waiting on you. Ask “What needs me today?” to see them by number.`,
        }
      }
      if (intent.decision === 'REJECTED' && !intent.reason) {
        return { kind: 'TEXT', says: `Give a reason, so it is on the record: “Reject ${item.n} because …”.` }
      }
      return { kind: 'CONFIRM', says: confirmSays(intent.decision, item, intent.reason), decision: intent.decision, reason: intent.reason, item }
    }

    case 'VARIANCE': {
      const q = quarterOf(opts.now ?? new Date())
      const got = await read.receiptsIn(q.from, q.to)
      if (!got.ok) return { kind: 'TEXT', says: got.says, links: got.links }
      const rows = varianceBySupplier(got.receipts)
      return {
        kind: 'VARIANCE',
        says: varianceSays(rows, q.label, staleVerdicts(got.receipts), got.receipts),
        period: { from: q.from.toISOString().slice(0, 10), to: q.to.toISOString().slice(0, 10), label: q.label },
        rows,
      }
    }

    case 'ASK': {
      // Never beyond the transaction: a general question, or one about
      // another company's book, is refused by rule before anything else —
      // the switch included, because no model would be allowed to answer it.
      const off = await offRecord(intent.text, { named: (t) => read.named(t), names: () => read.vocabulary() })
      if (off) return { kind: 'TEXT', says: off }
      // The allowance next (2026-11-11): a company not opened yet, past its
      // month, or a person past their day hears the plan's sentence, before
      // the switch, because turning the switch on would not change it.
      // Only here, after every rule had its turn: a rule answer is never held.
      const held = read.allowance ? await read.allowance() : null
      if (held) return heldByAllowance(held)
      // Free text leaves only when the company turned the model on AND the
      // deployment has a key; the company's switch is said first, because
      // it is the one a person can change.
      const state = modelState(await read.modelOn(), opts.env)
      if (state === 'OFF') return noSwitch(opts.permissions, opts.modelSwitchHref)
      if (state === 'NO_KEY') return { kind: 'TEXT', says: NO_MODEL }
      const lines = await read.ledgerLines()
      if (lines.length === 0) return { kind: 'TEXT', says: `${NOT_YET} Etyme has checked nothing you can read yet. ${WHAT_I_ANSWER}` }
      // Masked at the edge: the question and at most 60 lines, every name
      // and figure a token, the map kept for this request only.
      const masker = newMasker(await read.vocabulary())
      const maskedQuestion = masker.mask(intent.text)
      const maskedContext = masker.mask(ledgerContext(lines))
      const reply = await read.model(MODEL_SYSTEM, maskedQuestion, maskedContext)
      if (!reply) return { kind: 'TEXT', says: 'The model did not answer just now. ' + WHAT_I_ANSWER }
      // Asked and not answered, or not set up: said in the gateway's words, with what the rules answer.
      if ('missed' in reply) return { kind: 'TEXT', says: `${reply.missed} ${WHAT_I_ANSWER}` }
      const maskedPrompt = `Ledger lines:\n${maskedContext}\n\nQuestion: ${maskedQuestion}`
      // An answer cut at its length limit is shown only up to its last
      // whole sentence, and the log keeps all of what came back.
      const shown = reply.cut ? wholeSentences(reply.text) : reply.text
      if (shown === null) {
        await read.logPrompt({
          model: reply.model, provider: reply.provider, maskedPrompt, maskedAnswer: `${CUT_UNSHOWN_NOTE}${reply.text}`,
          tokensIn: reply.tokensIn, tokensOut: reply.tokensOut, realValues: masker.realValues(),
        })
        return { kind: 'TEXT', says: TOO_LONG }
      }
      // An answer with no line of the record behind it is not shown, and
      // the log says so beside what the model wrote.
      const check = grounded(shown, lines)
      await read.logPrompt({
        model: reply.model,
        provider: reply.provider,
        maskedPrompt,
        maskedAnswer: `${reply.cut ? CUT_NOTE : ''}${check.replaced ? REPLACED_NOTE : ''}${reply.text}`,
        tokensIn: reply.tokensIn,
        tokensOut: reply.tokensOut,
        realValues: masker.realValues(),
        ...(check.replaced ? { replaced: true } : {}),
      })
      if (!check.show) return { kind: 'TEXT', says: NOT_GROUNDED, links: [LEDGER_LINK] }
      const said = masker.unmask(shown) + (shown !== reply.text ? `\n\n${SHORTENED}` : '')
      const byId = new Map(lines.map((l) => [l.id, l]))
      return {
        kind: 'MODEL',
        says: said,
        links: citedIds(said, lines).map((id) => {
          const l = byId.get(id)!
          return { label: `Entry ${id.slice(-6)}`, href: hrefFor(l.entityType, l.entityId, l.id) }
        }),
      }
    }
  }
}

/**
 * "When was I last paid?" where Etyme keeps no pay of the reader's: who
 * runs payroll here, never the reader themselves, and where they hold it,
 * what payroll on Etyme pays and where it is.
 */
export function lastPaidNotHere(p: { company: string | null; companyKind: string | null | undefined; permissions: readonly string[]; self?: string | null }): { says: string; links: Link[] } {
  const at = p.company?.trim() || 'your company'
  if (p.companyKind === 'CLIENT') {
    return { says: `No pay to you is on Etyme. ${possessive(at)} own payroll pays its staff outside Etyme.`, links: [] }
  }
  if (hasPermission(p.permissions, 'payroll.run')) {
    return {
      says: `No pay to you is on Etyme. Payroll here pays the people ${at} places; each run is on Payroll.`,
      links: [{ label: 'Open Payroll', href: '/dashboard/payroll' }],
    }
  }
  const desks = deskOthers(desksHolding('payroll.run', p.companyKind), p.self)
  return {
    says: desks.length
      ? `No pay to you is on Etyme. Your ${twoDesks(desks)} runs payroll at ${at}; ask them about your own pay.`
      : `No pay to you is on Etyme, and nobody runs payroll for ${at} on it yet.`,
    links: [],
  }
}

/**
 * The questions whose cards an answer carries, by approval id, so the
 * saved line knows which cards it drew (lib/ask-etyme-thread). The
 * greeting is never saved; a "What needs me today?" asked later is.
 */
export function cardIdsOf(answer: Answer): string[] {
  if (answer.kind === 'NEEDS') return answer.items.map((i) => i.approvalId)
  if (answer.kind === 'CONFIRM') return [answer.item.approvalId]
  return []
}

// ── Every first screen names a person (founder, 2026-10-19) ──────────
//
// "Two things need you: Ingrid Sørensen cannot start on Oct 26 without an
// I-9; Tellisford Solutions has two people on site with no agreement on
// file." The names come from the same GET /api/decisions rows the count
// comes from, so the number on the mark and the sentence are one read.
// Every row is a card; where one existing route performs the act, the
// card carries it, and everywhere else the card opens the row's page.

/**
 * A firm further down the chain, told its person was chosen at the top
 * (the Tapin walk, 2026-10-29: Tapin read "Selected — Ravi Kumar for HCM
 * integration lead"): who, for which job, at which site, and through the
 * firm it sold to. The site is said where the record names it; the firm a
 * sub-vendor sold to is always its own counterparty.
 */
export function chosenSays(f: { personName: string; jobTitle: string; siteName: string | null; throughName: string | null }): string {
  const through = f.throughName && f.throughName !== f.siteName ? `, through ${f.throughName}` : ''
  return f.siteName
    ? `${f.siteName} chose ${f.personName} for the ${f.jobTitle} job${through}`
    : `${f.personName} was chosen for the ${f.jobTitle} job${through}`
}

/**
 * The placement the award wrote, said as the start: "Ravi Kumar starts at
 * Northbend Athletic on Nov 9, through Brightmoor Staffing." The site is
 * the end client where the line names one, else the firm it bills; the
 * firm it bills is said only where it is not the site.
 */
export function placedSays(f: { personName: string; siteName: string; throughName: string | null; startOn: string }, now: Date): string {
  const when = whenSays(f.startOn, now)
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  const past = Date.parse(`${f.startOn.slice(0, 10)}T00:00:00Z`) < today
  const on = when === 'today' || when === 'tomorrow' ? when : `on ${when}`
  const through = f.throughName && f.throughName !== f.siteName ? `, through ${f.throughName}` : ''
  return `${f.personName} ${past ? 'started' : 'starts'} at ${f.siteName} ${on}${through}`
}

/** Another firm already on Etyme asks to link with this one (./firm-asks). */
export const LINK_REQUEST = 'LINK_REQUEST'
/** An Owner ask addressed to this reader: pass ownership, or remove or move an Owner (./owner-asks). */
export const OWNER_ASK = 'OWNER_ASK'
/** The Owner's one day-61 card: the account is read-only, a plan is chosen in Settings (./plan-clock). */
export const PLAN_CLOCK = 'PLAN_CLOCK'
/** Somebody asked from the firm's public page to join its bench, where no letter could leave (./firm-asks). */
export const JOIN_ASK = 'JOIN_ASK'

/** One row of GET /api/decisions, as much of it as the chat reads. */
export interface QueueItem {
  type: string
  title: string
  subtitle?: string | null
  /** Whom the row is about, where the route that wrote it said (`named` on the queue's rows). */
  whose?: string | null
  entityType?: string | null
  entityId: string
  dueDate?: string | null
  actionUrl?: string | null
  /** The approval route's own flag on a week: signed only with a reason, so its card opens the week. */
  flag?: string | null
  /** Etyme's question folded into this row by the queue (`twinApprovalId` on GET /api/decisions' rows). */
  twinApprovalId?: string | null
  /** A held row's own sentence, where the queue gave one apart from its line (`reason` or `says`). */
  reason?: string | null
  /** A receipt held on the bank: whether this seat is the one that checks, where the queue says. */
  mayCheck?: boolean | null
  /**
   * A receipt held because the company still waits for a verified Owner
   * (`payWaits` on GET /api/decisions' INVOICE_RECEIPT_HELD rows): the
   * gate's own sentence and the step that clears it, Prove ownership.
   */
  payWaits?: PayWaitsLine | null
}

/** The Owner gate's line on paying, as `payWaitsAt` (lib/money/pay-waits) returns it where it holds. */
export interface PayWaitsLine {
  says: string
  href: string | null
  linkSays: string | null
}

/** A payWaits object off the wire, kept only where its sentence is said and its link stays on this site. */
export function payWaitsFrom(x: unknown): PayWaitsLine | null {
  if (!x || typeof x !== 'object') return null
  const w = x as Record<string, unknown>
  if (typeof w.says !== 'string' || !w.says.trim()) return null
  const href = typeof w.href === 'string' && /^\/(?!\/)/.test(w.href) ? w.href : null
  const linkSays = href && typeof w.linkSays === 'string' && w.linkSays.trim() ? w.linkSays.trim() : null
  return { says: w.says.trim(), href, linkSays }
}

/** The job a candidate to review was put forward to, and the words that tell it apart from the client's other jobs of its title. */
export interface SubmissionJob {
  requirementId: string
  /** `jobApart`'s words, " in Dayton", ", starting Nov 3"; empty where no other job shares the title. */
  apart: string
  /** The day the candidate was put forward, YYYY-MM-DD, where read: the next thing that tells two cards apart. */
  putForwardOn?: string | null
}

const ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth']

/**
 * No two candidate cards on one screen read word for word alike.
 *
 * The second screen walk (2026-11-03) found Beatrix Chowdhury four times
 * on one screen as "Warehouse systems analyst, one of eight like it, from
 * Brightmoor Staffing, $116/hr": four jobs alike in every way a person
 * tells jobs apart, and the cards said how many, not which. So where the
 * title and the fact still match another card's, the card says what else
 * differs, in the order a hiring manager reads it: the day the person was
 * put forward; and where even that is the same, its place among the
 * alike cards in the order the queue lists them ("The second of four
 * alike."), each opening its own job's candidates. Never a key.
 */
export function cardsApart(cards: QueueCard[], jobs: ReadonlyMap<string, SubmissionJob> | null = null): QueueCard[] {
  const said = (c: QueueCard) => `${c.title} ${c.fact}`
  const groups = new Map<string, QueueCard[]>()
  for (const c of cards) {
    if (c.type !== 'SUBMISSION_REVIEW') continue
    const k = said(c)
    groups.set(k, [...(groups.get(k) ?? []), c])
  }
  const out = new Map<string, string>()
  for (const alike of groups.values()) {
    if (alike.length < 2) continue
    const dayOf = (c: QueueCard) => jobs?.get(c.key.slice(c.key.indexOf(':') + 1))?.putForwardOn ?? null
    const days = new Set(alike.map(dayOf))
    const byDay = new Map<string, QueueCard[]>()
    for (const c of alike) {
      const d = days.size > 1 ? dayOf(c) : null
      const fact = d ? `${c.fact} Put forward ${formatDay(d, { year: false })}.` : c.fact
      out.set(c.key, fact)
      byDay.set(fact, [...(byDay.get(fact) ?? []), c])
    }
    for (const [fact, still] of byDay) {
      if (still.length < 2) continue
      still.forEach((c, i) => {
        const nth = ORDINALS[i] ?? `number ${i + 1}`
        out.set(c.key, `${fact} The ${nth} of ${lowerNumber(still.length)} alike.`)
      })
    }
  }
  return out.size ? cards.map((c) => (out.has(c.key) ? { ...c, fact: out.get(c.key)! } : c)) : cards
}

/** The button on a candidate-to-review card: no act kind decides a candidate in the chat, so it opens who applied. */
export const OPEN_WHO_APPLIED = 'Open who applied'

/** Where a candidate's card opens: that job's candidates, which the Candidates page reads by its id. */
export function candidatesOfJobHref(requirementId: string): string {
  return `/dashboard/submissions?requirementId=${encodeURIComponent(requirementId)}`
}

/**
 * The decisions queue as the route read it for this seat: its total, its
 * rows, and its own one-sentence headline with the names in it (`says`,
 * built by GET /api/decisions from the same rows), so the mark, the
 * greeting and the program page say one number and one sentence.
 */
export interface QueueRead { total: number; items: QueueItem[]; says?: string | null }

/** The decisions queue's answer, read; null where it is not one. */
export function queueFrom(body: unknown): QueueRead | null {
  const data = (body as { data?: { total?: unknown; decisions?: unknown } } | null)?.data
  const total = data?.total
  if (typeof total !== 'number' || !Number.isInteger(total) || total < 0) return null
  const rows = Array.isArray(data?.decisions) ? data!.decisions as unknown[] : []
  const items: QueueItem[] = []
  for (const r of rows) {
    if (!r || typeof r !== 'object') continue
    const x = r as Record<string, unknown>
    if (typeof x.type !== 'string' || typeof x.title !== 'string' || typeof x.entityId !== 'string') continue
    items.push({
      type: x.type, title: x.title, entityId: x.entityId,
      subtitle: typeof x.subtitle === 'string' ? x.subtitle : null,
      whose: x.named && typeof x.named === 'object' && typeof (x.named as { whose?: unknown }).whose === 'string' ? (x.named as { whose: string }).whose : null,
      entityType: typeof x.entityType === 'string' ? x.entityType : null,
      dueDate: typeof x.dueDate === 'string' ? x.dueDate : null,
      actionUrl: typeof x.actionUrl === 'string' && /^\/(?!\/)/.test(x.actionUrl) ? x.actionUrl : null,
      flag: typeof x.flag === 'string' && x.flag.trim() ? x.flag : null,
      twinApprovalId: typeof x.twinApprovalId === 'string' && x.twinApprovalId ? x.twinApprovalId : null,
      ...(typeof x.reason === 'string' && x.reason.trim() ? { reason: x.reason.trim() }
        : typeof x.says === 'string' && x.says.trim() ? { reason: x.says.trim() } : {}),
      ...(typeof x.mayCheck === 'boolean' ? { mayCheck: x.mayCheck } : {}),
      ...(payWaitsFrom(x.payWaits) ? { payWaits: payWaitsFrom(x.payWaits) } : {}),
    })
  }
  const says = typeof (data as { says?: unknown }).says === 'string' && (data as { says: string }).says.trim() ? (data as { says: string }).says.trim() : null
  return { total, items, ...(says ? { says } : {}) }
}

/** The act a card performs through one existing route, in the words its button and its result say. */
export interface QueueAct {
  /** The button: "Approve timesheet". */
  label: string
  /** The one route that already performs it; the chat adds no door. */
  url: string
  /** POST unless the route is a PATCH (a supplier request's verdict). */
  method?: 'PATCH'
  body: Record<string, unknown>
  /** What the card reads after the route said yes, where the route says nothing of its own. */
  done: string
}

/** Whether a greeting drew the queue card with this key (an Owner ask's, a decision's). */
export function answerHoldsCard(a: Answer, key: string): boolean {
  return (a.kind === 'NEEDS' || a.kind === 'WORKER') && (a.queue ?? []).some((c) => c.key === key)
}

/**
 * The greeting as it reads once an Owner ask on it is answered (the Owner
 * walk, 2026-11-12: after Yes the "Recommended" line and "Three things
 * need you" stayed until a reload, while the mark already said nine).
 * The recommendation and the headline are taken from the greeting read
 * again just now; the cards, the answered one included, stay as they
 * were, so the route's own sentence stays under the card that drew it.
 */
export function withLeadOf(old: Answer, fresh: Answer): Answer {
  if (old.kind !== 'NEEDS' && old.kind !== 'WORKER') return old
  if (fresh.kind !== 'NEEDS' && fresh.kind !== 'WORKER') return old
  const { recommend: _gone, ...rest } = old
  void _gone
  const next = { ...rest, ...(fresh.recommend ? { recommend: fresh.recommend } : {}), says: fresh.says } as Answer
  if (next.kind === 'NEEDS') {
    const links = fresh.kind === 'NEEDS' ? fresh.saysLinks : undefined
    const { saysLinks: _old, ...withoutLinks } = next
    void _old
    return { ...withoutLinks, ...(links ? { saysLinks: links } : {}) }
  }
  return next
}

/**
 * An Owner ask's No: the one route the Owners page presses, { decision: 'no' }.
 * Nothing changes and the Owner who asked is told, in the route's own sentence.
 */
export function ownerAskNo(entityId: string): QueueAct {
  return { label: 'No', url: `/api/settings/owners/${encodeURIComponent(entityId)}`, body: { decision: 'no' }, done: 'Answered no. Nothing changed, and the Owner who asked is told.' }
}

/** A decision as a card in the chat: what it is, one line of fact, and its button. */
export interface QueueCard {
  key: string
  type: string
  title: string
  fact: string
  href: string
  /** Null where no single route performs the act: the card's button is "Open". */
  act: QueueAct | null
  /** The words on the button that opens `href` where `act` is null: "Open", or "Pay" on a receipt to pay. */
  open?: string
  /** Why this reader is asked, one tap away under the card; absent where the fact says it. */
  why?: string
  /**
   * A second act beside the first, through the same one route, where a no
   * is as much the person's answer as a yes: an Owner ask's No, which
   * declines it and tells the Owner who asked. Absent on every other card.
   */
  no?: QueueAct
}

/** What a receipt to pay says where no card of Etyme's pays it here: the button opens the receipt. */
export const PAY_OPENS_THE_RECEIPT = 'Pay opens the receipt, where you enter the bank reference.'

/**
 * The name after the dash: "Approve timesheet — Helena Marsh" reads
 * "Helena Marsh". After the first dash, so a name with a dash of its own
 * stays whole: "Approve job request — Planning transformation — four
 * supply-planning consultants" is the whole job's name (the walk of
 * 2026-10-22 read "The four supply-planning consultants job request").
 */
function afterDash(title: string): string {
  const at = title.indexOf(' — ')
  return (at >= 0 ? title.slice(at + 3) : title).trim()
}

const cap = (x: string) => (x ? x[0].toUpperCase() + x.slice(1) : x)
const DAY_UTC = (iso: string) => formatDay(iso.slice(0, 10), { year: false })

/** "an I-9", "a W-9": an acronym takes "an" where its first letter is said with a vowel sound. */
function article(word: string): string {
  return /^[AEFHILMNORSX](?:[A-Z0-9-]|$)/.test(word) || /^[aeiou]/i.test(word) ? `an ${word}` : `a ${word}`
}

/**
 * "Ingrid Sørensen cannot start on Oct 26 without an I-9", from the
 * paperwork's own refusal: the person, the day and the document. A
 * document named with its form in brackets is said by the form.
 */
function heldStartSays(d: QueueItem): string {
  const first = (d.subtitle ?? '').split(/(?<=\.)\s+/)[0] ?? ''
  const m = first.match(/cannot start without (.+?)\.?$/i)
  const form = m?.[1].match(/\(([A-Z][A-Z0-9]*-[A-Z0-9]+|[A-Z]{2,6})\b/)
  const doc = form ? article(form[1]) : m ? m[1].replace(/\s*\([^)]*\)/g, '').trim() : null
  const on = d.dueDate ? ` on ${DAY_UTC(d.dueDate)}` : ''
  const name = d.whose?.trim() || d.title.split(' — ')[0]
  return doc ? `${name} cannot start${on} without ${doc}` : `${possessive(name)} start${on} is held by paperwork`
}

const lowerNumber = (n: number) => countWordLower(n)

/**
 * One decision as the headline names it: the person or the thing, and
 * the step in front of the reader. Begins with a capital, so each named
 * thing reads as its own clause.
 */
export function queueName(d: QueueItem, twin: readonly WaitingItem[] = []): string {
  // The person the row is about: the route's own word where it gave one,
  // else the name after the dash in its title.
  const PERSON_ROWS = ['TIMESHEET_APPROVAL', 'EXPENSE_APPROVAL', 'EXPENSE_ACCEPTANCE', 'ROLLOFF_ACTION', 'SUBMISSION_REVIEW', 'START_HELD', 'INVOICE_RECEIPT_TO_PAY']
  const who = PERSON_ROWS.includes(d.type) && d.whose?.trim() ? d.whose.trim() : afterDash(d.title)
  switch (d.type) {
    case 'START_HELD':
      return heldStartSays(d)
    case 'NO_AGREEMENT': {
      const n = Number((d.subtitle ?? '').match(/^(\d+)\s/)?.[1] ?? NaN)
      return Number.isInteger(n) && n > 0
        ? `${d.title} has ${lowerNumber(n)} ${n === 1 ? 'person' : 'people'} on site with no agreement on file`
        : `${d.title} has no agreement on file`
    }
    case 'TIMESHEET_APPROVAL':
      return /^Accept\b/.test(d.title) ? `${possessive(who)} timesheet waits for you to accept it` : `${possessive(who)} timesheet waits for your approval`
    case 'EXPENSE_APPROVAL':
      return `${possessive(who)} expense waits for your approval`
    case 'EXPENSE_ACCEPTANCE':
      return `${possessive(who)} expense waits for you to accept it`
    case 'ROLLOFF_ACTION':
      return `${who} rolls off ${rollsOffWhen(d)}`
    case 'SUBMISSION_REVIEW':
      return `${possessive(who)} submission waits for your review`
    case 'INVOICE_OVERDUE':
      return `Bill ${who} is overdue`
    case 'INVOICE_RECEIPT_TO_PAY': {
      const number = (d.subtitle ?? '').match(/^Invoice (\S+)/)?.[1]
      return `${possessive(who)} invoice receipt${number ? ` ${number}` : ''} waits for you to pay it`
    }
    case 'INVOICE_RECEIPT_HELD': {
      // Held on the bank: said as the hold, in the twin's own words for it,
      // never as a receipt waiting to be paid (walk 7, 2026-11-08).
      // Held for a verified Owner: whose receipt, and what it waits on.
      if (d.payWaits) {
        const number = (d.subtitle ?? '').match(/^Invoice (\S+)/)?.[1]
        return `${possessive(who)} invoice receipt${number ? ` ${number}` : ''} is held: paying waits for a verified Owner`
      }
      if (!isBankHeld(d)) return cap(d.title)
      return bankHeldName(d, d.whose?.trim() || afterDash(d.title))
    }
    case 'SUPPLIER_REVIEW':
      return `${who} waits for your review as a supplier`
    case 'REQUISITION_APPROVAL':
      return `The ${who} job request waits for your approval`
    case 'CONTRACT_PAPERING':
      return `${possessive(who.replace(/ at .*$/, ''))} contract waits to be papered`
    case 'CONTRACT_START':
      return `${d.title.replace(/^Start /, '').replace(/ at .*$/, '')} waits to be started`
    // Another firm asks to link, or somebody asked from the page to join
    // the bench (./firm-asks): the row's own title names them.
    case LINK_REQUEST:
    case JOIN_ASK:
      return cap(d.title)
    // An Owner ask addressed to this reader (./owner-asks): the ask's own
    // sentence, "Camille Ostrander asks you to take over as Owner of …".
    case OWNER_ASK:
    case PLAN_CLOCK:
      return cap(d.title)
    case 'OWN_PAPER':
      // A one-person firm's own paper, asked of her as the worker: the card's own name.
      return cap(d.whose?.trim() || d.title)
    case 'TWIN_QUESTION': {
      const q = twin.find((i) => i.approvalId === d.entityId)
      if (!q) return 'Etyme has a question for you'
      if (q.action === BILL_SEND && q.bill) return `${cap(billItemTitle(q.bill))} waits for you to send it`
      return `${cap(q.title)} waits for your answer`
    }
    default:
      return cap(d.title)
  }
}

/**
 * When a roll-off falls, in the queue's own words: "in 18 days", "today",
 * "tomorrow". The queue says it once in the title ("Rolls off in 18 days
 * — Felix Brenner", `app/api/decisions/words`), and this prints what it
 * wrote rather than counting again. Where the title says no day, the
 * last day itself ("on Nov 6"), and only with neither, "soon".
 */
function rollsOffWhen(d: QueueItem): string {
  const said = d.title.match(/\bRolls off (today|tomorrow|in \d+ days?)(?= — |$)/i)?.[1]
  if (said) return said.toLowerCase()
  return d.dueDate ? `on ${DAY_UTC(d.dueDate)}` : 'soon'
}

/** The last sentence of a row's own words: "Put one on file." */
function lastSentence(x: string | null | undefined): string {
  const parts = (x ?? '').split(/(?<=\.)\s+/).filter(Boolean)
  return parts[parts.length - 1] ?? ''
}

/** A submission's subtitle with the job told apart: "Warehouse systems analyst in Dayton · from …". */
function withJobApart(subtitle: string | null | undefined, apart: string): string {
  const parts = (subtitle ?? '').split(' · ')
  if (!apart || !parts[0]) return subtitle ?? ''
  return [`${parts[0]}${apart}`, ...parts.slice(1)].join(' · ')
}

/** A subtitle's parts as one sentence: "40 hours, through Computer Systems Inc, Oct 11 – Oct 17." */
function factOf(subtitle: string | null | undefined): string {
  const parts = (subtitle ?? '').split(' · ').map((p) => p.trim()).filter(Boolean).map((p) => {
    if (/^\d+(\.\d+)?h$/.test(p)) return `${p.slice(0, -1)} hours`
    if (p === 'Event created' || p === 'Roll-off started') return 'roll-off started'
    if (p === 'No action yet' || p === 'Nobody has acted yet') return 'nobody has acted yet'
    if (/^[A-Z_]{3,}$/.test(p)) return cap(p.toLowerCase().replace(/_/g, ' '))
    return p
  })
  const said = parts.join(', ').replace(/[.\s]+$/, '')
  return said ? `${cap(said)}.` : ''
}

/**
 * The act a decision's card performs, where one existing route performs
 * it — the same route the decisions page and the Timesheets page call —
 * and null everywhere else. A flagged week is never a one-tap card: the
 * route asks a reason for it, so the card opens the week.
 */
export function queueAct(d: QueueItem): QueueAct | null {
  const id = encodeURIComponent(d.entityId)
  if (d.type === 'TIMESHEET_APPROVAL' && !d.flag) {
    // A firm below the client accepts the week signed above it; the words
    // are the Timesheets page's too (lib/notify/week-words).
    const words = WEEK_WORDS[weekActOf({ signedAbove: /^Accept\b/.test(d.title) })]
    return { label: words.button, url: `/api/timesheets/${id}/approve`, body: {}, done: words.done }
  }
  // A candidate to review has no act in the chat: no act kind in the role
  // contract shortlists or turns down a candidate, and a new act in the chat
  // is a new act kind first, with its tier. The card opens who applied.
  // A link request is answered by the one route Companies presses; Not
  // now on the card changes nothing, so the ask stays for the next look.
  // An Owner ask is answered by the one route the Owners page presses,
  // POST /api/settings/owners/:id, never the twin's approval route: it is
  // the person's own decision about their own seat and their company's
  // ownership, nothing Etyme drafted. The route's own sentence is shown.
  if (d.type === OWNER_ASK) {
    return { label: 'Yes', url: `/api/settings/owners/${id}`, body: { decision: 'yes' }, done: 'Answered yes, and recorded under your name.' }
  }
  if (d.type === LINK_REQUEST) {
    return { label: 'Yes, link', url: `/api/trade-links/${id}`, body: { action: 'accept' }, done: `Linked. ${d.whose ?? 'They'} ${d.whose ? 'is' : 'are'} on your companies.` }
  }
  if (d.type === 'EXPENSE_APPROVAL') {
    return { label: 'Approve expense', url: '/api/expenses/actions', body: { action: 'approve', expenseIds: [d.entityId] }, done: 'Approved, and recorded under your name.' }
  }
  if (d.type === 'EXPENSE_ACCEPTANCE') {
    return { label: 'Accept expense', url: `/api/expenses/${id}/accept`, body: { decision: 'accept' }, done: 'Accepted, and recorded under your name.' }
  }
  // A job request waiting on this seat's rank: the one route the request's
  // own page presses. No reason is asked to approve (only to reject or send
  // back), and the route refuses a seat whose turn it is not, in a sentence.
  if (d.type === 'REQUISITION_APPROVAL') {
    return { label: 'Approve job request', url: `/api/requisitions/${id}/approve`, body: { action: 'approve' }, done: 'Approved, and recorded under your name.' }
  }
  // A supplier review is one press only where this role has nothing left to
  // verify: the row's own count reads "3 of 3 verified", or has no count
  // (the department lead holds no paperwork). Paper still to verify opens
  // the page, where the checking is done; the route refuses it as well.
  if (d.type === 'SUPPLIER_REVIEW') {
    const count = (d.subtitle ?? '').match(/(\d+) of (\d+) verified(, \d+ to verify)?\s*$/)
    if (count && (count[3] || count[1] !== count[2])) return null
    return { label: 'Approve supplier', url: `/api/supplier-requests/${id}`, method: 'PATCH', body: { action: 'approve' }, done: 'Approved, and recorded under your name.' }
  }
  return null
}

/**
 * A one-person firm's queue with her own papers in it (the walk of
 * 2026-10-22: Colleen Byrne's license renewal was asked of her and her
 * greeting said nothing needed her). She is the firm and the worker, so
 * what is asked of her as the worker is hers to do as the firm: each
 * paper is a row of the one queue, counted in the headline and the mark
 * and drawn as a card that opens her paperwork. The queue's own sentence
 * is dropped where a paper is added, so the headline names the papers too.
 */
export function withOwnPapers(
  q: QueueRead | null,
  papers: ReadonlyArray<{ key: string; name: string; title: string; says: string; href: string }>,
): QueueRead | null {
  // A queue that could not be read stays unread: a count of her papers
  // alone, read as everything she owes, is the plausible wrong number.
  if (papers.length === 0 || !q) return q
  const own: QueueItem[] = papers.map((p) => ({
    type: 'OWN_PAPER', title: p.title, whose: `${p.name} is asked of you`,
    subtitle: p.says, entityId: p.key, actionUrl: p.href,
  }))
  // After the firm's own decisions: money and the week before paperwork.
  return { total: q.total + own.length, items: [...q.items, ...own] }
}

/**
 * Whether a queue row is about a receipt Etyme's own card already asks
 * about: one card per receipt (walk three, 2026-10-26: a clean receipt
 * drew "waits for you to pay it" and "Pay …?" one above the other). The
 * pay card replaces the row; the row stays in the count, because it is
 * the same one thing to do.
 */
export function carriedByTwin(d: QueueItem, twin: readonly WaitingItem[]): boolean {
  if (d.type !== 'INVOICE_RECEIPT_TO_PAY') return false
  return twin.some((i) =>
    (i.action === RECEIPT_PAY || i.action === RECEIPT_APPROVE) &&
    ((!!d.twinApprovalId && i.approvalId === d.twinApprovalId) || (i.entity?.type === 'Invoice' && i.entity.id === d.entityId)))
}

/** Every decision in the count that is not one of the twin's own questions, as a card. */
export function queueCards(
  q: QueueRead | null | undefined,
  twin: readonly WaitingItem[] = [],
  jobs: ReadonlyMap<string, SubmissionJob> | null = null,
): QueueCard[] {
  if (!q) return []
  return cardsApart(q.items
    .filter((d) => d.type !== 'TWIN_QUESTION' && !carriedByTwin(d, twin))
    .map((d) => {
      // A receipt to pay that no Pay card of Etyme's carries (the twin has
      // not asked this seat, or asked another desk): never a dangling
      // "waits for you to pay it" — its button is Pay, to the receipt's own
      // page, where the payment and its bank reference are recorded.
      const pay = d.type === 'INVOICE_RECEIPT_TO_PAY'
      // Held because the company still waits for a verified Owner: the
      // gate's own sentence, and the step that clears it, Prove ownership,
      // in place of Open; never Pay, which the payment route refuses here.
      if (d.type === 'INVOICE_RECEIPT_HELD' && d.payWaits) {
        return {
          key: `${d.type}:${d.entityId}`,
          type: d.type,
          title: `${queueName(d)}.`,
          fact: /[.!?]$/.test(d.payWaits.says) ? d.payWaits.says : `${d.payWaits.says}.`,
          href: d.payWaits.href ?? heldHref(d, RECEIPTS_HREF),
          act: null,
          open: d.payWaits.href ? (d.payWaits.linkSays ?? 'Open') : OPEN_THE_RECEIPT,
        }
      }
      // Held on the supplier's bank: the row's own sentence, never Pay. The
      // seat that checks opens the check; anybody else opens the receipt.
      if (isBankHeld(d)) {
        return {
          key: `${d.type}:${d.entityId}`,
          type: d.type,
          title: `${queueName(d)}.`,
          fact: heldReason(d) ?? factOf(d.subtitle),
          href: heldHref(d, RECEIPTS_HREF),
          act: null,
          open: checksTheBank(d) ? CHECK_THE_BANK : OPEN_THE_RECEIPT,
        }
      }
      // A candidate to review, on the job it was put forward to: told apart
      // from the client's other jobs of that title, and opening that job's
      // candidates (the screen walk, 2026-11-02: two identical cards, each
      // opening the whole Candidates list).
      // No act kind decides a candidate, so the card opens who applied.
      if (d.type === 'SUBMISSION_REVIEW') {
        const job = jobs?.get(d.entityId) ?? null
        return {
          key: `${d.type}:${d.entityId}`,
          type: d.type,
          title: `${queueName(d)}.`,
          fact: factOf(job ? withJobApart(d.subtitle, job.apart) : d.subtitle),
          href: job ? candidatesOfJobHref(job.requirementId) : d.actionUrl ?? DECISIONS_HREF,
          act: null,
          open: OPEN_WHO_APPLIED,
        }
      }
      return {
        key: `${d.type}:${d.entityId}`,
        type: d.type,
        // A title that already ends its own sentence keeps its mark: a decision's question read "…further?." (the walk of 2026-11-22).
        title: /[.!?]$/.test(queueName(d)) ? queueName(d) : `${queueName(d)}.`,
        fact: d.type === 'NO_AGREEMENT' ? lastSentence(d.subtitle)
          : d.type === LINK_REQUEST || d.type === JOIN_ASK || d.type === OWNER_ASK || d.type === PLAN_CLOCK ? (d.subtitle ?? '')
          : d.type === 'TIMESHEET_APPROVAL' && d.flag ? `${factOf(d.subtitle)} ${d.flag.replace(/[.\s]*$/, '.')} Open it to approve with a reason.`.trim()
          : pay ? `${factOf(d.subtitle)} ${PAY_OPENS_THE_RECEIPT}`.trim()
          : factOf(d.subtitle),
        href: d.actionUrl ?? (pay ? RECEIPTS_HREF : DECISIONS_HREF),
        act: queueAct(d),
        ...(pay ? { open: 'Pay' } : {}),
        ...(d.type === PLAN_CLOCK ? { open: 'Choose a plan' } : {}),
        ...(d.type === OWNER_ASK && d.reason ? { why: d.reason } : {}),
        ...(d.type === OWNER_ASK ? { no: ownerAskNo(d.entityId) } : {}),
      }
    }), jobs)
}

/** "Your professional license is asked of you" read inside a sentence: "your professional license …". An acronym or a name keeps its capital. */
function midSentence(x: string): string {
  return /^(Your|The|A|An)\b/.test(x) ? x[0].toLowerCase() + x.slice(1) : x
}

/**
 * A one-person firm's queue without a week of her own to accept: she is
 * the firm and the worker, and nobody accepts their own week (CLAUDE.md,
 * shipped 2026-10-21). The count drops with the row, so the mark and the
 * headline still agree, and the queue's own sentence goes where it named it.
 */
export function withoutOwnWeek(q: QueueRead | null, self: string | null | undefined): QueueRead | null {
  const me = self?.trim().toLowerCase()
  if (!q || !me) return q
  const mine = (d: QueueItem) => d.type === 'TIMESHEET_APPROVAL' && /^Accept\b/.test(d.title) &&
    (d.whose?.trim().toLowerCase() === me || afterDash(d.title).toLowerCase() === me)
  const kept = q.items.filter((d) => !mine(d))
  if (kept.length === q.items.length) return q
  return { total: Math.max(0, q.total - (q.items.length - kept.length)), items: kept }
}

/**
 * A sentence that opens with a figure, "10 things need you", said with the
 * count spelled out, "Ten things need you", through the one count helper,
 * whoever wrote the sentence (the Owner walk, 2026-11-12).
 */
export function spellLeadingCount(says: string): string {
  return says.replace(/^(\d{1,3}(?:,\d{3})*|\d+)(?=\s)/, (m) => countWord(Number(m.replace(/,/g, ''))))
}

/** The words at the end of the headline that open the decisions list. */
export const OPEN_THE_LIST = 'Open the list'

/**
 * The headline with the names in it: "Two things need you: A; B. Open the
 * list." The first three are named, the rest are "and n more". Null where
 * the queue owes nothing.
 */
export function namedNeedsSays(q: QueueRead, twin: readonly WaitingItem[]): { says: string; links: { text: string; href: string }[] } | null {
  if (q.total <= 0) return null
  // The queue's own sentence, where it gave one: one number, one sentence, everywhere.
  if (q.says) return { says: `${spellLeadingCount(q.says).replace(/[.\s]*$/, '.')} ${OPEN_THE_LIST}.`, links: [{ text: OPEN_THE_LIST, href: DECISIONS_HREF }] }
  // Inside the sentence a paper of her own reads "your professional
  // license", never a capital after the colon (walk three, 2026-10-26).
  const named = q.items.slice(0, 3).map((d) => (d.type === 'OWN_PAPER' ? midSentence(queueName(d, twin)) : queueName(d, twin)))
  const rest = q.total - named.length
  const head = `${counted(q.total, 'thing')} ${q.total === 1 ? 'needs' : 'need'} you`
  const list = named.length === 0 ? '' : `: ${named.join('; ')}${rest > 0 ? `; and ${lowerNumber(rest)} more` : ''}`
  return { says: `${head}${list}. ${OPEN_THE_LIST}.`, links: [{ text: OPEN_THE_LIST, href: DECISIONS_HREF }] }
}

// ── "Since you last looked" says who and what ────────────────────────

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const DAY_MS_2 = 86_400_000

/** "today", "tomorrow", "Wednesday" inside the week ahead, else "Oct 28". */
export function whenSays(iso: string, now: Date): string {
  const on = Date.parse(`${iso.slice(0, 10)}T00:00:00Z`)
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  const days = Math.round((on - today) / DAY_MS_2)
  if (days === 0) return 'today'
  if (days === 1) return 'tomorrow'
  if (days > 1 && days < 7) return WEEKDAYS[new Date(on).getUTCDay()]
  return DAY_UTC(iso)
}

/** "Oct 18–24": the Sunday-to-Saturday week a Monday's hours-due date closes. Null where the date is not a Monday. */
export function weekDueOn(iso: string): string | null {
  const due = new Date(`${iso.slice(0, 10)}T00:00:00Z`)
  if (Number.isNaN(due.getTime()) || due.getUTCDay() !== 1) return null
  const sat = new Date(due.getTime() - 2 * DAY_MS_2)
  const sun = new Date(sat.getTime() - 6 * DAY_MS_2)
  const a = DAY_UTC(sun.toISOString())
  const b = DAY_UTC(sat.toISOString())
  return a.split(' ')[0] === b.split(' ')[0] ? `${a}–${b.split(' ')[1]}` : `${a}–${b}`
}

/** Who a cycle notice is about, from its own body: "Helena Marsh at Northbend Athletic — Oct 22". */
function noticePeople(body: string | null | undefined): string[] {
  const who = (body ?? '').split(' — ')[0].replace(/ (at|through) .*$/, '').replace(/ on .*own payroll.*$/, '').trim()
  if (!who || /^(This engagement|Due)\b/.test(who)) return []
  return who.split(/,\s*/).map((x) => x.trim()).filter(Boolean)
}

/** "Helena Marsh, Omar Haddad and three more". */
function namesUpTo3(xs: readonly string[]): string {
  if (xs.length <= 3) return listed([...xs])
  return `${xs.slice(0, 3).join(', ')} and ${lowerNumber(xs.length - 3)} more`
}

/** A thread somebody wrote on since the reader last looked, as the greeting says it. */
export interface ThreadNote {
  conversationId: string
  /** "Brightmoor Staffing", or the person's name where a candidate or a colleague wrote. */
  who: string
  whoKind: 'FIRM' | 'CANDIDATE' | 'COLLEAGUE'
  /** "the HCM integration lead job"; null where the thread names nothing. */
  about: string | null
  href: string
}

/** Threads named in one greeting, at most; the rest are "n more". */
export const THREADS_SHOWN = 3
export const CONVERSATIONS_HREF = '/dashboard/conversations'

/**
 * One line per thread with an unread message: "Brightmoor Staffing wrote
 * to you about the HCM integration lead job." At most three, then the
 * rest in one line that opens the list.
 */
export function threadsSay(threads: readonly ThreadNote[], more = 0): RichLine[] {
  const out: RichLine[] = threads.slice(0, THREADS_SHOWN).map((t) => {
    const who = t.whoKind === 'CANDIDATE' ? `${t.who}, a candidate,` : t.who
    return { says: `${who} wrote to you${t.about ? ` about ${t.about}` : ''}.`, links: [{ text: t.who, href: t.href }] }
  })
  const rest = more + Math.max(0, threads.length - THREADS_SHOWN)
  if (rest > 0) {
    const text = `${lowerNumber(rest)} more ${rest === 1 ? 'conversation' : 'conversations'}`
    out.push({ says: `And ${text} ${rest === 1 ? 'has a new message' : 'have new messages'}.`, links: [{ text, href: CONVERSATIONS_HREF }] })
  }
  return out
}

// ── A firm's own book: roll-offs, the bench, signed weeks, unpaid bills ──
//
// The four chips a supplier, an integrator or a sub-vendor reads (founder,
// 2026-10-19). Each answer is a sentence — the recommendation where there
// is one, then the count, then when it looked — over a table of the rows.

/** A table inside a reply: the first cell names the row and opens it. */
export interface ListTable { caption: string; head: string[]; rows: Array<{ cells: string[]; href?: string }> }

/** How far ahead "who rolls off" looks. */
export const ROLLOFF_DAYS = 30

export interface RollRow { personId: string; person: string; site: string | null; endsOn: string; daysLeft: number; href: string }
export interface BenchRow { personId: string; person: string; free: string; skills: string[]; href?: string }
/**
 * One placement this firm sells, as Profitability reads it (GET
 * /api/profitability?by=contract, `placementBooks` in lib/money/margin):
 * the spread the two sides agreed and what the signed weeks earned. Both
 * in the firm's own figures; null where the page shows a blank.
 */
export interface MarginRow {
  personId: string
  person: string
  client: string | null
  live: boolean
  /** Bill less pay, per hour, in minor units, and its percentage; null where the page cannot stand behind one. */
  spreadMinor: number | null
  spreadPct: number | null
  /** Why there is no agreed spread, in the page's own words. */
  spreadMissing: string | null
  /**
   * What the placement made, as the page's row says it (`profit`: revenue
   * less pay, burden, commission and expenses): the margin, the revenue it
   * is on and its percentage. Null where nothing says what it costs.
   */
  earnedMinor: number | null
  earnedRevenueMinor: number | null
  earnedPct: number | null
  currency: string
  href: string
}
export interface UnbilledRow {
  timesheetId: string; person: string; customer: string | null; periodStart: string; periodEnd: string; hours: number; signedOn: string | null; href: string
  /** What the week bills, in minor units, as Today prices it; null where it cannot be priced. */
  amountMinor?: number | null
  currency?: string
  /** The number of a draft bill that already holds the week, not yet sent. */
  draft?: string | null
  personId?: string
}
export interface UnpaidRow { invoiceId: string; number: string; customer: string | null; dueMinor: number; currency: string; dueOn: string | null; held: boolean; href: string }
/** One candidate on a job, as the Candidates page lists them. */
export interface AppliedRow { person: string; job: string; from: string | null; status: string; sentOn: string | null; href: string }
/** A start held by paperwork, as the compliance page lists it. */
export interface PaperHeld { personId: string; name: string; startsOn: string | null; missing: string[]; href: string }
/** A paper on file and the day it runs out. */
export interface PaperRun { whose: string; paper: string; runsOutOn: string; href: string }

/** A submission's stage in the words a recruiter says. */
export function stageWords(status: string): string {
  const s = status.toUpperCase()
  const words: Record<string, string> = {
    SUBMITTED: 'Sent', PENDING: 'Sent', SHORTLISTED: 'Shortlisted', SCREENING: 'In screening', INTERVIEWING: 'Interviewing',
    INTERVIEW: 'Interviewing', OFFERED: 'Offered', AWARDED: 'Selected', PLACED: 'Selected', HIRED: 'Selected',
    REJECTED: 'Not selected', WITHDRAWN: 'Withdrawn', CLOSED: 'Closed',
  }
  return words[s] ?? (s ? s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, ' ') : '—')
}

/** "Ana Ruiz, Ben Ode and Chen Li", or the first three "and n more". */
function namesUpTo(names: readonly string[], n = 3): string {
  const uniq = [...new Set(names)]
  return uniq.length <= n ? listed(uniq) : `${uniq.slice(0, n).join(', ')} and ${lowerNumber(uniq.length - n)} more`
}

export function appliedSays(job: string | null, rows: readonly AppliedRow[], total: number): string {
  if (job) {
    if (total === 0) return `Nobody has applied for the ${job} job yet.`
    return `${total === 1 ? 'One candidate' : `${numberWord(total)} candidates`} applied for the ${job} job: ${namesUpTo(rows.map((r) => r.person))}.`
  }
  if (total === 0) return 'Nobody has applied for your jobs yet.'
  const r = rows[0]
  return `The newest is ${r.person}, for the ${r.job} job${r.from ? `, from ${r.from}` : ''}. ` +
    `${counted(total, 'candidate')} ${total === 1 ? 'is' : 'are'} on your jobs.`
}

export function appliedTable(rows: readonly AppliedRow[]): ListTable {
  return {
    caption: 'Who applied',
    head: ['Candidate', 'Job', 'From', 'Where it is'],
    rows: rows.slice(0, 20).map((r) => ({ cells: [r.person, r.job, r.from ?? '—', stageWords(r.status)], href: r.href })),
  }
}

/** The receipts this seat may pay now: the queue's own "Pay" rows, each through the payment gate. */
export function payableSays(rows: readonly QueueItem[]): string {
  if (rows.length === 0) return 'No invoice receipt is ready for you to pay.'
  return `Pay ${afterDash(rows[0].title)}’s invoice receipt first; it passes the check. ` +
    `${counted(rows.length, 'invoice receipt')} ${rows.length === 1 ? 'is' : 'are'} ready to pay.`
}

export function acceptSays(rows: readonly QueueItem[]): string {
  if (rows.length === 0) return 'No timesheet waits for you to accept it.'
  const who = rows[0].whose?.trim() || afterDash(rows[0].title)
  return `Accept ${possessive(who)} timesheet first. ${counted(rows.length, 'timesheet')} ${rows.length === 1 ? 'waits' : 'wait'} for you to accept ${rows.length === 1 ? 'it' : 'them'}.`
}

/** People who cannot start without an I-9, from the compliance page's held starts. */
export function i9Rows(held: readonly PaperHeld[]): PaperHeld[] {
  return held.filter((h) => h.missing.some((m) => /\bI-?9\b/i.test(m)))
}

export function i9Says(rows: readonly PaperHeld[]): string {
  if (rows.length === 0) return 'Nobody about to start is held for an I-9.'
  const r = rows[0]
  return `${r.name} cannot start${r.startsOn ? ` on ${formatDay(r.startsOn, { year: false })}` : ''} without an I-9. ` +
    `${counted(rows.length, 'start')} ${rows.length === 1 ? 'is' : 'are'} held for one.`
}

/** Papers that run out from today to the month's end, soonest first. */
export function runsOutThisMonth(runs: readonly PaperRun[], now: Date): PaperRun[] {
  const today = now.toISOString().slice(0, 10)
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).toISOString().slice(0, 10)
  return runs.filter((r) => r.runsOutOn >= today && r.runsOutOn <= end).sort((a, b) => a.runsOutOn.localeCompare(b.runsOutOn) || a.whose.localeCompare(b.whose))
}

export function expiringSays(rows: readonly PaperRun[]): string {
  if (rows.length === 0) return 'No paper on file runs out this month.'
  const r = rows[0]
  return `Renew ${possessive(r.whose)} ${r.paper} first; it runs out on ${formatDay(r.runsOutOn, { year: false })}. ` +
    `${counted(rows.length, 'paper')} ${rows.length === 1 ? 'runs' : 'run'} out this month.`
}

/** "One person rolls", "Three people roll". */
function peopleDo(n: number, verb: string): string {
  return n === 1 ? `One person ${verb}s` : `${numberWord(n)} people ${verb}`
}

export function rolloffSays(rows: readonly RollRow[]): string {
  if (rows.length === 0) return `Nobody on your contracts rolls off in the next ${ROLLOFF_DAYS} days.`
  const r = rows[0]
  return `${peopleDo(rows.length, 'roll')} off in the next ${ROLLOFF_DAYS} days. First: ${r.person}, on ${day(r.endsOn)}.`
}

export function rolloffTable(rows: readonly RollRow[]): ListTable {
  return {
    caption: `Rolling off in the next ${ROLLOFF_DAYS} days`,
    head: ['Person', 'Days left', 'Last day', 'Where'],
    rows: rows.map((r) => ({ cells: [r.person, String(r.daysLeft), day(r.endsOn), r.site ?? '—'], href: r.href })),
  }
}

export function benchSays(rows: readonly BenchRow[]): string {
  if (rows.length === 0) return 'Nobody is on your bench today.'
  const names = rows.map((r) => r.person)
  const shown = names.length <= 3 ? listed(names) : `${names.slice(0, 3).join(', ')} and ${lowerNumber(names.length - 3)} more`
  return `${numberWord(rows.length)} ${rows.length === 1 ? 'person is' : 'people are'} on your bench: ${shown}.`
}

export function benchTable(rows: readonly BenchRow[]): ListTable {
  return {
    caption: 'On your bench',
    head: ['Person', 'Free', 'Skills'],
    rows: rows.map((r) => ({ cells: [r.person, r.free, r.skills.slice(0, 4).join(', ') || '—'], ...(r.href ? { href: r.href } : {}) })),
  }
}

/**
 * The placements a margin question names, by the person's full name, or
 * by a first or last name written in the question; none where it names
 * nobody, and the answer is then the whole book. Pure.
 */
export function marginRowsNamed(text: string, rows: readonly MarginRow[]): MarginRow[] {
  const lower = text.toLowerCase()
  const said = new Set(words(text).filter((w) => w.length >= 3))
  return rows.filter((r) => {
    if (lower.includes(r.person.trim().toLowerCase())) return true
    const parts = words(r.person)
    return parts.length > 0 && (said.has(parts[0]) || (parts.length > 1 && said.has(parts[parts.length - 1])))
  })
}

const pctOf = (n: number) => `${Math.round(n * 10) / 10}%`

/** One placement's margin in a clause: "Rajesh Iyer at Northbend Athletic: $35.00 an hour agreed (26.9%), $1,400.00 made on $5,200.00 billed (26.9%)". */
function marginClause(r: MarginRow): string {
  const at = r.client ? ` at ${r.client}` : ''
  const agreed = r.spreadMinor != null && r.spreadPct != null
    ? `${money(r.spreadMinor, r.currency)} an hour agreed (${pctOf(r.spreadPct)})`
    : 'no agreed spread on the record'
  const earned = r.earnedMinor != null && r.earnedRevenueMinor != null && r.earnedRevenueMinor > 0
    ? `, ${money(r.earnedMinor, r.currency)} made on ${money(r.earnedRevenueMinor, r.currency)} billed${r.earnedPct != null ? ` (${pctOf(r.earnedPct)})` : ''}`
    : r.earnedMinor == null && r.earnedRevenueMinor != null && r.earnedRevenueMinor > 0
      ? ', and what it costs is not on the record, so what it made is not said'
      : ', nothing billed on it yet'
  return `${r.person}${at}: ${agreed}${earned}`
}

/** What the firm's own placements earn, in one sentence, from Profitability's figures. Pure. */
export function marginSays(rows: readonly MarginRow[], opts: { named?: boolean } = {}): string {
  if (rows.length === 0) return 'Your firm sells no placements yet, so there is no margin to read.'
  const shown = rows.slice(0, 3).map(marginClause)
  const more = rows.length > 3 ? ` And ${lowerNumber(rows.length - 3)} more on Profitability.` : ''
  const lead = opts.named ? 'From Profitability' : 'Your margin, from Profitability'
  return `${lead}: ${shown.join('; ')}.${more}`
}

/** One line of Profitability's cut, as its route returns it. */
export interface MarginCutLine {
  label: string
  placements: number
  currency: string | null
  billedCents: number | null
  marginCents: number | null
  marginPct: number | null
  blankedBecause: string | null
}

/** Profitability's cut for a period, read from its route. */
export interface MarginCutRead {
  periodSays: string
  lines: MarginCutLine[]
  total: MarginCutLine | null
  /** The route's own sentence about the total. */
  says: string
}

/** What a recruiter cut would need and the record does not hold, in one sentence. */
export const NO_RECRUITER_CUT = 'No placement records who recruited it, so Etyme cannot say what each recruiter made; Profitability cuts by consultant, office or client.'

const CUT_NOUN: Record<'consultant' | 'office' | 'client', string> = { consultant: 'consultant', office: 'office', client: 'client' }

/**
 * "Northbend Athletic made you the most in October to December 2026:
 * $9,400 on $41,000 billed, 22.9%." Read from the route's own lines,
 * which it sorts by margin, largest first; a blank margin is said as
 * blank with the route's reason, never as small.
 */
export function marginCutSays(cut: 'consultant' | 'office' | 'client', r: MarginCutRead): string {
  const top = r.lines[0]
  if (!top) return `${r.says}`
  const when = ` in ${r.periodSays}`
  if (top.marginCents == null || top.currency == null) {
    return `No ${CUT_NOUN[cut]} has a margin to stand behind${when}: ${top.blankedBecause ?? 'a cost is missing'}`
  }
  const pct = top.marginPct == null ? '' : `, ${top.marginPct.toFixed(1)}%`
  const billed = top.billedCents == null ? '' : ` on ${money(top.billedCents, top.currency)} billed`
  return `${top.label} made you the most${when}: ${money(top.marginCents, top.currency)}${billed}${pct}. ` +
    `Your firm: ${r.says.replace(/[.\s]*$/, '.')} Before admin cost and commission.`
}

export function marginCutTable(cut: 'consultant' | 'office' | 'client', r: MarginCutRead): ListTable {
  const head = cut === 'client' ? 'Client' : cut === 'office' ? 'Office' : 'Consultant'
  return {
    caption: `Margin by ${CUT_NOUN[cut]}, ${r.periodSays}`,
    head: [head, 'Billed', 'Margin', 'Margin %'],
    rows: r.lines.map((l) => ({
      cells: [
        l.label,
        l.billedCents != null && l.currency ? money(l.billedCents, l.currency) : '—',
        l.marginCents != null && l.currency ? money(l.marginCents, l.currency) : '—',
        l.marginPct != null ? `${l.marginPct.toFixed(1)}%` : '—',
      ],
    })),
  }
}

/**
 * "What is on hold, and why?": the starts held for papers, each with the
 * paper it waits on, and the invoice receipts the check holds, each with
 * what to do. Read from the one decisions list and the twin's told
 * receipts; nothing new is computed.
 */
export function heldSays(starts: readonly QueueItem[], told: RichLine | null): string {
  if (starts.length === 0 && !told) return 'Nothing is on hold.'
  const parts: string[] = []
  if (starts.length > 0) {
    const named = starts.slice(0, 3).map((d) => heldStartSays(d))
    const more = starts.length > 3 ? `; and ${lowerNumber(starts.length - 3)} more` : ''
    parts.push(`${counted(starts.length, 'start')} ${starts.length === 1 ? 'is' : 'are'} on hold: ${named.join('; ')}${more}.`)
  }
  if (told) parts.push(told.says)
  return `${parts.join(' ')}`
}

/** Where who matches a job is: on that job's own page, with its reasons. */
export const MATCHES_SAY = 'Who matches a job is on that job’s own page, each match with its reasons. Open Jobs and pick the job.'

export function marginTable(rows: readonly MarginRow[]): ListTable {
  return {
    caption: 'What your placements earn',
    head: ['Person', 'Client', 'Agreed spread', 'Made so far'],
    rows: rows.map((r) => ({
      cells: [
        r.person,
        r.client ?? '—',
        r.spreadMinor != null && r.spreadPct != null ? `${money(r.spreadMinor, r.currency)}/hr · ${pctOf(r.spreadPct)}` : '—',
        r.earnedMinor != null && r.earnedRevenueMinor != null && r.earnedRevenueMinor > 0
          ? `${money(r.earnedMinor, r.currency)}${r.earnedPct != null ? ` · ${pctOf(r.earnedPct)}` : ''}`
          : '—',
      ],
      href: r.href,
    })),
  }
}

/** "Oct 11–17", "Sep 27–Oct 3". */
function weekSpan(start: string, end: string): string {
  const a = DAY_UTC(start)
  const b = DAY_UTC(end)
  if (a === b) return a
  return a.split(' ')[0] === b.split(' ')[0] ? `${a}–${b.split(' ')[1]}` : `${a}–${b}`
}

export function unbilledSays(rows: readonly UnbilledRow[], now: Date): string {
  if (rows.length === 0) return 'Every signed week is on a bill.'
  const r = rows[0]
  const waited = r.signedOn ? Math.max(0, Math.round((utcMidnight(now) - Date.parse(`${r.signedOn}T00:00:00Z`)) / DAY_MS)) : null
  const ago = waited != null && waited > 0 ? `; it was signed ${waited} day${waited === 1 ? '' : 's'} ago` : ''
  const first = r.draft
    ? `Send draft bill ${r.draft} to ${r.customer ?? 'the customer'} for ${possessive(r.person)} week of ${weekSpan(r.periodStart, r.periodEnd)} first${ago}.`
    : `Bill ${r.customer ?? 'the customer'} for ${possessive(r.person)} week of ${weekSpan(r.periodStart, r.periodEnd)} first${ago}.`
  const drafts = rows.filter((x) => x.draft).length
  const onDrafts = drafts === 0 ? ''
    : drafts === rows.length ? (rows.length === 1 ? ' It is on a draft bill nobody has sent.' : ' All of them are on draft bills nobody has sent.')
    : ` ${numberWord(drafts)} of them ${drafts === 1 ? 'is' : 'are'} on a draft bill nobody has sent.`
  return `${first} ${counted(rows.length, 'signed week')} ${rows.length === 1 ? 'is' : 'are'} on no sent bill yet.${onDrafts}`
}

export function unbilledTable(rows: readonly UnbilledRow[]): ListTable {
  return {
    caption: 'Signed weeks on no bill yet',
    head: ['Person', 'Week', 'Hours', 'Customer', 'Bills'],
    rows: rows.map((r) => ({
      cells: [
        r.person, weekSpan(r.periodStart, r.periodEnd), hrs(r.hours), r.customer ?? '—',
        `${r.amountMinor != null && r.currency ? money(r.amountMinor, r.currency) : '—'}${r.draft ? ` · draft ${r.draft}` : ''}`,
      ],
      href: r.href,
    })),
  }
}

export function unpaidSays(rows: readonly UnpaidRow[], now: Date = new Date()): string {
  if (rows.length === 0) return 'Every bill you sent is paid.'
  const today = utcMidnight(now)
  const late = rows
    .filter((r) => r.dueOn && Date.parse(`${r.dueOn}T00:00:00Z`) < today)
    .sort((a, b) => (a.dueOn ?? '').localeCompare(b.dueOn ?? ''))
  const parts: string[] = []
  if (late.length) {
    const r = late[0]
    const days = Math.round((today - Date.parse(`${r.dueOn}T00:00:00Z`)) / DAY_MS)
    parts.push(`${counted(late.length, 'bill')} ${late.length === 1 ? 'is' : 'are'} past due; the oldest is ${r.number}, ${days} day${days === 1 ? '' : 's'} late.`)
  }
  const currencies = [...new Set(rows.map((r) => r.currency))]
  const sums = currencies.map((c) => money(rows.filter((r) => r.currency === c).reduce((s, r) => s + r.dueMinor, 0), c))
  parts.push(`${counted(rows.length, 'bill')} ${rows.length === 1 ? 'is' : 'are'} unpaid: ${listed(sums)} in all.`)
  const held = rows.filter((r) => r.held).length
  if (held) parts.push(`${numberWord(held)} ${held === 1 ? 'is' : 'are'} on hold with the customer.`)
  return parts.join(' ')
}

export function unpaidTable(rows: readonly UnpaidRow[]): ListTable {
  return {
    caption: 'Bills not paid in full',
    head: ['Bill', 'Customer', 'Still due', 'Due'],
    rows: rows.map((r) => ({ cells: [r.number, r.customer ?? '—', money(r.dueMinor, r.currency), r.held ? 'On hold' : r.dueOn ? day(r.dueOn) : '—'], href: r.href })),
  }
}
