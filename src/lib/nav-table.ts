/**
 * The navigation table, with nothing drawn and no browser in it.
 *
 * Moved out of components/shell/sidebar on 2026-10-08 (sign-up walk,
 * round two, item 17): the sidebar is a client component, and a server
 * route that reached the table through it — /api/alumni, by way of
 * lib/page-framing — was handed a client reference instead of a
 * function and died with "getNavForKind is not a function". The table
 * is data and a few pure functions over it, so it lives in lib/, and
 * the sidebar, the header, page framing, the desk a seat lands on and
 * every test read it from here.
 * `__tests__/invariants/server-imports-no-client.test.ts` fails on any
 * server route that reaches a client component.
 */

import { hasAnyPermission, type Permission } from '@/lib/permissions'
import { roleWords } from '@/lib/access-grant'
import { readsOnlyOwnWork, OWN_WORK_READS, consoleHome, DECISIONS_HOME, type Reader } from '@/lib/console-home'
import { IMPORT_PERMISSIONS } from '@/lib/importable'
import { SETS_UP_A_PARTY } from '@/lib/party-onboarding'
import { ENDING_SOON_READERS, CHECK_IN_READERS } from '@/lib/releasing-soon'
import { TWIN_FEED_READERS } from '@/lib/twin/readers'
import { PLUGIN_REGISTRY } from '@/lib/plugin-registry'

/**
 * Sidebar navigation — from CLAUDE.md, "Navigation per company type".
 *
 * Nine links per party (founder, 2026-10-19), and since 2026-11-04 the
 * founder's process order: Network above Jobs, then the money as Bills,
 * Invoice receipts and Payroll, eleven at a supplier; and this file
 * and CLAUDE.md's table are held together by a test rather than by
 * anybody remembering:
 *
 *   Client      Ask Etyme · Today · Network · Jobs · Submissions · Contracts · Timesheets · Invoice receipts · Settings
 *   Supplier,   Ask Etyme · Today · Network · Jobs · Submissions · Contracts · Timesheets · Bills · Invoice receipts · Payroll · Settings
 *   integrator
 *   MSP         the supplier's, with no Payroll, its Network holding Companies alone (an MSP places nobody and pays nobody)
 *   Solo        Ask Etyme · Your work · Timesheets · Bills · Contracts · Paperwork · Settings
 *   Consultant  Ask Etyme · Your work · Your page · Who has you · Your data · Your paperwork
 *
 * The founder, 2026-11-03: "People = candidates. And Candidates =
 * submissions", and "Contracts, not Contractors". One word means one
 * thing on every menu: Submissions is who was put forward to a job,
 * Candidates is the people a firm keeps, Contracts is the line from the
 * award on. Every other page is a tab of one of the links.
 */

export type NavSection = {
  /** The noun the menu prints, for a tabbed section; the heading over a list, for "You". */
  label: string
  /** Its pages. For a tabbed section, its tabs in order, the noun's own page first. */
  items: NavItem[]
  /**
   * One of the nine (founder, 2026-10-19): the menu prints one link, the
   * label, opening the first of its pages this seat may open, and every
   * page in it carries the tab row. Absent on "You", which is drawn as
   * a list of its own pages under its heading.
   */
  tabbed?: boolean
}

export type NavItem = {
  label: string
  href: string
  icon: string  // emoji for now; SVG icons later
  badge?: number
  /**
   * The group a tab sits in, inside a tabbed section that holds two
   * lists. Network and Contracts set one (Contracts: its lines, and
   * Paperwork beside them, since 2026-11-04). Network (founder, 2026-11-04, "bring all master
   * data under network hierarchy"): its tabs are the people a firm keeps
   * (Candidates) and the firms it trades with (Companies, or a client's
   * Suppliers), and the tab row draws each group's name and then its
   * pages. The menu never prints a group: the link is Network. The
   * eyebrow over every page in it reads Network (lib/page-framing heads
   * a page by its group only for its own register headings).
   */
  group?: string
  /**
   * Roles whose route refuses this page by name although the role holds
   * the permission (decision 177: an Admin holds everything and never
   * reads money). The menu, the + button and search drop it for them.
   */
  notForRoles?: readonly string[]
  /**
   * The permission the page behind this link actually asks for — any one
   * of them, because several routes accept either of two.
   *
   * Read off the route's own GET handler, never guessed. A link with
   * nothing here opens a page that refuses nobody: it scopes itself to
   * the caller's company and shows what that company has.
   *
   * CLAUDE.md, 2026-09-17: "A button that the route will refuse is a
   * button that lies." A menu entry makes the same promise a button
   * does, and an engineer holding two read permissions was being shown
   * forty links of his employer's administration, fifteen of which
   * answered him with a red error he could not have predicted.
   */
  needs?: readonly Permission[]
  /**
   * Where this page's own reads come from, when the page is not named
   * after the route behind it.
   *
   * The compliance desk at /dashboard/privacy reads three routes —
   * data requests, legal holds and breaches — and there is no
   * /api/privacy to mirror it. Without this, the test that reads a
   * link's permission back out of its own GET handler has nothing to
   * check the claim against, and an unchecked claim is how a menu entry
   * and the route it opens drift apart.
   *
   * Several routes where the page draws several readers' answers — the
   * bench page opens on the people for a seat that reads people, and on
   * bench profit for the finance desk that reads only money. The test
   * reads each route's gate, in this order, against `needs`.
   */
  api?: string | readonly string[]
  /**
   * The rest of what the page calls, read only to name the page when the
   * door refuses one of them. Never a gate and never an opening: the
   * menu's permission is checked against `api` alone, and the door's
   * allowlist is drawn from `api` alone, so nothing here lets anybody in.
   *
   * Sign-up walk, round five: a seat with no desk that typed the bench's
   * address was refused `/api/bench/ours` as "What you opened", because
   * the link named only the two routes its gate is read from. The page
   * calls a dozen more — its own people, holds, releases, what we need,
   * bench burn — and every one of them is the Bench page to its reader.
   */
  pageCalls?: readonly string[]
}

// UNCLASSIFIED (2026-11-12) is a firm another company wrote down: it has no
// seat, so it is never a reader and no menu is ever built for it.
export type CompanyKind = 'VENDOR' | 'CLIENT' | 'MSP' | 'GSI' | 'CONSULTANT_CORP' | 'UNCLASSIFIED'

// What the pages behind two links call beyond the route their gate is
// read from, so a refusal at any of them names the page rather than
// "What you opened" (sign-up walk, round seven, problem 10). Same reason
// as the bench's `pageCalls`.

/** The import page (/dashboard/import), reached from the Import link: every sheet it loads, maps and commits. */
const IMPORT_CALLS = ['imports', 'imports/**'] as const
/** Supplier scorecards: the scorecards, the risk and the concentration it draws. */
const SCORECARD_CALLS = ['vendors/scorecards', 'vendors/risk', 'vendors/concentration'] as const

/**
 * Pages no menu link names, opened by address, and what each is called on
 * its own heading. Read by `pageNameOf` only after every menu, so a link
 * always wins. Hand-kept and short on purpose.
 */
export const UNLINKED_PAGES: Readonly<Record<string, string>> = {
  // /dashboard/governance, headed "What is coming".
  'governance/horizon': 'What is coming',
}

/**
 * The firm's own bench page, as a vendor's Procure and an integrator's
 * Supply name it.
 *
 * Two readers, two routes. Somebody who reads people opens it on the
 * bench (`/api/bench`, consultants.read). The finance desk reads no
 * people and reads bench profit (`/api/bench/profit`), which CLAUDE.md
 * gives the owner, the admin and finance — and was not offered the link
 * at all, because the link asked only for consultants.read (bench tester,
 * 2026-10-03). `pnl.read` is the permission that names that desk: among
 * the shipped roles it is held by Owner and Finance and nobody else, and
 * the sidebar test checks that claim against `BENCH_PROFIT_DESKS` rather
 * than trusting it.
 *
 * The program office's Bench keeps consultants.read alone: an MSP has no
 * finance desk in its shipped set.
 */
const BENCH_READS = {
  needs: ['consultants.read', 'pnl.read'] as const,
  api: ['bench', 'bench/profit'] as const,
  pageCalls: ['bench/**'] as const,
} satisfies Pick<NavItem, 'needs' | 'api' | 'pageCalls'>

/**
 * What the firm pays people waiting for a project, and whether a public
 * holiday on the bench is paid (founder, 2026-10-03). Set by the owner,
 * the admin and the finance desk (`mayChangeBenchPay`), which among the
 * shipped roles are exactly the seats holding settings.manage or
 * pnl.read; the sidebar test checks that rather than trusting it. Beside
 * Bench rather than under Settings, because the finance desk sets it and
 * does not open the company's settings.
 */
/**
 * Training: the firm's skill gaps, open jobs against the bench.
 *
 * The page has a route of its own that asks nothing, and every figure on
 * it is drawn from two that do — the bench and the open jobs. A seat that
 * reads neither was offered the link and read a page of zeros that were
 * not about anything it could see: Karthik Menon, an integrator's own
 * engineer, on the worker tester's walk (2026-10-03). So the link names
 * the two routes the page is drawn from, and the sidebar test reads both
 * gates back out of their GET handlers.
 */
const TRAINING: NavItem = {
  label: 'Trainings', href: '/dashboard/training', icon: '◪',
  needs: ['consultants.read', 'requirements.read'], api: ['bench', 'requirements'],
  // Its own route, which asks nothing, is still the Training page to its
  // reader when the door refuses it (round seven, problem 10).
  pageCalls: ['training', 'training/**'],
}

/**
 * Project teams (record 120, pods): named teams a firm sells as a project.
 * A plugin, drawn only where PODS is on. A tab of Jobs, because a team is
 * sold against work, not kept like a candidate. Supplier and integrator only.
 */
const PODS: NavItem = {
  label: 'Project teams', href: '/dashboard/pods', icon: '⊞',
  needs: ['requirements.read'], pageCalls: ['pods', 'pods/**'],
}

/**
 * Public-sector proposals (record 124, plugin 5): the firm's bids, drafted from
 * its own record. A plugin, drawn only where PUBLIC_SECTOR is on. A tab of Jobs,
 * because a bid is work being sought. The same page holds the firm's Certifications panel and its portal Registrations list (record 132). Supplier and integrator only: an MSP places
 * nobody and a client only buys. The page's own route asks for submissions.read.
 */
const PROPOSALS: NavItem = {
  label: 'Proposals', href: '/dashboard/proposals', icon: '▤',
  // Supplier diversity (record 132) is a panel and a list on this same page, so its routes are this page's calls.
  needs: ['submissions.read'], pageCalls: ['proposals', 'proposals/**', 'governance/certifications', 'governance/ownership-attestations', 'diversity/**'],
}

/**
 * The firm's paperwork: its templates, and asking somebody on its books
 * for a document. Who may be asked is read off the bench and the payroll
 * (`askTheBooks` in lib/document-request, which reads /api/bench), so a
 * seat that reads neither was offered a page whose one action said
 * "Nobody to ask" — Karthik Menon, an integrator's engineer (supply's
 * worker tester, 2026-10-03). The link names the route the page's work
 * is drawn from.
 */
const PAPERWORK_READS = {
  needs: ['consultants.read'] as const,
  api: 'bench',
  // The page's own list of templates and requests (round seven, problem 10).
  pageCalls: ['documents', 'documents/**'] as const,
} satisfies Pick<NavItem, 'needs' | 'api' | 'pageCalls'>

/**
 * What Etyme bills the firm, and what the firm uses (decision 177). Plan &
 * billing is read by the Owner and Finance (`invoices.read`); its route
 * refuses an Admin by role. Usage is the Owner's (record 160).
 */
const PLAN_BILLING: NavItem = { label: 'Plan & billing', href: '/dashboard/settings/billing', icon: '$', needs: ['invoices.read'], notForRoles: ['Admin'], api: 'settings/billing', pageCalls: ['settings/billing/**', 'settings/plan'] }
// Plugins (Sharath, 2026-12-07, record 182): a Settings tab beside Integrations; Owners and Admins read, an Owner switches.
const PLUGINS: NavItem = { label: 'Plugins', href: '/dashboard/settings/plugins', icon: '⊞', needs: ['settings.manage'], api: 'settings/plugins' }
const USAGE: NavItem = { label: 'Usage', href: '/dashboard/settings/usage', icon: '◷', needs: ['settings.manage'], notForRoles: ['Admin'], api: 'settings/usage', pageCalls: ['settings/billing/caps'] }

const BENCH_PAY: NavItem = {
  label: 'Bench pay', href: '/dashboard/settings/bench-pay', icon: '◔',
  needs: ['settings.manage', 'pnl.read'], api: 'settings/bench',
}

/**
 * ── Why a link names no permission ──────────────────────────────────
 *
 * Every link either names the permission the page behind it asks for,
 * or is here with the reason it needs none.
 * `__tests__/invariants/sidebar-nav.test.ts` fails on a link that does
 * neither, and on a reason here whose route has since grown a gate.
 *
 * Four reasons, and the fourth is not a reason but a debt: a page whose
 * route asks nothing today and should. The link stays, because a menu
 * is read off its route and never ahead of it; the route's owner has
 * been told, and the entry moves to `needs` the day the gate lands.
 */
const SCOPED =
  'The route asks for no permission: it scopes itself to your company and shows what that company has.'
/**
 * Scoped, and narrowed for a seat with no desk. Sign-up walk round three
 * (2026-10-08): these routes still name no one permission, so the link
 * cannot be filtered on one, but a seat holding no desk is no longer
 * answered the company's book — tenure, budget and the org view refuse it
 * in a sentence, timesheets and contracts show it only the weeks and
 * lines that name its holder.
 */
const SCOPED_TO_A_DESK =
  'No one permission opens it: it scopes itself to your company, and a seat that sees only its own work is refused, or shown only the weeks and lines that name you.'
const ABOUT_THEM = 'It answers this person about this person.'
const ADDRESSED = 'Everybody reads what is addressed to them.'
const DRAWN_FROM = 'No route of its own: the page is drawn from routes that each check their own reader.'
const OWES_A_GATE = (owner: string) =>
  `The route asks for no permission today and should; reported to ${owner} on 2026-09-30. ` +
  'The link follows the route, so it stays until the gate lands.'

export const OPEN_TO_EVERY_SEAT: Readonly<Record<string, string>> = {
  '/dashboard': ADDRESSED,
  '/dashboard/decisions': ADDRESSED,
  '/dashboard/conversations': ADDRESSED,
  // Ask Etyme, pinned above the sections: the same door as Conversations.
  '/dashboard/conversations/etyme': ADDRESSED,
  '/dashboard/leads': SCOPED,
  '/dashboard/invitations': SCOPED,
  '/dashboard/submissions': SCOPED,
  '/dashboard/interviews': SCOPED,
  '/dashboard/loose-ends': SCOPED,
  '/dashboard/companies': SCOPED,
  '/dashboard/contacts': SCOPED,
  '/dashboard/contracts': SCOPED_TO_A_DESK,
  '/dashboard/timesheets': SCOPED_TO_A_DESK,
  '/dashboard/packets': SCOPED,
  '/dashboard/outbound-pack': SCOPED,
  '/dashboard/program': SCOPED,
  // The program by region (founder, 2026-10-27, the region map): the same
  // page and route, one tab over. A region seat reads its own region only
  // (lib/region-scope); every other seat reads every region.
  '/dashboard/program?view=regions': SCOPED,
  '/dashboard/requisitions': SCOPED,
  '/dashboard/people': SCOPED,
  '/dashboard/program/budget': SCOPED_TO_A_DESK,
  // The client's agreements with its suppliers, a tab of Suppliers since 2026-10-19.
  '/dashboard/program/agreements': SCOPED,
  '/dashboard/alumni': SCOPED,
  '/dashboard/program/org': SCOPED_TO_A_DESK,
  '/dashboard/tenure': SCOPED_TO_A_DESK,
  '/dashboard/identity': SCOPED,
  '/dashboard/reports': DRAWN_FROM,
  '/dashboard/scorecards': DRAWN_FROM,
  '/dashboard/my-standing': DRAWN_FROM,
  '/dashboard/my-work': ABOUT_THEM,
  '/dashboard/my-work/paperwork': ABOUT_THEM,
  '/dashboard/my-work/commissions': ABOUT_THEM,
  '/dashboard/my-page': ABOUT_THEM,
  '/dashboard/my-benches': ABOUT_THEM,
  '/dashboard/my-data': ABOUT_THEM,
  // Every seat reads the lines; what each person is paid is withheld
  // from a seat without consultants.cost (lib/money/pay-visibility).
  '/dashboard/contracts?side=buy': SCOPED_TO_A_DESK,
}

/** Why this link needs no permission, or null where it should name one. */
export function openBecause(href: string): string | null {
  return OPEN_TO_EVERY_SEAT[href] ?? OPEN_TO_EVERY_SEAT[href.split('?')[0]] ?? null
}

/**
 * ── Nine links, and a process step is a tab ──────────────────────────
 *
 * The founder, 2026-10-19 ("Nine links, no flip, and every first screen
 * names a person"): "left navigation is also exhaustive … [it] will
 * scare anyone from our app." The table carried 133 labels and a
 * supplier's owner read about forty. So a menu entry is now a noun on the
 * person's desk — Jobs, Candidates, Timesheets, the money document, the
 * people, the firms, Settings — and every page that was a neighbor is a
 * tab inside that noun's page.
 *
 * In this table each of the nine is a section with `tabbed` set: its
 * `label` is the one link the menu prints, and its `items` are the tabs
 * on its pages, in order, the noun's own page first. The link opens the
 * first tab this seat may open. Tabs are items rather than a list beside
 * them on purpose: every reader of this table — the eyebrow over a page
 * (lib/page-framing), the door for a seat with no desk, `mayOpen`, the +
 * button, ⌘K and a refusal's page name — already reads `items`, so a
 * page folded into a tab keeps its permission, its door and its name,
 * and folding a link opens nothing and closes nothing.
 *
 * Nothing behind the menu is deleted. Every page keeps its address.
 *
 * The worker's "You" is the one section that is not tabbed: it was
 * already five links (founder: "Unchanged") and is drawn as a list under
 * its heading, wherever it is appended.
 *
 * `href` is typed as `string` because a few destinations carry a query
 * (`?side=sell`) and Next.js typedRoutes would reject them.
 */

/**
 * Ask Etyme — the first of the nine on every menu (founder, 2026-10-12,
 * "Ask Etyme is the app"). A chat with the record at
 * /dashboard/conversations/etyme; the chat is conversation's.
 *
 * Ask Etyme and Conversations are one entry (founder, 2026-10-19): the
 * link opens the conversations page with Ask Etyme as its first row and
 * the other threads in the column beside it, so Conversations is Ask
 * Etyme's second page and no longer a link of its own. Neither asks for
 * a permission; everybody reads what is addressed to them.
 */
export const ASK_ETYME_HREF = '/dashboard/conversations/etyme'
/** The icon value the sidebar draws as the Etyme mark (components/logo), not an emoji. */
export const ETYME_MARK_ICON = 'etyme-mark'
// Its page reads the seat's saved thread and its greeting from one route.
export const ASK_ETYME: NavItem = { label: 'Ask Etyme', href: ASK_ETYME_HREF, icon: ETYME_MARK_ICON, api: ['conversations/twin', 'conversations/one-card'] }
const CONVERSATIONS: NavItem = { label: 'Conversations', href: '/dashboard/conversations', icon: '💬' }
const ASK_ETYME_SECTION: NavSection = { label: 'Ask Etyme', tabbed: true, items: [ASK_ETYME, CONVERSATIONS] }

/**
 * The Ask Etyme entry on this menu, or nothing: one entry wherever the
 * menu has Ask Etyme, its conversations, or a worker's own work (since
 * 2026-10-19 Ask Etyme answers a worker about her own weeks, papers and
 * chain — conversation's `twin/worker`). Read by the header, the landing
 * and the tests; the sidebar draws it as the first of the nine.
 */
export function pinnedOn(sections: readonly NavSection[]): NavItem[] {
  const has = (href: string) => sections.some((s) => s.items.some((i) => i.href === href))
  return has(ASK_ETYME_HREF) || has('/dashboard/conversations') || has('/dashboard/my-work') ? [ASK_ETYME] : []
}

/**
 * Where a seat lands after signing in and through the demo door (founder,
 * 2026-10-12, "Ask Etyme is the app"): in Ask Etyme, wherever the seat's
 * own menu has it, which since 2026-10-19 is every menu — a firm's,
 * because the greeting there is its work, and a worker's, because the
 * greeting there is her week. Anybody else lands where lib/console-home
 * says. One answer, read by the sign-in landing (components/desk-home)
 * and the demo door (app/api/demo).
 *
 * Today, the second of the nine, still opens the firm's own tables, one
 * click from the chat.
 */
export function landingFor(reader: Reader & { seatedAtClient?: string | null; region?: string | null }): string {
  // A firm that chose the decision queue as home lands its working seats there (→ 107),
  // except a seat the queue would refuse: one that reads a single region,
  // which lands where it always did (Ask Etyme, narrowed to its region).
  if (reader.homePage === 'DECISIONS' && !reader.region) {
    const home = consoleHome(reader).href
    if (home === DECISIONS_HOME) return home
  }
  const menu = getNavForKind(reader.kind ?? null, Boolean(reader.isConsultant), {
    worker: reader.worker,
    permissions: reader.permissions ?? undefined,
    seatedAtClient: reader.seatedAtClient ?? (reader.seated ? 'a client' : null),
    // A region seat lands in Ask Etyme too, which narrows to its region (conversation, d0f8d2161).
    region: reader.region ?? null,
  })
  return pinnedOn(menu).length > 0 ? ASK_ETYME_HREF : consoleHome(reader).href
}

// ── Every page a menu names, once ───────────────────────────────────
//
// Each page is written once and placed under the noun it belongs to on
// each party's menu, so a page's permission is one fact wherever it is
// reached from. The permission beside each is read off the GET handler
// of the route behind it; `__tests__/invariants/sidebar-nav.test.ts`
// reads every one back out of that route.

/**
 * The program by region (founder, 2026-10-27, "go ahead and build this",
 * on the region map). A tab of the client's Today, because it is the
 * program page read a different way, never a second dashboard: one row
 * per region for a reader over the whole program, and the hiring
 * managers of one region for a seat scoped to it. The view is demand's
 * (app/dashboard/program); the scope is lib/region-scope.
 */
export const BY_REGION_HREF = '/dashboard/program?view=regions'
const BY_REGION: NavItem = { label: 'By region', href: BY_REGION_HREF, icon: '◫' }

/**
 * The whole menu of a seat that reads one region. Every other link opens
 * a page whose route reads every region, and the region door refuses
 * those (lib/region-scope), so offering them would be a menu that lies.
 * It grows as routes declare that they narrow to a region: Ask Etyme
 * (conversation, d0f8d2161), first as on every menu; Today and By region
 * (demand, f451be56e).
 */
const REGION_NAV: NavSection[] = [
  ASK_ETYME_SECTION,
  { label: 'Today', tabbed: true, items: [{ label: 'Today', href: '/dashboard/program', icon: '◉' }, BY_REGION] },
]

/** The firm's own tables. "Needs attention" and "Notifications" left the menu on 2026-10-12 and 10-13: Ask Etyme's greeting is that list, and its mark carries the number. */
const TODAY_PAGE: NavItem = { label: 'Today', href: '/dashboard', icon: '◉' }
const REPORTS: NavItem = { label: 'Reports', href: '/dashboard/reports', icon: '▨' }
// Gated on margin.read — a Recruiter role deliberately cannot see what a placement earns.
const PROFITABILITY: NavItem = { label: 'Profitability', href: '/dashboard/profitability', icon: '◑', needs: ['margin.read', 'pnl.read'] }
// Rate progression is how trust is carried where markup is not disclosed (Addendum D).
const RATE_HISTORY: NavItem = { label: 'Rate history', href: '/dashboard/rate-history', icon: '↻', needs: ['rates.read'] }
// A scorecard the supplier cannot see is a blacklist with better manners.
const OUR_SCORECARD: NavItem = { label: 'Our scorecard', href: '/dashboard/my-standing', icon: '◈', pageCalls: ['me/scorecard'] }

/** The job requests a supplier is working. "Jobs" on the menu, the founder's word of 2026-10-19; the machine name stays requirements. */
const JOBS: NavItem = { label: 'Jobs', href: '/dashboard/requirements', icon: '◈', needs: ['requirements.read'] }
const LEADS: NavItem = { label: 'Leads', href: '/dashboard/leads', icon: '⌁', pageCalls: ['openings', 'openings/**'] }
/** What people asked on the firm's own public page (record 102, item 1). Only a staffing firm's page has an Ask box, so only a supplier's menu has the tab. */
const QUESTIONS: NavItem = { label: 'Questions', href: '/dashboard/page-asks', icon: '?', needs: ['submissions.create'], pageCalls: ['page-asks', 'page-asks/**'] }
const SHARED_WITH_YOU: NavItem = { label: 'Shared with you', href: '/dashboard/invitations', icon: '✉' }

/**
 * Who was put forward, and the rounds they sit. "Submissions" on every
 * menu since 2026-11-03 (founder: "Candidates = submissions"; "hiring
 * managers also see submissions as submissions or applications").
 */
const SUBMISSIONS: NavItem = { label: 'Submissions', href: '/dashboard/submissions', icon: '◇' }
const INTERVIEWS: NavItem = { label: 'Interviews', href: '/dashboard/interviews', icon: '◷' }

const TIMESHEETS: NavItem = { label: 'Timesheets', href: '/dashboard/timesheets', icon: '▦' }
const EXPENSES: NavItem = { label: 'Expenses', href: '/dashboard/expenses', icon: '◫', needs: ['invoices.read'] }
const ROLLOFF: NavItem = { label: 'Rolloff', href: '/dashboard/rolloff', icon: '⚠', needs: ENDING_SOON_READERS }

// "Bills", not "Invoices": the firm is the one billing here, and the
// party who issues a document names it (CLAUDE.md, "Bill, invoice
// receipt, payroll"). A client's own menu reads "Invoice receipts".
const BILLS: NavItem = { label: 'Bills', href: '/dashboard/invoices', icon: '▧', needs: ['invoices.read'] }
// /api/ar and /api/ap open for invoices.read (RECEIVABLE and PAYABLE in
// lib/money/desks), which the Accounts Receivable, AP & Payroll and
// Finance desks all hold.
const AR: NavItem = { label: 'AR', href: '/dashboard/ar', icon: '◧', needs: ['invoices.read'] }
// What a supplier's own sub-vendors sent it: its invoice receipts, and what is owed on them.
const AP: NavItem = { label: 'AP', href: '/dashboard/ap', icon: '◨', needs: ['invoices.read'] }
const PAYROLL: NavItem = { label: 'Payroll', href: '/dashboard/payroll', icon: '▩', needs: ['payroll.read'] }
// What a recruiter earned on a placement.
const COMMISSIONS: NavItem = { label: 'Commissions', href: '/dashboard/payroll/commissions', icon: '◈', needs: ['payroll.read'] }
// Each billing consultant's month, from timesheet owed to closed (record 107, Flow B).
// Its route opens for payroll.read (app/api/money-loop/door).
const MONEY_LOOP: NavItem = { label: 'Timesheet to payment', href: '/dashboard/money-loop', icon: '◫', needs: ['payroll.read'] }

/**
 * The firm's own people, its candidates: the register first, the bench
 * beside it. "Candidates" since 2026-11-03 (founder: "People =
 * candidates"); "People" is nobody's word at a staffing firm.
 */
const CANDIDATES: NavItem = { label: 'Candidates', href: '/dashboard/consultants', icon: '◌', needs: ['consultants.read'] }
const BENCH: NavItem = { label: 'Bench', href: '/dashboard/bench', icon: '◎', ...BENCH_READS }
const CHECK_INS: NavItem = { label: 'Bench check-ins', href: '/dashboard/texts', icon: '✆', needs: CHECK_IN_READERS }

/**
 * The firms it trades with: the register, the firms it buys from and the
 * people at them. `/api/suppliers` is scoped to the caller as the buyer,
 * which is what a prime with sub-vendors under it reads. Both lines of a
 * contract and the order they draw down are a link of their own since
 * 2026-11-03 (Contracts, below).
 */
const COMPANIES: NavItem = { label: 'Companies', href: '/dashboard/companies', icon: '▣' }
const SUPPLIERS: NavItem = { label: 'Suppliers', href: '/dashboard/suppliers', icon: '⬡', needs: ['vendors.read', 'requirements.read', 'payments.record'] }
const CONTACTS: NavItem = { label: 'Contacts', href: '/dashboard/contacts', icon: '☎' }
/** The companies a firm sells to: Companies, opened on its Customer filter (owner, 2026-11-25). */
const CUSTOMERS: NavItem = { label: 'Customers', href: '/dashboard/companies?show=customers', icon: '◆' }
/** Group outreach to companies the firm already trades with (record 117): one letter, one yes. Not a client's: a client only buys. */
const OUTREACH: NavItem = {
  label: 'Outreach', href: '/dashboard/companies/outreach', icon: '✉', needs: ['vendors.read'], api: 'outreach/batches', pageCalls: ['outreach/preview', 'outreach/batches/**'],
}
const SELL_CONTRACTS: NavItem = { label: 'Sell contracts', href: '/dashboard/contracts?side=sell', icon: '▤' }
const BUY_CONTRACTS: NavItem = { label: 'Buy contracts', href: '/dashboard/contracts?side=buy', icon: '▥' }
const POS: NavItem = { label: 'POs', href: '/dashboard/purchase-orders', icon: '▤', needs: ['invoices.read'] }
// Only computable where somebody buys from several firms for one program.
const SUPPLIER_SCORECARDS: NavItem = { label: 'Supplier scorecards', href: '/dashboard/scorecards', icon: '◈', pageCalls: SCORECARD_CALLS }

/**
 * Settings: the things set up once, the paperwork and the governance
 * (founder: "Paperwork, Governance, Team → Settings"). The page itself
 * asks settings.manage for the read since 2026-09-21; a seat without it
 * opens the first of these tabs it may.
 */
const SETTINGS: NavItem = { label: 'Settings', href: '/dashboard/settings', icon: '⚙', needs: ['settings.manage'] }
/**
 * The client's own codes: the company code, the kinds of cost object and
 * each cost center's profit center. Kept by Finance or the Owner, or by
 * the AP clerk where no Finance seat exists (`mayMaintainCodes`), none of
 * whom need open the company's settings page. The link is offered by the
 * two permissions those seats can hold; the route then answers any other
 * seat in a sentence naming who sets the codes.
 */
const COST_CENTERS: NavItem = {
  label: 'Cost centers', href: '/dashboard/settings/cost-centers', icon: '▦',
  needs: ['codes.manage', 'payments.record'], api: 'settings/codes',
}
/**
 * Where people work, who hires there, and which approved suppliers fill
 * jobs there (founder, 2026-10-28). Read by whoever sets the company up
 * and by Procurement, who names the suppliers at each site; the route
 * behind it asks for either.
 */
const SITES: NavItem = {
  label: 'Sites', href: '/dashboard/settings/sites', icon: '⌖',
  needs: ['settings.manage', 'vendors.manage'], api: 'settings/locations', pageCalls: ['settings/locations/**'],
}
/**
 * Who leads what, and where (founder, 2026-11-09, "Team structure is one
 * tree the Owner draws"): the company's departments, regions, sites and
 * teams, each with its lead. The Owner and the Admin only; the route asks
 * settings.manage for the read and for every change.
 */
const TEAM_STRUCTURE: NavItem = {
  label: 'Team structure', href: '/dashboard/settings/team-structure', icon: '⌬',
  needs: ['settings.manage'], api: 'settings/team-structure', pageCalls: ['settings/team-structure/**'],
}
/**
 * How the company's people sign in (founder, 2026-11-11, "Enterprise
 * identity"): directory only, invited people only, or both, the company's
 * directory, SCIM, groups and roles, and the identity activity. The Owner
 * sets it and the Admin reads it; the routes ask the role by name, and both
 * hold settings.manage.
 */
const SIGN_IN: NavItem = {
  label: 'Sign-in', href: '/dashboard/settings/sign-in', icon: '⚷',
  needs: ['settings.manage'], api: 'settings/sign-in/overview', pageCalls: ['settings/sign-in/**', 'mock-directory/**'],
}
// Who is seated here and what each may do; `/api/access` gates its read on governance.read.
const USERS: NavItem = { label: 'Users & permissions', href: '/dashboard/access', icon: '⚿', needs: ['governance.read'] }
// Five onboardings, derived live from what exists, read by the seats that bring each party on.
const SETUP: NavItem = { label: 'Setup', href: '/dashboard/onboarding', icon: '☑', needs: SETS_UP_A_PARTY, api: 'onboarding/readiness' }
/**
 * The records import (founder's first-day list, fault 22): it loads
 * contractors, suppliers, sites and other records from a sheet, and never
 * teams or who leads them, which Team structure reads from a directory.
 * Two verbs for two things, so the label says which one this is.
 * Any one kind of sheet this seat may load opens it.
 */
export const IMPORT_RECORDS_LABEL = 'Import records'
const IMPORT: NavItem = { label: IMPORT_RECORDS_LABEL, href: '/dashboard/data', icon: '⤓', needs: IMPORT_PERMISSIONS, api: 'imports/sheets', pageCalls: IMPORT_CALLS }
// The journal out to their books, and the statement back against ours. Money, so read by the seats that read money.
const INTEGRATIONS: NavItem = { label: 'Integrations', href: '/dashboard/integrations', icon: '⇄', needs: ['invoices.read'], api: 'integrations/export' }
/**
 * What Etyme did on the company's behalf, and who asked (founder's
 * first-day list, fault 19, 2026-11-13). The tab read "Automation", which
 * promised a switchboard; the page is a log. One constant, so the word is
 * one change. The address, the key and the file names do not move.
 */
export const ACTIVITY_LOG_LABEL = 'Activity log'
const AUTOMATION: NavItem = { label: ACTIVITY_LOG_LABEL, href: '/dashboard/automation', icon: '⚙', needs: ['governance.read'] }
/**
 * Who owns the company, passing ownership and the Owner rules (founder,
 * 2026-11-11). Read by its Owners and Admins, which the route asks by role
 * name; both, and no other shipped role, hold settings.manage. A pill of
 * its own since the first-day list (fault 20): it was a link in a sentence.
 */
const OWNERS: NavItem = { label: 'Owners', href: '/dashboard/settings/owners', icon: '♔', needs: ['settings.manage'] }
const PAPERWORK: NavItem = { label: 'Paperwork', href: '/dashboard/documents', icon: '▪', ...PAPERWORK_READS }
/** A queue, not a report: the loose ends of the firm's placements. */
const MISSING_PAPERWORK: NavItem = { label: 'Missing paperwork', href: '/dashboard/loose-ends', icon: '⛓' }
const DOCUMENT_REQUESTS: NavItem = { label: 'Document requests', href: '/dashboard/packets', icon: '◱' }
// The other direction: a supplier spends as much time being screened as screening.
const SCREENING_PACKS: NavItem = { label: 'Screening packs', href: '/dashboard/outbound-pack', icon: '◲' }
const COMPLIANCE: NavItem = { label: 'Compliance', href: '/dashboard/compliance', icon: '◆', needs: ['governance.read'] }
// The start checklists and the posted-notice log, children of Compliance. The longest matching path wins in activeHref, so Compliance does not light up on them.
const CHECKLISTS: NavItem = { label: 'Checklists', href: '/dashboard/compliance/checklists', icon: '☑', needs: ['assignments.read'], api: 'compliance/checklist-items' }
const NOTICES: NavItem = { label: 'Notices', href: '/dashboard/compliance/notices', icon: '▤', needs: ['governance.read'], api: 'compliance/notice-postings' }
const CHECK_QUEUE: NavItem = { label: 'Check queue', href: '/dashboard/checks', icon: '⊙', needs: ['submissions.read'], api: 'checks/queue' }
// /api/blacklist opens for anybody who deals with people or suppliers (MAY_READ), the compliance officer included.
const DNR_LIST: NavItem = { label: 'DNR list', href: '/dashboard/blacklist', icon: '⊘', needs: ['consultants.read', 'vendors.read', 'governance.read'] }
/**
 * What is held about a person, and what they may ask for. The compliance
 * officer's queue of requests, holds and incidents (all three reads are
 * governance.read), and the reader's own record, which every signed-in
 * person has: a client's AP clerk as much as a consultant. Somebody who
 * already reads "Your data" under "You" is not shown it twice; see
 * getNavForKind.
 */
const DATA_REQUESTS: NavItem = { label: 'Data requests', href: '/dashboard/privacy', icon: '⚖', needs: ['governance.read'], api: 'data-requests' }
const YOUR_DATA_HERE: NavItem = { label: 'Your data', href: '/dashboard/my-data', icon: '⛁' }

const tabbed = (label: string, items: NavItem[]): NavSection => ({ label, tabbed: true, items })

/** Tabs that sit in one group of a section's tab row. */
const inGroup = (group: string, items: NavItem[]): NavItem[] => items.map((i) => ({ ...i, group }))

/**
 * The three groups of Settings' tab row (founder's first-day list, fault
 * 20, 2026-11-13): twelve flat pills became People, Company and Records,
 * the way Network and Contracts already read. A role sees only the pills
 * it may open, so only the groups that hold one.
 */
export const SETTINGS_GROUPS = ['People', 'Company', 'Bench policy', 'Records'] as const

/**
 * A supplier's, integrator's and MSP's Settings. The papers' working pages
 * left it for Contracts on 2026-11-04 (founder: "Should the paperwork be
 * connected to contracts — why is it navigationally independent?"); the
 * DNR list and the activity log stay, and Papers you require is the setup
 * checklist's item. The Settings link still opens the company's own
 * settings page first where the seat may open it (`menuOf`).
 */
const FIRM_SETTINGS: NavItem[] = [
  ...inGroup('People', [USERS, TEAM_STRUCTURE, OWNERS, SIGN_IN]),
  ...inGroup('Company', [SETTINGS, SETUP, COST_CENTERS, SITES, INTEGRATIONS, PLUGINS, IMPORT, PLAN_BILLING, USAGE]),
  // Bench policy (owner via Pax, 2026-12-01): bench pay and holiday pay on
  // the bench are fixed policy, set once, beside the firm's other policies.
  // The check-ins log is operations and stays on the Bench tab bar.
  ...inGroup('Bench policy', [BENCH_PAY]),
  ...inGroup('Records', [AUTOMATION, DATA_REQUESTS, YOUR_DATA_HERE, DNR_LIST]),
]

/**
 * ── Network: the master data a firm keeps ───────────────────────────
 *
 * The founder, 2026-11-04: "Also bring all master data under network
 * hierarchy." The master data is what the documentation split named on
 * 2026-09-30: the business partners (customers and suppliers) and the
 * consultants. So the two lists every firm keeps are one link, Network,
 * after the money and before Settings, and inside it two groups: the
 * people it keeps (Candidates) and the firms it trades with. Each group
 * opens on its own register, named after the group, so the tab row reads
 * "Candidates: Bench · Bench check-ins · … | Companies: Suppliers · Contacts"
 * with the group's name as the link to its register. Sites stay under
 * Settings: a site is the firm's own place and a setup item, not its
 * network.
 */
const FIRM_CANDIDATES = inGroup('Candidates', [CANDIDATES, BENCH, CHECK_INS, TRAINING])
const FIRM_COMPANIES = inGroup('Companies', [COMPANIES, SUPPLIERS, CUSTOMERS, CONTACTS, OUTREACH])

/**
 * A firm's contracts, a link of its own between Submissions and
 * Timesheets (founder, 2026-11-03: "a utility for contracts on sell side
 * or buy where documentation happens and hiring happens, followed by
 * timesheet and expense submit"). Sell, the line that bills the client
 * or the prime; Buy, the line that pays a sub-vendor or the firm's own
 * employee; and the orders beside them.
 */
const FIRM_CONTRACTS: NavItem[] = [
  ...inGroup('Contracts', [SELL_CONTRACTS, BUY_CONTRACTS, POS]),
  // Paperwork is a tab of Contracts, not a thing of its own (founder,
  // 2026-11-04): a paper lives on the line, on the side it protects. The
  // firm's own Paperwork page first, then HR's working lists beside it.
  ...inGroup('Paperwork', [PAPERWORK, MISSING_PAPERWORK, DOCUMENT_REQUESTS, SCREENING_PACKS, COMPLIANCE, CHECKLISTS, NOTICES, CHECK_QUEUE]),
]

/**
 * The money, in the founder's process order (2026-11-04: "Billing (AR),
 * Invoice Receipt (AP), Payment in, Payment out and Payroll"). Bills is
 * what the firm issues upward, with AR, where what came in is recorded:
 * there is no separate payments page, so "Payments in" is the AR page in
 * its own word. Invoice receipts is what it receives from below, the AP
 * page, where what went out is recorded, "Payments out" by the same
 * reading. Payroll is a link of its own, because it is neither a bill
 * nor an invoice receipt: the party who issues a document names it.
 */
const FIRM_BILLS: NavItem[] = [BILLS, AR]
const FIRM_RECEIPTS: NavItem[] = [AP]
const FIRM_PAYROLL: NavItem[] = [PAYROLL, COMMISSIONS, MONEY_LOOP]

/**
 * A staffing vendor: Ask Etyme · Today · Network · Jobs · Submissions ·
 * Contracts · Timesheets · Bills · Invoice receipts · Payroll · Settings
 * — the master data first, then the process in the founder's order
 * (2026-11-04). A bench vendor reads every one of them: prime, sub-vendor
 * and bench are positions on a deal, never a kind, and nothing here reads
 * a firm's posture.
 */
const VENDOR_NAV: NavSection[] = [
  ASK_ETYME_SECTION,
  tabbed('Today', [TODAY_PAGE, REPORTS, PROFITABILITY, RATE_HISTORY, OUR_SCORECARD]),
  tabbed('Network', [...FIRM_CANDIDATES, ...FIRM_COMPANIES]),
  tabbed('Jobs', [JOBS, LEADS, QUESTIONS, SHARED_WITH_YOU, PODS, PROPOSALS]),
  tabbed('Submissions', [SUBMISSIONS, INTERVIEWS]),
  tabbed('Contracts', FIRM_CONTRACTS),
  tabbed('Timesheets', [TIMESHEETS, EXPENSES, ROLLOFF]),
  tabbed('Bills', FIRM_BILLS),
  tabbed('Invoice receipts', FIRM_RECEIPTS),
  tabbed('Payroll', FIRM_PAYROLL),
  tabbed('Settings', FIRM_SETTINGS),
]

/**
 * An integrator: the supplier's eleven. No Leads: a GSI's demand arrives
 * through the client relationship it already has, not through a capture
 * form. Its Candidates are its own employees, rolling off one project and
 * onto the next — checked first on a job request before a role reaches a
 * sub-vendor (match-engine.ts: this company's own bench and nobody
 * else's).
 */
const GSI_NAV: NavSection[] = [
  ASK_ETYME_SECTION,
  tabbed('Today', [TODAY_PAGE, REPORTS, PROFITABILITY, RATE_HISTORY, OUR_SCORECARD]),
  tabbed('Network', [...FIRM_CANDIDATES, ...FIRM_COMPANIES]),
  tabbed('Jobs', [JOBS, SHARED_WITH_YOU, PODS, PROPOSALS]),
  tabbed('Submissions', [SUBMISSIONS, INTERVIEWS]),
  tabbed('Contracts', FIRM_CONTRACTS),
  tabbed('Timesheets', [TIMESHEETS, EXPENSES, ROLLOFF]),
  tabbed('Bills', FIRM_BILLS),
  tabbed('Invoice receipts', FIRM_RECEIPTS),
  tabbed('Payroll', FIRM_PAYROLL),
  tabbed('Settings', FIRM_SETTINGS),
]

/**
 * An MSP: the supplier's, with no Payroll, its Network holding Companies alone. An MSP runs the program and
 * places nobody (CLAUDE.md, "Etyme runs the program"): it holds no bench
 * and no consultants of its own, and its own setup tells it so (sign-up
 * walk, round five, problem 21), so the menu offers no Candidates with
 * nothing behind it. No payroll and no commission run either: it pays
 * nobody and is paid a fee on the program. The supplier base it manages
 * and how each firm scores are under Network, in Companies.
 *
 * What is deliberately not here: the client's own program screens. An
 * MSP acts inside a client's program through a seat the client grants
 * it, and then reads the client's menu (`seatedAtClient`).
 */
const MSP_NAV: NavSection[] = [
  ASK_ETYME_SECTION,
  tabbed('Today', [TODAY_PAGE, REPORTS, PROFITABILITY, RATE_HISTORY]),
  // Companies alone: an MSP keeps no candidates of its own.
  tabbed('Network', inGroup('Companies', [COMPANIES, SUPPLIERS, SUPPLIER_SCORECARDS, CUSTOMERS, CONTACTS, OUTREACH])),
  tabbed('Jobs', [JOBS, SHARED_WITH_YOU]),
  tabbed('Submissions', [SUBMISSIONS, INTERVIEWS]),
  tabbed('Contracts', FIRM_CONTRACTS),
  tabbed('Timesheets', [TIMESHEETS, EXPENSES, ROLLOFF]),
  tabbed('Bills', FIRM_BILLS),
  tabbed('Invoice receipts', FIRM_RECEIPTS),
  // No Bench policy: an MSP carries nobody between projects.
  tabbed('Settings', FIRM_SETTINGS.filter((i) => i.group !== 'Bench policy')),
]

/**
 * A consultant is a person, not a company: Ask Etyme, and the pages that
 * belong to a person rather than to a firm.
 *
 * The routes a worker's own pages call are named on each link with
 * `api`, because a seat with no desk is let through to nothing else
 * (`lib/deskless-door`, sign-up walk round four): the door reads the
 * routes a desk-less seat may open off the links its menu shows it, and
 * these pages are named after no route of their own. Each entry is a
 * route under src/app/api, a `*` standing for one id;
 * `__tests__/invariants/deskless-one-door.test.ts` fails on one that
 * names no route.
 */
const MY_WORK_READS = [
  'me', 'me/work', 'me/pipeline', 'me/resumes', 'me/benches', 'me/interviews/*/respond',
  'me/papers', 'documents/*/sign', 'documents/*/upload', 'timesheets/*/submit',
  // A worker files their own expense from Your work (2026-10-20). The route
  // scopes a seat with no role at the firm to the caller's own lines.
  'expenses',
] as const
/**
 * The routes behind "Your terms", which has no fixed address to carry
 * them: the page is keyed on the submission waiting on its terms.
 */
export const YOUR_TERMS_READS = ['submissions/*/terms'] as const
/**
 * The routes behind "Your commissions": the person's own commission rows
 * (supply's GET /api/me/commissions), which answer the person about
 * themselves and nobody else.
 */
export const YOUR_COMMISSIONS_READS = ['me', 'me/commissions'] as const
/**
 * What a person earns in commission, on their own page (2026-11-08). A
 * link of its own in the firm's menu, under Accounting, for a seat whose
 * person earns commission at this firm and cannot already read every
 * commission under Payroll.
 */
export const YOUR_COMMISSIONS: NavItem = {
  label: 'Your commissions', href: '/dashboard/my-work/commissions', icon: '◈', api: YOUR_COMMISSIONS_READS,
}

const MY_PAPERWORK_READS = ['me', 'me/papers', 'documents/*/sign', 'documents/*/upload'] as const

const YOUR_WORK: NavItem = { label: 'Your work', href: '/dashboard/my-work', icon: '◉', api: MY_WORK_READS }
// /dashboard/my-page IS the self-service editor (headline, intro,
// skills) plus the public-page toggle. Never /dashboard/consultants,
// which is a firm's register gated on consultants.read.
const YOUR_PAGE: NavItem = { label: 'Your page', href: '/dashboard/my-page', icon: '◐', api: ['me', 'me/portfolio', 'me/portfolio/write'] }
const WHO_HAS_YOU: NavItem = { label: 'Who has you', href: '/dashboard/my-benches', icon: '◈', api: ['me', 'me/benches', 'me/benches/*/respond'] }
// What is held about them, and the two things they can ask for: a copy, or to be forgotten.
const YOUR_DATA: NavItem = { label: 'Your data', href: '/dashboard/my-data', icon: '⛁', api: ['me', 'me/data', 'me/papers', 'data-requests/*/withdraw'] }
// What is still being asked of her, with the day each runs out. Every
// chase letter names this page. "Your paperwork", never "Paperwork" — a
// firm's own documents are "Paperwork" and a reader who is both a worker
// and staff at a firm reads both menus at once.
const YOUR_PAPERWORK: NavItem = { label: 'Your paperwork', href: '/dashboard/my-work/paperwork', icon: '▫', api: MY_PAPERWORK_READS }

const YOURS: NavItem[] = [YOUR_WORK, YOUR_PAGE, WHO_HAS_YOU, YOUR_DATA, YOUR_PAPERWORK]

const CONSULTANT_NAV: NavSection[] = [
  // Ask Etyme answers her about her own work (2026-10-19). No
  // Conversations page of her own: a consultant's notices reach her by
  // email, and Ask Etyme is her one thread.
  { label: 'Ask Etyme', tabbed: true, items: [ASK_ETYME] },
  { label: 'You', items: [...YOURS] },
]

/**
 * The You hat at a firm (founder, 2026-11-03): Ask Etyme, with the
 * threads addressed to the person, and their own five pages. None of
 * the firm's links.
 */
const YOU_HAT_NAV: NavSection[] = [
  ASK_ETYME_SECTION,
  { label: 'You', items: [...YOURS] },
]

/**
 * A company of one: Ask Etyme · Your work · Timesheets · Bills ·
 * Contracts · Paperwork · Settings. Seven: she has no jobs and no
 * candidates.
 *
 * Colleen Byrne is an ICU travel nurse paid corp-to-corp through Byrne
 * Critical Care LLC. She is the person **and** the firm, so her own pages
 * are inside her seven rather than in a "You" appended after them: Your
 * work opens on her week, her page and who has her beside it; her
 * firm's paperwork and her own sit side by side under Paperwork, named
 * apart ("Company paperwork", "Your paperwork") because on this menu
 * alone the firm and the person are the same human. Nothing about a
 * bench, a pipeline or a recruiter's commission.
 */
const SOLO_NAV: NavSection[] = [
  ASK_ETYME_SECTION,
  tabbed('Your work', [YOUR_WORK, YOUR_PAGE, WHO_HAS_YOU]),
  tabbed('Timesheets', [TIMESHEETS, EXPENSES]),
  // What came back and what is late. For somebody invoicing one or two
  // firms this is the whole of finance.
  tabbed('Bills', [BILLS, AR]),
  tabbed('Contracts', [{ label: 'Contracts', href: '/dashboard/contracts', icon: '▤' }, POS]),
  tabbed('Paperwork', [
    { label: 'Company paperwork', href: '/dashboard/documents', icon: '▪', ...PAPERWORK_READS },
    YOUR_PAPERWORK,
    // Her own standing as a supplier: insurance, license, the certificate somebody will ask for before she starts.
    COMPLIANCE,
  ]),
  tabbed('Settings', [SETTINGS, YOUR_DATA]),
]

/**
 * A client: Ask Etyme · Today · Network · Jobs · Submissions · Contracts ·
 * Timesheets · Invoice receipts · Settings, nine: no Bills and no Payroll,
 * because it sells nothing and employs no contractor —
 * the process order, then the two lists it keeps (founder, 2026-11-03).
 *
 * A client only buys, so its money noun is what it receives: invoice
 * receipts, what is owed on them, the budget they draw down and the
 * orders that carry the ceiling. No AR and no payroll: nobody owes a
 * client money for contract labor, and the supplier employs the
 * contractor. Its Contracts are its buy side, one row per person placed,
 * with who is ending soon, who has gone and the time limit. Its
 * Candidates are its memory of people it would like to reach out to —
 * one row per human across every supplier, never one per submission,
 * with the stars and the recent engagements.
 */
const CLIENT_NAV: NavSection[] = [
  ASK_ETYME_SECTION,
  // Reports, under Accounting after Payables (2026-11-12): a client's
  // Reports reads its own book, what it owes its suppliers, paid and due,
  // and the 90-day forecast of it, and never a margin (money, 3c65fae1e).
  // No Profitability: a client sells nothing.
  tabbed('Today', [{ label: 'Today', href: '/dashboard/program', icon: '◉' }, BY_REGION, REPORTS]),
  // Network (founder, 2026-11-04): its memory of people, and the firms
  // it buys from with the people at them. Above Jobs ("Network can stay
  // above the jobs"): the master data first, the process after it.
  tabbed('Network', [
    // Its memory of people it would like to reach out to (founder,
    // 2026-11-03): everybody put in front of it, the ones it starred, its
    // recent engagements, each with "Ask for them". Opens on the first
    // filter in the reader's order that has rows, Favorites first (demand,
    // a1a67e31f), so it is never empty where anybody was ever put forward.
    ...inGroup('Candidates', [{ label: 'Candidates', href: '/dashboard/people', icon: '◍' }]),
    ...inGroup('Suppliers', [
      SUPPLIERS,
      CONTACTS,
      { label: 'Agreements', href: '/dashboard/program/agreements', icon: '▤' },
      // Only computable here: no supplier can work these out about itself.
      SUPPLIER_SCORECARDS,
    ]),
  ]),
  // One entry for a job, at every stage: the stage is a filter on the
  // screen, never a fork in the menu (raised twice by the founder).
  tabbed('Jobs', [{ label: 'Jobs', href: '/dashboard/requisitions', icon: '⊞', pageCalls: ['requirements', 'requirements/**'] }]),
  // What suppliers put forward, waiting to be looked at; the list
  // defaults to what was sent TO the caller.
  tabbed('Submissions', [SUBMISSIONS, INTERVIEWS]),
  // "Contracts, not Contractors" (founder, 2026-11-03): from the award on
  // the thing a client holds is the line, with its papers, rate and dates.
  tabbed('Contracts', [
    ...inGroup('Contracts', [
      { label: 'Contracts', href: '/dashboard/contracts', icon: '▤' },
      { label: 'Ending soon', href: '/dashboard/rolloff', icon: '⚠', needs: ENDING_SOON_READERS },
      { label: 'Past contractors', href: '/dashboard/alumni', icon: '◎' },
      { label: 'Tenure', href: '/dashboard/tenure', icon: '▩' },
      // Where a chain we can only see part of makes one person look like two.
      { label: 'Duplicate check', href: '/dashboard/identity', icon: '⧉' },
    ]),
    // The papers on its lines, beside the lines (founder, 2026-11-04).
    ...inGroup('Paperwork', [COMPLIANCE, DOCUMENT_REQUESTS]),
  ]),
  tabbed('Timesheets', [TIMESHEETS, EXPENSES]),
  // What a firm receives from below is an invoice receipt (founder, 2026-09-28).
  tabbed('Invoice receipts', [
    { label: 'Invoice receipts', href: '/dashboard/invoices', icon: '▧', needs: ['invoices.read'] },
    AP,
    { label: 'Budget', href: '/dashboard/program/budget', icon: '◱' },
    POS,
  ]),
  // The client's Settings in the same three groups as a firm's (fault 20):
  // who is seated and who runs the program under People; the company's own
  // settings and sites under Company; what the record shows and keeps under
  // Records, where the twin's ledger and the managers' rate finding sit.
  tabbed('Settings', [
    ...inGroup('People', [
      USERS,
      TEAM_STRUCTURE,
      OWNERS,
      SIGN_IN,
      // Who runs the program: approvers, the lead, and who is answerable
      // for each budget. Read by whoever raises a job request, sets the
      // program up, or seats people — the three its GET handler asks for.
      { label: 'Program team', href: '/dashboard/program/team', icon: '⌸', needs: ['requirements.write', 'settings.manage', 'team.manage'] },
      // The MSP the client seats in its program, granted and taken back here.
      { label: 'MSPs', href: '/dashboard/program/seats', icon: '⌂', needs: ['governance.read'] },
    ]),
    ...inGroup('Company', [SETTINGS, COST_CENTERS, SITES, INTEGRATIONS, PLUGINS, IMPORT, PLAN_BILLING, USAGE]),
    ...inGroup('Records', [
      // The program manager's twin (2026-10-12): what it did, what it is
      // waiting on a person for, and what it may do.
      { label: 'Program twin', href: '/dashboard/twin', icon: '◎', needs: TWIN_FEED_READERS, api: 'twin/ledger', pageCalls: ['twin/**'] },
      { label: 'Org view', href: '/dashboard/program/org', icon: '⬢' },
      DATA_REQUESTS,
      YOUR_DATA_HERE,
    ]),
  ]),
]

/** One group of a tab row: its name, and its pages in order. */
export type TabGroup = { name: string; tabs: NavItem[] }

/**
 * The tab row for the page being read: the noun's pages, when it has
 * more than one. Where its tabs sit in groups (Network), `groups` holds
 * them in order, each with its name, so the row draws "Candidates:
 * Bench · … | Companies: Suppliers · Contacts"; `tabs` is still every
 * page, flat.
 */
export function tabsFor(
  sections: readonly NavSection[],
  current: string | null
): { label: string; tabs: NavItem[]; groups?: TabGroup[] } | null {
  if (!current) return null
  const section = sections.find((s) => s.tabbed && s.items.some((i) => i.href === current))
  // Ask Etyme draws its own column of threads, so it never carries a tab row.
  if (!section || section.items.length < 2 || section.items.some((i) => i.href === ASK_ETYME_HREF)) return null
  const groups = groupsOf(section.items)
  return groups ? { label: section.label, tabs: section.items, groups } : { label: section.label, tabs: section.items }
}

/** A section's tabs by group, in order, or null where none is grouped. */
export function groupsOf(items: readonly NavItem[]): TabGroup[] | null {
  if (!items.some((i) => i.group)) return null
  const out: TabGroup[] = []
  for (const item of items) {
    const name = item.group ?? ''
    const last = out[out.length - 1]
    if (last && last.name === name) last.tabs.push(item)
    else out.push({ name, tabs: [item] })
  }
  return out
}

/** The one link a menu prints for a section: the noun, opening its first page; or, for "You", each page. */
export function linksOf(section: NavSection): NavItem[] {
  if (!section.tabbed) return section.items
  const first = section.items[0]
  return first ? [{ ...first, label: section.label }] : []
}

/**
 * Which navigation a seat reads.
 *
 * Exported so that a test can ask whether a landing page a seat is sent
 * to is a page that seat's own navigation offers, and so the header's
 * search can offer a party exactly the pages its own menu does. A demo
 * door that lands somebody on a page with no way back is how the
 * integrator seat was lost for a week.
 */
export type SeatFacts = {
  /** The seat's role name, for links its route refuses by role (`notForRoles`). */
  roleName?: string | null
  /**
   * This person is somebody the work is about, as well as somebody's
   * staff — `ownPage()` in lib/consultant-portfolio, read off placements,
   * submissions and contracts rather than off a context type.
   *
   * They are offered the You hat in the account menu (`offersYouHat`); the
   * firm hat never carries their own pages, since 2026-11-03.
   */
  worker?: boolean
  /**
   * What this seat holds. Undefined means "do not filter" — which is
   * what the structural tests read, and what the shell shows for the
   * moment before /api/me answers.
   */
  permissions?: readonly string[] | null
  /**
   * The client whose program office this firm holds a desk in
   * (`seatFor` in lib/program-seat), if any.
   *
   * A program office with a live seat reads the client's book on every
   * page it opens — `lib/money/seated-books` made sure of that — and was
   * still reading its own menu over it: Aptiva Workforce sat at
   * Cavanaugh Glassworks' desk under the headings "Demand" and "Supply",
   * above seven of Cavanaugh's buy-side contracts. A menu that names a
   * different job from the book underneath it is the same lie a wrong
   * eyebrow is, one layer up.
   *
   * The permissions above come from the seat too, and they are the
   * client's role's, not the office's — which is what makes this safe:
   * the office is shown exactly the desk it was granted.
   */
  seatedAtClient?: string | null
  /**
   * Where this person agrees their own terms while a placement of theirs
   * reads "Awarded, terms pending" (`lib/your-terms`), or null. Offered as
   * "Your terms" in the "You" section and only while it is pending — the
   * page is keyed on a submission, so there is no standing page to link
   * to once the terms are agreed.
   */
  termsHref?: string | null
  /**
   * The region this seat reads, where it sits on a REGION unit
   * (lib/region-scope). Such a seat reads `REGION_NAV` and nothing else.
   */
  region?: string | null
  /**
   * Which hat the person has on (founder, 2026-11-03, "One person, two
   * hats"): the firm's, or their own as a worker. Absent, `defaultHat`
   * decides. Only a worker is ever offered "you" (`offersYouHat`); for
   * anybody else it is read as "firm".
   */
  hat?: Hat | null
  /**
   * This person earns commission at this firm: a commission row on one of
   * its lines names them (`ContractCommission.earnedById`), read on the
   * server by the dashboard layout. Offered as "Your commissions" under
   * Accounting in the firm hat, unless the seat reads every commission
   * under Payroll already. A fact about the person's work, never a
   * permission: the route answers each person about themselves.
   */
  earnsCommission?: boolean
  /**
   * The plugins the seat's company has on (`Company.pluginsOn`, record 120).
   * Undefined is off: Training is drawn only where TRAIN_TO_BENCH is here.
   */
  plugins?: readonly string[]
}

/**
 * ── One person, two hats ─────────────────────────────────────────────
 *
 * The founder, 2026-11-03, on Tapin's Owner seat reading the firm's
 * links and then "YOU" with five more underneath: "company user and
 * individual can be switched on the top right menu", and then "You can
 * go under profile and they switch to worker account." So the left menu
 * shows one hat's links and nothing else: in the firm hat, the firm's;
 * in the You hat, the worker's own pages. The "You" list appended under
 * the firm's links is gone. Who is a worker is still read off the work
 * (`ownPage` in lib/consultant-portfolio), never off a seat.
 *
 * The hat is a view, never a permission: it changes which menu is drawn
 * and which greeting Ask Etyme gives, and every route still answers the
 * seat it always answered.
 */
export type Hat = 'firm' | 'you'

/**
 * The door every sign-in passes, which reads the seat's own firm's home
 * setting (`deskHome`); a seat switch and a password set land through it.
 */
export const START_HREF = '/setup'

/**
 * The cookie that remembers the hat on this device: `firm` or `you`,
 * and, after a colon, the seat (a Context id) the person chose when
 * they hold more than one, as in `firm:ctx_123`. Read by the shell, by
 * `getCallerContext` (which seat to act at when no header names one,
 * only ever among the person's own live seats) and by Ask Etyme for
 * the greeting per hat. Not secret, and not trusted: it chooses among
 * what the person already holds.
 */
export const HAT_COOKIE = 'etyme_hat'

/** The cookie's value read back, or nothing where it is absent or not ours. */
export function readHatCookie(value: string | null | undefined): { hat: Hat | null; contextId: string | null } {
  if (!value) return { hat: null, contextId: null }
  const [head, ...rest] = decodeURIComponent(value).split(':')
  const hat = head === 'you' || head === 'firm' ? head : null
  const id = rest.join(':').trim()
  return { hat, contextId: hat && /^[A-Za-z0-9_-]{1,64}$/.test(id) ? id : null }
}

/** The cookie's value for a hat and, where the person chose one, a seat. */
export function hatCookieValue(hat: Hat, contextId?: string | null): string {
  return contextId ? `${hat}:${contextId}` : hat
}

/**
 * Whether this person is offered the You hat at this seat: somebody the
 * work is about, at a firm. Never a consultant seat, which already is
 * the person's own menu; never a one-person firm, whose owner is the
 * firm and reads her two hats as tabs under Paperwork (2026-09-21); and
 * never an Owner on no placement, submission, bench listing or line
 * that pays them ("What is the use of You for an Owner?").
 */
export function offersYouHat(kind: CompanyKind | null | undefined, isConsultant: boolean, seat: SeatFacts = {}): boolean {
  if (isConsultant || !kind || !seat.worker) return false
  if (seat.region && kind === 'CLIENT') return false
  return !(kind === 'CONSULTANT_CORP' && !seat.seatedAtClient)
}

/**
 * The hat a person reads before they have chosen one on this device.
 * The firm's, except for a worker whose seat holds no desk there: their
 * firm hat holds only what is addressed to them, so they open in their
 * own (Karthik Menon, an integrator's own engineer).
 */
export function defaultHat(kind: CompanyKind | null | undefined, isConsultant: boolean, seat: SeatFacts = {}): Hat {
  return offersYouHat(kind, isConsultant, seat) && isDeskless(seat.permissions) ? 'you' : 'firm'
}

/** The hat this person reads: the one chosen, where it may be worn, else the default. */
export function hatOf(kind: CompanyKind | null | undefined, isConsultant: boolean, seat: SeatFacts = {}): Hat {
  if (!offersYouHat(kind, isConsultant, seat)) return 'firm'
  return seat.hat ?? defaultHat(kind, isConsultant, seat)
}

/**
 * ── One app, two tabs (founder, 2026-11-08) ─────────────────────────
 *
 * "Build it", on the drawing of a Chat | Cowork switch over a left
 * column, with the dashboard in Cowork's place. The top of the left
 * column is one switch in both views, "Ask Etyme" with the seat's number
 * and "Dashboard". In Ask Etyme the column holds the conversations
 * (conversation's, through the rail slots in components/shell); in
 * Dashboard it holds the role's menu, which is what follows.
 *
 * The menu is printed from the same sections every other reader of this
 * table reads, and those sections do not move: a page keeps its tab row,
 * its eyebrow (lib/page-framing), its door and its name in a refusal.
 * What changes is only what the column prints, in the founder's sketch:
 *
 *   Today · Network (Candidates, Companies) · Jobs · Submissions ·
 *   HR (Contracts, Timesheets, Expenses) · Accounting (Receivables,
 *   Payables, Payroll, Reports) · Settings
 *
 * Reports is cash flow and profitability, nothing else (founder,
 * 2026-11-08): Profitability is a page of the Reports link, at its own
 * address, and is no link of its own.
 *
 * A group is a heading and never a link. Each link is drawn only where
 * the seat may open one of its pages, because the sections it is cut
 * from are already filtered on the seat's permissions. Ask Etyme is not
 * on the menu: the switch above it is Ask Etyme.
 */

/** One link the menu prints, and the pages it is lit on. */
export interface MenuLink {
  label: string
  /** The first of its pages this seat may open. */
  href: string
  icon: string
  /** Every page this link stands for: it is lit on any of them. */
  covers: NavItem[]
}

/** A heading and its links, or links with no heading. */
export interface MenuGroup {
  heading: string | null
  links: MenuLink[]
}

/**
 * The founder's headings over a firm's links (2026-11-08). The money is
 * Accounting ("Instead of money, call it Accounting: Receivables,
 * Payables, Payroll, Reports"): the accountant's two ledgers name the
 * links, and the pages inside keep the trade's words, a bill issued and
 * an invoice receipt received.
 */
const HEADING_OF: Readonly<Record<string, string>> = {
  Network: 'Network',
  Contracts: 'HR',
  Timesheets: 'HR',
  Bills: 'Accounting',
  'Invoice receipts': 'Accounting',
  Payroll: 'Accounting',
}

/** What a firm's column calls a section, where it is not the section's own noun. */
const LINK_LABEL_OF: Readonly<Record<string, string>> = {
  Bills: 'Receivables',
  'Invoice receipts': 'Payables',
}

const ACCOUNTING = 'Accounting'
const PROFITABILITY_HREF = '/dashboard/profitability'
const REPORTS_HREF = '/dashboard/reports'
/**
 * The pages whose reader Reports is for (founder, 2026-11-08: "Reports
 * is nothing but cashflow and profitability margin analysis tools"): its
 * cash flow is drawn from the Receivables and Payables readers and its
 * other tab is Profitability, so the link is offered only where the seat
 * may open one of them. A recruiter who reads none of the money is not
 * offered a page of nothing but money.
 */
const REPORTS_READERS: readonly string[] = ['/dashboard/ar', '/dashboard/ap', PROFITABILITY_HREF]
const EXPENSES_HREF = '/dashboard/expenses'

function linkOf(label: string, covers: NavItem[]): MenuLink | null {
  const first = covers[0]
  return first ? { label, href: first.href, icon: first.icon, covers } : null
}

/**
 * What the Dashboard column prints for these sections.
 *
 * `grouped` is a firm's menu (a client's, a supplier's, an integrator's,
 * an MSP's), which reads the founder's headings. Every other menu (a
 * one-person firm's seven, a worker's own pages, a region seat's two)
 * prints its links as they are, with "You" as the heading over a
 * worker's own list.
 */
export function menuOf(sections: readonly NavSection[], grouped: boolean): MenuGroup[] {
  const out: MenuGroup[] = []
  const push = (heading: string | null, link: MenuLink | null) => {
    if (!link) return
    const last = out[out.length - 1]
    if (last && last.heading === heading && heading !== null) last.links.push(link)
    else out.push({ heading, links: [link] })
  }
  // Reports leaves Today for Accounting, after its ledgers and Payroll,
  // with Profitability as its second page.
  const readsMoney = sections.some((s) => s.items.some((i) => REPORTS_READERS.includes(i.href)))
  let reports: MenuLink | null = null
  const settle = () => {
    if (reports) {
      const accounting = out.find((g) => g.heading === ACCOUNTING)
      if (accounting) accounting.links.push(reports)
      else out.push({ heading: ACCOUNTING, links: [reports] })
      reports = null
    }
  }
  for (const s of sections) {
    // The switch above the column is Ask Etyme.
    if (s.items.some((i) => i.href === ASK_ETYME_HREF)) continue
    // A person's own commissions close Accounting, after Reports.
    if (grouped && s.items.some((i) => i.href === YOUR_COMMISSIONS.href)) settle()
    if (!s.tabbed) {
      for (const i of s.items) push(s.label, linkOf(i.label, [i]))
      continue
    }
    if (!grouped) {
      push(null, linkOf(s.label, s.items))
      continue
    }
    if (s.label === 'Settings') settle()
    const heading = HEADING_OF[s.label] ?? null
    if (s.label === 'Today') {
      const rest = s.items.filter((i) => i.href !== PROFITABILITY_HREF && i.href !== REPORTS_HREF)
      push(null, linkOf('Today', rest))
      reports = readsMoney
        ? linkOf('Reports', [
            ...s.items.filter((i) => i.href === REPORTS_HREF),
            ...s.items.filter((i) => i.href === PROFITABILITY_HREF),
          ])
        : null
      continue
    }
    if (s.label === 'Network') {
      // One link per group: the people the firm keeps, and the firms it trades with.
      for (const g of groupsOf(s.items) ?? [{ name: s.label, tabs: s.items }]) push(heading, linkOf(g.name || s.label, g.tabs))
      continue
    }
    if (s.label === 'Timesheets') {
      push(heading, linkOf('Timesheets', s.items.filter((i) => i.href !== EXPENSES_HREF)))
      push(heading, linkOf('Expenses', s.items.filter((i) => i.href === EXPENSES_HREF)))
      continue
    }
    if (s.label === 'Settings') {
      // The Settings link opens the company's own settings page where the
      // seat may open it, though People leads the tab row; a seat that may
      // not opens the first pill it may (HR: Users & permissions).
      const home = s.items.filter((i) => i.href === SETTINGS.href)
      push(heading, linkOf('Settings', [...home, ...s.items.filter((i) => i.href !== SETTINGS.href)]))
      continue
    }
    push(heading, linkOf(LINK_LABEL_OF[s.label] ?? s.label, s.items))
  }
  settle()
  return out
}

/** The links a menu prints, in order, headings aside. */
export function menuLinks(groups: readonly MenuGroup[]): MenuLink[] {
  return groups.flatMap((g) => g.links)
}

/**
 * The Dashboard column for a seat: its sections, printed under the
 * founder's headings where they are a firm's.
 */
export function menuFor(kind: CompanyKind | null | undefined, isConsultant: boolean, seat: SeatFacts = {}): MenuGroup[] {
  const sections = getNavForKind(kind, isConsultant, seat)
  const firm = !isConsultant && Boolean(kind)
    && !(seat.region && kind === 'CLIENT')
    && hatOf(kind, isConsultant, seat) === 'firm'
    && (kind !== 'CONSULTANT_CORP' || Boolean(seat.seatedAtClient))
  return menuOf(sections, firm)
}

/** The two views of the app, one switch apart. */
export type ShellView = 'ask' | 'dashboard'

/** Which view a page is in: Ask Etyme and its conversations, or the dashboard. */
export function viewOf(pathname: string | null | undefined): ShellView {
  const p = pathname ?? ''
  return p === '/dashboard/conversations' || p.startsWith('/dashboard/conversations/') ? 'ask' : 'dashboard'
}

/** Where this person's last choice is kept on the device, per person. */
export function tabKey(personId: string | null | undefined): string {
  return `etyme_tab:${personId ?? 'anyone'}`
}

/** The stored choice read back, or nothing where it is not one of the two. */
export function readTab(value: string | null | undefined): ShellView | null {
  return value === 'ask' || value === 'dashboard' ? value : null
}

/**
 * The tab a person opens on: their last choice on this device, else
 * Ask Etyme, for every role (record 130: Ask Etyme is every end user's
 * harness; the AP clerk, AP & Payroll and the coordinator no longer open
 * on Dashboard).
 */
export function firstTabFor(roleName: string | null | undefined, remembered: ShellView | null | undefined): ShellView {
  if (remembered) return remembered
  void roleName
  return 'ask'
}

/**
 * Whether the once-a-session landing may move a person from Ask Etyme to
 * their first tab. Only where the door landed them and they have not
 * chosen anywhere yet: a link pressed before the session answered is the
 * person's choice, and replacing the route then swallowed that first
 * click (the founder's tester on production, 2026-11-08, "the dead first
 * click on nav"). `path` is the browser's own, read at the moment the
 * landing would happen, never a pathname a render captured earlier.
 */
export function landsOnFirstTab(args: {
  first: ShellView
  path: string
  search: string
  pressedALink: boolean
  /** The sign-in door marked this landing (213 r4 item 7): a new tab or a bookmark is never the door. */
  fromDoor: boolean
}): boolean {
  return args.fromDoor && args.first === 'dashboard' && !args.pressedALink && args.path === ASK_ETYME_HREF && !args.search
}

/** Whether a path is one of this menu's pages, Ask Etyme and its conversations aside. */
function pathOnMenu(sections: readonly NavSection[], path: string): boolean {
  return sections.some((s) => s.items.some((i) => {
    const itemPath = i.href.split('?')[0]
    if (itemPath === ASK_ETYME_HREF || itemPath === '/dashboard/conversations') return false
    return itemPath === '/dashboard' ? path === '/dashboard' : path === itemPath || path.startsWith(itemPath + '/')
  }))
}

/**
 * The hat a page opens in. A link from a notice into a worker's own page
 * opens the You hat, and a page only the firm's menu holds opens the
 * firm's, so a person never reads one hat's menu around the other hat's
 * page; a page on both menus, or on neither (Ask Etyme, a placement's
 * own page), keeps the hat they had on.
 */
export function hatForPath(
  kind: CompanyKind | null | undefined,
  isConsultant: boolean,
  seat: SeatFacts,
  path: string | null | undefined
): Hat {
  const worn = hatOf(kind, isConsultant, seat)
  if (!path || !offersYouHat(kind, isConsultant, seat)) return worn
  const inYou = pathOnMenu(getNavForKind(kind, isConsultant, { ...seat, hat: 'you' }), path)
  const inFirm = pathOnMenu(getNavForKind(kind, isConsultant, { ...seat, hat: 'firm' }), path)
  if (inYou && !inFirm) return 'you'
  if (inFirm && !inYou) return 'firm'
  return worn
}

/** One line in the account menu: a seat at a firm, or the person's own hat. */
export interface HatLine {
  hat: Hat
  /** The seat this line switches to, where it is a different one from the seat in use. */
  contextId: string | null
  /** "Tapin · Owner", "You · Sharath". */
  label: string
  current: boolean
}

/**
 * The account menu's list of hats: every firm seat the person holds,
 * "Company · Role", and "You · <first name>" only where the work makes
 * them a worker. The current one is marked. A one-person firm reads one
 * firm hat and no You, because she is the firm.
 */
export function hatsFor(input: {
  /** Every live seat the person holds, from /api/me. A consultant seat is not a firm seat. */
  seats: readonly {
    contextId: string; companyName: string | null; roleName: string | null; type: string | null
    /** The kind of company the seat is at, where known. */
    companyKind?: string | null
  }[]
  /** The seat in use now. */
  activeContextId: string | null
  personName: string | null | undefined
  /** True when the seat in use is a consultant seat, which is the person's own. */
  isConsultant: boolean
  /** Offered the You hat at the seat in use (`offersYouHat`). */
  youOffered: boolean
  hat: Hat
}): HatLine[] {
  const first = (input.personName ?? '').trim().split(/\s+/)[0] || 'yourself'
  const firm = input.seats.filter((x) => x.type !== 'CONSULTANT' && x.companyName)
  const own = input.seats.find((x) => x.type === 'CONSULTANT')
  // A person who owns a one-person firm is the firm: her own pages are
  // inside its menu, and her two hats are tabs under Paperwork. So a
  // consultant seat she also holds (the bench listing at the firm that
  // buys from her company) never adds a You line. Found by the fourth
  // screen walk, 2026-11-03: Colleen Byrne holds one at Halcyon, and the
  // account menu offered "You · Colleen" beside her own firm.
  const soloFirm = firm.some((x) => x.companyKind === 'CONSULTANT_CORP')
  const wearingYou = input.isConsultant || (input.youOffered && input.hat === 'you')
  const lines: HatLine[] = firm.map((x) => ({
    hat: 'firm' as const,
    contextId: x.contextId,
    // The Member role, or none, reads "No role yet", as the menu's foot says.
    label: `${x.companyName} · ${roleWords(x.roleName)}`,
    current: !wearingYou && x.contextId === input.activeContextId,
  }))
  // Where she is in that consultant seat right now, the line stays, marked,
  // so the menu still says which hat is on and her firm is one click back.
  if (soloFirm ? input.isConsultant : (input.youOffered || input.isConsultant || own)) {
    lines.push({
      hat: 'you',
      // At a firm seat the You hat is the same seat read as a worker; a
      // person who also holds a consultant seat switches to that one.
      contextId: input.youOffered ? input.activeContextId : (input.isConsultant ? input.activeContextId : own?.contextId ?? null),
      label: `You · ${first}`,
      current: wearingYou,
    })
  }
  return lines
}

/**
 * Whether this seat can open the page behind a link at all.
 *
 * Asked through `hasAnyPermission` rather than by comparing strings,
 * because a seat that holds everything holds it as the single wildcard
 * `*` and not as a list — that is what every seeded owner in the world
 * carries, and what `lib/permissions` has always meant by it. Comparing
 * strings here meant the menu and the routes disagreed for exactly the
 * people who can do the most: Tecwyn's owner was shown no
 * Requirements, no Bench, no Invoices and no Payroll, while every one of
 * those routes let him straight in. Found on the browser walk for the
 * privacy desk, 2026-09-19 — the vendor's own owner could not see a link
 * his own company's compliance desk is named for.
 */
export function mayReach(item: NavItem, permissions: readonly string[] | null | undefined): boolean {
  if (!item.needs || permissions == null) return true
  return hasAnyPermission(permissions, item.needs)
}

/**
 * What a page asks for, wherever in the product it is reached from.
 *
 * The + button and ⌘K open the same pages the menu does, and a page's
 * gate is a fact about the page rather than about the menu that names
 * it. Asking "is it on this seat's menu" instead was briefly the rule
 * and it emptied the client's + button: "New role" opens
 * /dashboard/requirements?new=1 while a client's own menu reaches the
 * same roles through /dashboard/requisitions, and "Review approvals"
 * opens a page no client menu names at all. Neither refuses anybody.
 *
 * A path nothing anywhere annotates is a page that refuses nobody, and
 * the answer is yes.
 */
export function mayOpen(href: string, permissions: readonly string[] | null | undefined): boolean {
  if (permissions == null) return true
  const path = href.split('?')[0]
  for (const nav of [VENDOR_NAV, GSI_NAV, MSP_NAV, CLIENT_NAV, SOLO_NAV]) {
    for (const section of nav) {
      for (const item of section.items) {
        if (item.href.split('?')[0] === path && item.needs) return mayReach(item, permissions)
      }
    }
  }
  return true
}

/** The pages a plugin draws, which are not drawn while it is off. */
const PLUGIN_PAGES: Record<string, string[]> = Object.fromEntries(
  PLUGIN_REGISTRY.filter((p) => p.doors.length).map((p) => [p.key, [...p.doors]]),
)

/**
 * The menu for a seat, less the pages of any plugin its company has off
 * (record 120). The menu, the + button and search all read this one answer.
 */
export function getNavForKind(
  kind: CompanyKind | null | undefined,
  isConsultant: boolean,
  seat: SeatFacts = {}
): NavSection[] {
  const off = Object.entries(PLUGIN_PAGES).filter(([key]) => !seat.plugins?.includes(key)).flatMap(([, hrefs]) => hrefs)
  const sections = navForKind(kind, isConsultant, seat)
  return sections
    .map((s) => ({ ...s, items: s.items.filter((i) => !off.includes(i.href) && !(seat.roleName && i.notForRoles?.includes(seat.roleName))) }))
    .filter((s) => s.items.length > 0)
}

function navForKind(
  kind: CompanyKind | null | undefined,
  isConsultant: boolean,
  seat: SeatFacts = {}
): NavSection[] {
  // A seat that reads one region of a client's program: its region and
  // nothing the region door would refuse.
  if (seat.region && kind === 'CLIENT' && !isConsultant) return REGION_NAV
  const hat = hatOf(kind, isConsultant, seat)
  // A consultant is a context type, not an absent company. Somebody on a
  // vendor's bench HAS a company — that is what a bench is — and keying on
  // the company would show them their agency's payroll and buy contracts.
  const base = (isConsultant || !kind)
    ? CONSULTANT_NAV
    // A firm acting at a client's desk reads the client's menu, because
    // it is reading the client's book. Its own menu comes back the
    // moment the seat is revoked, because this is read off the seat and
    // never stored.
    : seat.seatedAtClient
      ? CLIENT_NAV
      : kindNav(kind)

  // ── Both, never one or the other ──────────────────────────────────
  //
  // CLAUDE.md, "Who sells and who buys", 2026-09-17: a prime, a GSI or
  // an MSP staffs a client with its own W2, who needs no bench listing
  // because the employment contract already said it. Karthik Menon is
  // that person on the seeded world, and the shell forced a choice it
  // had no business forcing: his only context is EMPLOYEE at Tellisford,
  // so he read Tellisford's whole integrator menu and the four pages
  // that are actually his — his work, his page, who has him — appeared
  // nowhere at all. The demo door dropped him on /dashboard/my-work and
  // nothing in his own navigation pointed back to it.
  //
  // He is an employee of Tellisford with a real seat, and he is the
  // person the work is about. Appending rather than substituting was the
  // reading true of both until 2026-11-03, when the founder made them two
  // hats, switched in the account menu: both are still his, one at a time.
  //
  // "Your data" is the one page both menus name — a firm's Settings
  // carries it because everybody signed in has data held about them,
  // and "You" carries it because it is the reader's own record. Where a
  // menu carries both (a Member with no desk, below), the firm's copy
  // gives way to the personal one.
  const ownHrefs = new Set(YOURS.map((i) => i.href))
  // A worker whose seat reads only their own work opens on "Your work"
  // (lib/console-home), so the firm's Today would be a second door onto
  // the same page. It gives way, the way "Your data" does.
  //
  // A seat that holds no permission at all — a colleague seated as Member
  // and not yet given a desk — reads its own work and what is addressed
  // to it, and nothing of the firm's (sign-up walk, round three, item 5).
  // The firm's pages that "scope themselves to your company" open to any
  // seat at the company, which is a desk's reading and not a Member's, so
  // they are not offered until somebody gives the Member a desk.
  const deskless = isDeskless(seat.permissions)
  const ownFrontDoor = (Boolean(seat.worker) || deskless) && readsOnlyOwnWork(seat.permissions)
  // A one-person firm's owner is always somebody the work is about
  // (CLAUDE.md, "A one-person corporation reads its own short menu"), and
  // her own pages are already inside her seven, so nothing is appended.
  const solo = !isConsultant && kind === 'CONSULTANT_CORP' && !seat.seatedAtClient
  // ── One hat at a time (founder, 2026-11-03) ──────────────────────
  // In the You hat the menu is the person's own pages and none of the
  // firm's. In the firm hat it is the firm's and none of the person's:
  // the "You" list that was appended under a worker's firm links is the
  // You hat in the account menu now. One exception, and it is not a
  // second hat: a seat with no desk and no work of its own (a Member
  // nobody has given a desk yet) holds nothing of the firm's, so its own
  // pages stay beside what is addressed to it.
  if (hat === 'you' && kind && !isConsultant) {
    const own = withTermsAfterYourWork(YOU_HAT_NAV, seat.termsHref)
    return seat.permissions == null ? own : own
      .map((s) => ({ ...s, items: s.items.filter((i) => mayReach(i, seat.permissions)) }))
      .filter((s) => s.items.length > 0)
  }
  const appendsYou = !isConsultant && Boolean(kind) && deskless && !seat.worker && !solo
  const trimmed = (!isConsultant && kind && (seat.worker || deskless || solo))
    ? base
        .map((s) => ({
          ...s,
          items: s.items.filter((i) =>
            (solo || !appendsYou || !ownHrefs.has(i.href))
            && !(ownFrontDoor && i.href === '/dashboard')
            && !(deskless && openBecause(i.href) !== ADDRESSED && !(solo && ownHrefs.has(i.href)))),
        }))
        .filter((s) => s.items.length > 0)
    : base
  const sections = appendsYou
    ? [...trimmed, { label: 'You', items: YOURS }]
    : trimmed

  // "Your terms", right after "Your work", for as long as a placement of
  // theirs waits on terms. Only where a reader has a "Your work": a seat
  // that is neither a consultant nor a worker has no terms of its own.
  const withTerms = withCommissionsBeforeSettings(
    withTermsAfterYourWork(sections, seat.termsHref),
    Boolean(seat.earnsCommission) && !isConsultant && !solo && !(seat.permissions ?? []).includes('payroll.read'),
  )

  if (seat.permissions == null) return withTerms
  const reached = withTerms.map((s) => ({ ...s, items: s.items.filter((i) => mayReach(i, seat.permissions)) }))
  // Reports is drawn only where the seat reads one of the pages it adds
  // up, the rule the menu link already keeps (`readsMoney` in menuOf):
  // a client's hiring manager was drawn a Reports tab under Today that
  // its page then refused (walk, 2026-11-14).
  const readsMoney = reached.some((s) => s.items.some((i) => REPORTS_READERS.includes(i.href)))
  return reached
    .map((s) => (readsMoney ? s : { ...s, items: s.items.filter((i) => i.href !== REPORTS_HREF) }))
    .filter((s) => s.items.length > 0)
}

/**
 * "Your commissions", as a link of its own under Accounting just before
 * Settings, for a person who earns commission at this firm. Untabbed, so
 * the column draws it under the Accounting heading, beside the ledgers
 * where the seat reads them and on its own where it does not.
 */
function withCommissionsBeforeSettings(sections: NavSection[], earns: boolean): NavSection[] {
  if (!earns || sections.some((s) => s.items.some((i) => i.href === YOUR_COMMISSIONS.href))) return sections
  const own: NavSection = { label: 'Accounting', items: [YOUR_COMMISSIONS] }
  const at = sections.findIndex((s) => s.label === 'Settings')
  return at < 0 ? [...sections, own] : [...sections.slice(0, at), own, ...sections.slice(at)]
}

/** "Your terms", right after "Your work", wherever a menu has Your work and terms wait. */
function withTermsAfterYourWork(sections: NavSection[], termsHref: string | null | undefined): NavSection[] {
  if (!termsHref) return sections
  const terms: NavItem = { label: 'Your terms', href: termsHref, icon: '◇', api: YOUR_TERMS_READS }
  return sections.map((s) => {
    const at = s.items.findIndex((i) => i.href === YOUR_WORK.href)
    return at < 0 ? s : { ...s, items: [...s.items.slice(0, at + 1), terms, ...s.items.slice(at + 1)] }
  })
}

/**
 * ── What a desk is ───────────────────────────────────────────────────
 *
 * A desk is any permission that acts on the firm's book or reads across
 * it: anything that writes, approves, pays, bills, recruits or
 * administers, and every firm-wide read — `consultants.read`,
 * `invoices.read`, `requirements.read` and the rest. The only
 * permissions that are not a desk are the two reads of a worker's own
 * work, `assignments.read` and `timesheets.read` (`OWN_WORK_READS` in
 * lib/console-home), which exist so a delivery engineer can see the
 * placement they are on and file their own week.
 *
 * Sign-up walk, round five (2026-10-08), problems 3–7. The door read
 * "desk-less" as "holds no permission at all", so Karthik Menon —
 * Tellisford's own W2 engineer, seated with exactly those two reads —
 * was treated as a desk: he read every submission his firm made with
 * its rate, the client's rate band, a colleague's placement by id, the
 * firm's counterparties and contacts, and a commercial thread he was
 * not on. The question is whether the seat holds a desk, never whether
 * it holds any permission.
 */
export const NOT_A_DESK: ReadonlySet<string> = OWN_WORK_READS

/** Whether a seat holds a desk: any permission beyond the reads of its own work. */
export function holdsADesk(permissions: readonly string[] | null | undefined): boolean {
  return Array.isArray(permissions) && permissions.some((p) => !NOT_A_DESK.has(p))
}

/**
 * A seat that holds no desk: known, and holding nothing beyond the reads
 * of its own work — a Member with no permission at all, or a worker
 * seated with only `assignments.read` and `timesheets.read`. The menu
 * and every route read it the same way. Null is "not known yet" and is
 * never read as deskless.
 */
export function isDeskless(permissions: readonly string[] | null | undefined): boolean {
  return Array.isArray(permissions) && !holdsADesk(permissions)
}

function kindNav(kind: CompanyKind): NavSection[] {
  switch (kind) {
    case 'CLIENT': return CLIENT_NAV
    case 'GSI': return GSI_NAV
    // A program office runs somebody else's program and staffs part of
    // it off its own payroll. It read the bench firm's menu until this
    // existed, which is how a seat that sells and buys ended up with
    // "Leads" and no way to reach the supplier base it manages.
    case 'MSP': return MSP_NAV
    // A company of one is one person, and reads a menu of what one
    // person's firm actually has: her contracts, her hours, her
    // invoices, her paperwork. She used to fall through to the vendor's
    // and be offered a bench, a pipeline and a commission run.
    case 'CONSULTANT_CORP': return SOLO_NAV
    // A company not classified yet has no seat, so nobody reads its menu;
    // it gets none rather than a supplier's by the default branch.
    case 'UNCLASSIFIED': return []
    case 'VENDOR':
    default:       return VENDOR_NAV
  }
}

/**
 * Which link on this menu is the page being read, if any. One answer.
 *
 * Longest match wins, so on /dashboard/my-work/paperwork it is "Your
 * paperwork" and not "Your work" as well — both lit at once was the
 * same page answering twice. A link carrying a query is the page only
 * where the query agrees; the console's own front door only on itself.
 */
export function activeHref(
  sections: readonly NavSection[],
  pathname: string,
  query: { get(name: string): string | null },
  dashboardHref: string
): string | null {
  let best: { href: string; weight: number } | null = null
  for (const section of sections) {
    for (const item of section.items) {
      const [itemPath, itemQuery] = item.href.split('?')
      const hit = item.href === dashboardHref
        ? pathname === dashboardHref
        : itemQuery
          ? pathname.startsWith(itemPath) && query.get(itemQuery.split('=')[0]) === itemQuery.split('=')[1]
          : pathname.startsWith(itemPath)
      if (!hit) continue
      // A query that agrees is more specific than the same path without one.
      const weight = itemPath.length * 2 + (itemQuery ? 1 : 0)
      if (!best || weight > best.weight) best = { href: item.href, weight }
    }
  }
  return best?.href ?? null
}


/** The routes a link's page reads: the ones it names, else its own and those under it. */
export function routesOf(item: Pick<NavItem, 'href' | 'api'>): string[] {
  if (item.api != null) return Array.isArray(item.api) ? [...item.api] : [item.api as string]
  const path = item.href.split('?')[0].replace(/^\/dashboard\/?/, '')
  return path ? [path, `${path}/**`] : []
}

/**
 * What a seat holding no desk may open, read off this table and nothing
 * else (sign-up walk, round four).
 *
 * `menu` — the routes behind every link a desk-less seat is shown, at
 * any kind of company and as a consultant: what is addressed to it, and
 * its own pages. Computed by drawing that seat's menu, so a link that
 * leaves the menu leaves the door with it.
 *
 * `scopesItself` — the routes behind the links this table marks
 * SCOPED_TO_A_DESK: each one already answers a desk-less seat itself,
 * by refusing it in a sentence and logging the read, or by showing only
 * the weeks and lines that name its holder. The declaration is the
 * reason beside the link; the door takes it at its word, and the
 * integration walk checks it.
 */
export function routesOpenToADesklessSeat(): { menu: string[]; scopesItself: string[] } {
  const menu = new Set<string>(YOUR_TERMS_READS)
  const kinds: CompanyKind[] = ['VENDOR', 'GSI', 'MSP', 'CLIENT', 'CONSULTANT_CORP']
  const navs = [
    // A desk-less seat that earns commission is shown "Your commissions".
    ...kinds.map((k) => getNavForKind(k, false, { permissions: [], earnsCommission: true })),
    getNavForKind(null, true, { permissions: [] }),
  ]
  for (const nav of navs) for (const s of nav) for (const i of s.items) for (const r of routesOf(i)) menu.add(r)
  const scopesItself = Object.entries(OPEN_TO_EVERY_SEAT)
    .filter(([, why]) => why === SCOPED_TO_A_DESK)
    .map(([href]) => href.split('?')[0].replace(/^\/dashboard\/?/, ''))
  return { menu: [...menu].sort(), scopesItself: [...new Set(scopesItself)].sort() }
}

/**
 * Whether a route under /api matches one of these patterns: a segment
 * for a segment, `*` for any one id, and a trailing `**` for anything
 * under it.
 */
export function routeMatches(apiPath: string, pattern: string): boolean {
  const have = apiPath.replace(/^\/?api\/?/, '').replace(/\/$/, '').split('/').filter(Boolean)
  const want = pattern.split('/').filter(Boolean)
  for (let i = 0; i < want.length; i++) {
    if (want[i] === '**') return have.length > i
    if (i >= have.length) return false
    if (want[i] !== '*' && want[i] !== have[i]) return false
  }
  return have.length === want.length
}

/**
 * What the menu calls the page behind a route, read from the reader's
 * own menu first, so a client is told "Contracts" where a supplier
 * would read "Sell contracts". Null where no link names it.
 */
export function pageNameOf(apiPath: string, kind: CompanyKind | null | undefined): string | null {
  // A page keeps its name whether or not its plugin is on: a refusal on
  // /api/training says "Training", plugin off included (record 120).
  const all = { plugins: Object.keys(PLUGIN_PAGES) }
  const own = kind ? getNavForKind(kind, false, all) : []
  const rest = (['CLIENT', 'VENDOR', 'GSI', 'MSP', 'CONSULTANT_CORP'] as const)
    .filter((k) => k !== kind)
    .map((k) => getNavForKind(k, false, all))
  for (const nav of [own, ...rest]) {
    let best: { label: string; weight: number } | null = null
    for (const s of nav) {
      for (const i of s.items) {
        // A link's `api` list gates whether the link is drawn; it does not
        // make the route that page's own. On a tie, the page whose own
        // address the route is, or that calls it, names it: /api/requirements
        // is Jobs, never Training (walk of ab9440839, 2026-11-16).
        const gates = new Set(i.api != null ? routesOf(i) : [])
        for (const r of [...routesOf(i), ...(i.pageCalls ?? [])]) {
          if (!routeMatches(apiPath, r)) continue
          const weight = r.replace(/\*\*$/, '').length * 4 + (r.endsWith('**') ? 0 : 2) + (gates.has(r) && !(i.pageCalls ?? []).includes(r) ? 0 : 1)
          if (!best || weight > best.weight) best = { label: i.label, weight }
        }
      }
    }
    if (best) return best.label
  }
  for (const [route, name] of Object.entries(UNLINKED_PAGES)) if (routeMatches(apiPath, route)) return name
  return null
}
