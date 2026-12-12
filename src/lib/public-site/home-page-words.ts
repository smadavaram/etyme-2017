/**
 * The home page's words, the owner-approved design of 2026-11-18
 * (`prototypes/homepage/approved-2026-11-18.html`). Plain data with no seed
 * in it, so a test can read every line. The sample company's figures are
 * not here: they are the demo company's, read from the seed, in `./home-sample`.
 *
 * Where the approved file said "desk" or "req" the words here are the
 * trade's ("role" is not used either: the plain-words guard keeps it off
 * public pages) (CLAUDE.md, "Two words nobody uses"). The
 * section's id stays `desks`, a machine name.
 */

import { PRICING, SEAT_TIERS } from '@/lib/money/pricing-flow'
import { LEARN_WORDS } from './learn-tiles'

/** Decision 210 (§4): the page title drops "Enterprise". The badge keeps the category. */
export const HOME_TITLE = 'Etyme | Contingent workforce management'
export const HOME_BADGE = 'Contingent workforce management.'

export const HOME_NAV: readonly { t: string; href: string }[] = [
  { t: 'Who it is for', href: '/#desks' },
  { t: 'Ask Etyme', href: '/#ask' },
  { t: 'Price', href: '/#price' },
]
export const START_FREE = { t: 'Start free', href: '/signup' } as const

export const HERO = {
  line1: 'Every contractor. Every supplier.',
  line2: 'One record.',
  sub: 'On day one you see who works for you, through which supplier, and what each one costs.',
  offer: 'Free for 60 days. No card, no contract.', // decision 213 (item 2): the one free story, word for word
  seeRole: 'See who it is for',
  micro: 'Set up with you, on your own contractors. Suppliers and contractors join at no cost.',
} as const

export const ROLES = {
  kicker: 'Start where you sit',
  heading: 'Which one are you?',
  lead: 'Etyme is bought by the people who see the problem first — not just the person who signs off at the end. Pick yours.',
  link: 'See this one',
  cards: [
    { h: 'Hiring manager', p: "Friday's hours arrive already matched — the rate, the papers, the invoice check done. You just sign.", ask: 'limit', href: '#ask' },
    { h: 'Recruiter / supplier', p: 'Jobs arrive clear. Submissions are tracked on the record. The invoice writes itself from the signed week — no Friday timesheet chase.', ask: 'held', href: '#proof' },
    { h: 'Program manager', p: 'Every supplier, every rate, every contractor — one record, so nobody is hired outside the program.', ask: 'pay', href: '#pain' },
  ],
  cta: 'Start free', // decision 213: one ask in the same words
  ctaLine: 'Whichever one is yours, it starts with your own contractors on the record.',
} as const

/**
 * Ask Etyme and the chat doors, one section since 2026-12-02 (Sharath's
 * order, Phase 2.1): the question, the answer, then the same record in
 * the chat a firm already uses. Ask Etyme is met in use, never sold, so
 * the section shows a question being answered and claims nothing about it.
 */
export const ASK = {
  kicker: 'Ask Etyme',
  heading: 'Ask a plain question. Get the record behind it.',
  lead: "Ask the question you would ask a colleague, then check the rows behind the answer.",
  title: 'Ask Etyme — sample',
  tag: 'Demo — not a customer',
  cfoShow: 'See the CFO view',
  cfoNote: 'The CFO view is one view of the same record — the cards above run the work day to day.',
  doorsNote: 'Your people sign in with your company account.',
  /** Decision 213 (item 1): the section leads with status badges, not a paragraph. The last is `doorsNote`. */
  cues: [
    { icon: 'rows', t: 'Every answer shows its rows' },
    { icon: 'chat', t: 'Plain questions, no report to build' },
    { icon: 'lock', t: 'Your people sign in with your company account.' },
  ],
  cta: 'Start free', // decision 213: one ask in the same words
  ctaLine: 'Same questions, answered from your own record.',
} as const

/**
 * The pain, in the buyer's words (Pax relaying Sharath, 2026-12-04): what an
 * owner running labor through three or more suppliers cannot answer, the
 * plain incumbent, then the fix in one line. Names no real company.
 */
export const PAIN = {
  kicker: 'The problem',
  heading: "You don't know who actually worked today.",
  lead: 'Each supplier sends its own list, in its own format. Nobody holds the whole picture.',
  today: [
    { b: 'Spreadsheets', t: 'Rates, start dates and papers, kept by hand and out of date by Friday.' },
    { b: 'One portal per agency', t: 'A login for every supplier, and none of them agree with each other.' },
    { b: 'Email', t: 'Timesheets, approvals and invoices, scattered across inboxes.' },
  ],
  fix: 'Etyme is one record for every contractor, supplier, timesheet and invoice.', // decision 213: said once on the page, here
  cta: 'See it on a demo company',
} as const

/**
 * Proof (2026-12-04): the demo company, labeled demo, its figures read from
 * the seed by `homeSample` and never typed; the guarantee; and what Etyme
 * does not do yet.
 */
export const GUARANTEE = {
  kicker: 'Proof, on a demo company',
  heading: 'You never pay for hours nobody signed.',
  sub: 'Payment is not a hope that three documents agree. In Etyme, they have to — on the record, where anyone can check.',
  demoTag: 'Demo — not a customer',
  items: [
    'The order, the signed week and the invoice must agree before anyone pays.',
    'A mismatch is flagged to the supplier with the reason, on the record — an invoice that disagrees is held and flagged, never silently paid.',
    'Nobody starts without papers — documents are asked for, sent and checked before day one.',
  ],
  /** Decision 213 (item 1): each guarantee under a status badge, in the order of `items`. */
  cues: [
    { badge: 'Matched', tone: 'verified', icon: 'check' },
    { badge: 'Held', tone: 'attention', icon: 'pause' },
    { badge: 'Blocked', tone: 'danger', icon: 'stop' },
  ],
  cta: 'Start free', // decision 213: one ask in the same words
  ctaLine: 'Put your next invoice through all three checks.',
} as const

/**
 * Honesty (decision 210, Confidence Flow step 5): what Etyme does not do
 * yet, its own block after the proof, word for word as before.
 */
export const HONESTY = {
  cta: 'See the price',
  heading: "What Etyme doesn't do yet",
  items: [
    { b: 'Not payroll.', t: 'Etyme tracks and matches the work; your suppliers still pay their people.' },
    { b: 'Not a job board.', t: 'No marketplace of strangers — only your suppliers and your contractors.' },
    { b: 'Not for thousands of contractors.', t: "Built for firms running contractors across many suppliers. If we are not the right fit, we'll tell you honestly." },
  ],
} as const

/**
 * The email capture (decision 156): for a firm that will not start today.
 * Secondary, plain-link style. A compliance check, never the other word.
 */
export const CAPTURE = {
  kicker: 'Not ready to start?',
  heading: 'Get the free compliance check.',
  what: "A review of your firm's own record-keeping against a standard checklist. Findings are stated as findings. Nothing is certified and nothing is attested.",
  emailLabel: 'Work email',
  consent: 'Email me the free compliance check and Etyme updates. I can stop anytime.',
  send: 'Send me the compliance check',
  later: 'Nothing is sent until a person at Etyme reads your request.',
} as const

export const FEATURES =
  'In it: Jobs · Submissions · Timesheets · Invoices · Papers · Tenure · Suppliers. Signs in with your work account. Exports to your accounting system.'


/**
 * The price (decision 210, §1): one tier system by team seats, after 60 free
 * days. No per-seat charge, no Tier 4. Workers, clients and viewers are free
 * and outside the seat count. AI is bought in the app; implementation is
 * priced separately and holds no number. The intro paragraph above the tabs
 * is gone (§4): the cards say it. Every figure is read from `SEAT_TIERS`.
 */
const dollarsOf = (cents: number) => `$${cents / 100}`

export const PRICE = {
  heading: 'Price',
  note: 'Workers, clients and viewers are free and are never seats. AI is bought in the app as prepaid bundles. Implementation is priced separately.',
  button: 'Start free',
  rateCard: { t: 'How pricing works', href: '/pricing' },
} as const

export const START = {
  heading: 'Start with your own contractors.',
  lead: 'Tell us the shape of your firm. We set up your account with you — your suppliers, your rates, your door — on your real contractors, not a demo.',
  points: [
    'No card, no contract to start',
    'We do the setup with you — suppliers invited at no cost to them',
  ],
  talk: 'Prefer to talk first',
  address: 'support@etyme.com',
} as const

export const SAMPLE_NOTE = 'Demo and sample companies are labeled as such. They are not customers.'


/**
 * Decision 162 (Sharath, 2026-12-06): the prototype's layout, with the
 * ruled words. The in-page bar under the header, the plans in three
 * audience tabs inside the price section (every price word is decision
 * 155's, with the 60-day trial Pax published on 2026-12-06; no rate card,
 * no platform fee, decision 163), resources, and the numbered questions.
 */
export const PAGE_BAR: readonly { t: string; href: string }[] = [
  { t: 'Overview', href: '#top' },
  { t: 'Who it is for', href: '#desks' },
  { t: 'Ask Etyme', href: '#ask' },
  { t: 'Proof', href: '#proof' },
  { t: 'Price', href: '#price' },
  { t: 'Resources', href: '#resources' },
  { t: 'Questions', href: '#faq' },
]

/** The product preview on the hero: the demo company's own rows, labeled demo. */
export const PREVIEW = {
  bar: 'Ask Etyme · this month',
  contractors: 'Contractors',
  suppliers: 'Suppliers',
  spend: 'This month',
  /** Decision 213 (item 1): the proof figure says what it measures. */
  spendLabel: 'this month at bill rate, all suppliers',
  tag: 'Demo — not a customer',
} as const

export interface PlanCard { h: string; who: string; price: string; unit?: string; terms: string; items: readonly string[]; feat?: boolean; link?: { t: string; href: string } }

const tierCards = (featured: string): PlanCard[] => SEAT_TIERS.map((t) => ({
  h: t.name, who: `Up to ${t.maxSeats} team seats.`, price: dollarsOf(t.priceCents), unit: 'a month',
  terms: `Free for ${PRICING.freeDays} days. No card, no contract.`, feat: t.key === featured, items: [],
}))

export const PLANS = {
  tabsLabel: 'Who is buying',
  tabs: [
    { key: 'clients', t: 'For the firm that hires', cards: tierCards('TIER_2') },
    { key: 'suppliers', t: 'For suppliers', cards: tierCards('TIER_2') },
    {
      key: 'contractors', t: 'For contractors',
      cards: [
        { h: 'Contractor', who: 'You work through a firm on Etyme.', price: 'Free', terms: 'Workers are never charged.', feat: true, items: [] } as PlanCard,
      ],
    },
  ] as const satisfies readonly { key: string; t: string; cards: readonly PlanCard[] }[],
} as const

export const RESOURCES = {
  kicker: 'Resources',
  heading: 'Explore Etyme before you talk to anyone',
  cards: [
    { h: 'The demo', p: 'Walk the four steps on a demo company.', t: 'Open the demo', href: '/demo' },
    { h: 'Security', p: 'What is done today, and what is not, said plainly.', t: 'Read the security page', href: '/security' },
    { h: 'Documentation', p: 'The whole process, step by step, from job request to pay.', t: 'Read the docs', href: '/docs' },
  ],
} as const

/** LearnAI, one tile and its link (decision 210, §4), in the low-risk first step. The headline is the owner's, locked. */
export const LEARNAI_TILE = {
  h: `${LEARN_WORDS.headline} ${LEARN_WORDS.free}`,
  p: 'A course for you and your team, from the first step.',
  t: 'See the course',
  href: '/learnai',
} as const

export const FAQ = {
  heading: 'Questions buyers ask',
  items: [
    { q: 'Do contractors pay anything?', a: 'No. Workers are never charged and are never seats. Team seats start after the first 60 days.' },
    { q: 'Is there a contract or a card to start?', a: 'No card and no contract. Every charge is a payment link; no card is kept.' },
    { q: 'Is Etyme payroll?', a: 'No. Etyme tracks and matches the work. Your suppliers still pay their people.' },
    { q: 'How long does setup take?', a: 'Sign up and name your company, and it works at once. Then one checklist. Every item can wait, and we do the setup with you.' },
    { q: 'Can we bring in our own records?', a: 'Yes. Load a CSV of your contractors, suppliers or codes. You check the columns and a preview before anything is saved.' },
    { q: 'How is our data kept safe?', a: 'You sign in with your work account. Every read of a person’s record is logged. Tax IDs and bank details are masked. The security page says what is done and what is not.' },
    { q: 'What happens if we leave?', a: 'Your record is not deleted. If you stop paying after the first 60 days, it turns read-only and stays yours to read.' },
  ],
  more: 'How pricing works',
} as const

/** The headline as one line, the way a reader says it. */
export const HOME_HEADLINE = `${HERO.line1} ${HERO.line2}`

/** The hero's lines, in reading order: the badge first, then the headline and what follows it. */
export function homeHeroLines(): string[] {
  return [HOME_BADGE, HOME_HEADLINE, HERO.sub, HERO.offer, START_FREE.t, HERO.seeRole, HERO.micro]
}

/** Every line below the hero that is the page's own text, in reading order; the sample's lines go where the Ask panel is. */
export function homeBodyLines(sample: string[] = []): string[] {
  return [
    ROLES.kicker, ROLES.heading, ROLES.lead, ...ROLES.cards.flatMap((c) => [c.h, c.p, ROLES.link]), ROLES.cta, ROLES.ctaLine,
    PAIN.kicker, PAIN.heading, PAIN.lead, ...PAIN.today.flatMap((t) => [t.b, t.t]), PAIN.fix, PAIN.cta,
    ASK.kicker, ASK.heading, ASK.lead, ASK.title, ASK.tag, ...sample, ASK.cfoShow, ASK.cfoNote,
    ASK.doorsNote, ASK.cta, ASK.ctaLine,
    GUARANTEE.kicker, GUARANTEE.heading, GUARANTEE.sub, GUARANTEE.demoTag, ...GUARANTEE.items, GUARANTEE.cta, GUARANTEE.ctaLine,
    HONESTY.heading, ...HONESTY.items.flatMap((n) => [n.b, n.t]), HONESTY.cta,
    PRICE.heading, ...PLANS.tabs.flatMap((tab) => [tab.t, ...tab.cards.flatMap((c: PlanCard) => [c.h, c.who, c.price, ...(c.unit ? [c.unit] : []), c.terms, ...c.items, ...(c.link ? [c.link.t] : [])])]), PRICE.note, FEATURES, PRICE.button, PRICE.rateCard.t,
    CAPTURE.kicker, CAPTURE.heading, CAPTURE.what, CAPTURE.emailLabel, CAPTURE.consent, CAPTURE.send, CAPTURE.later,
    RESOURCES.kicker, RESOURCES.heading, ...RESOURCES.cards.flatMap((c) => [c.h, c.p, c.t]), LEARNAI_TILE.h, LEARNAI_TILE.p, LEARNAI_TILE.t,
    FAQ.heading, ...FAQ.items.flatMap((f) => [f.q, f.a]), FAQ.more,
    START.heading, START.lead, ...START.points, START.talk, START_FREE.t,
    SAMPLE_NOTE,
  ]
}
