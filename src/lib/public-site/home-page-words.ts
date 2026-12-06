/**
 * The home page's words, the owner-approved design of 2026-11-18
 * (`prototypes/homepage/approved-2026-11-18.html`). Plain data with no seed
 * in it, so a test can read every line. The sample company's figures are
 * not here: they are counts read from Tapin's record, in `./home-sample`.
 *
 * Where the approved file said "desk" or "req" the words here are the
 * trade's ("role" is not used either: the plain-words guard keeps it off
 * public pages) (CLAUDE.md, "Two words nobody uses"). The
 * section's id stays `desks`, a machine name.
 */

import { PRICES, USAGE_SAYS } from '@/lib/money/pricing'
import { dollars, CONSULTING_HOURLY_CENTS, PREPAY_SAYS } from './pricing-words'

export const HOME_TITLE = 'Etyme | Enterprise contingent workforce management'
export const HOME_BADGE = 'Enterprise contingent workforce management.'

export const HOME_NAV: readonly { t: string; href: string }[] = [
  { t: 'Who it is for', href: '#desks' },
  { t: 'Ask Etyme', href: '#ask' },
  { t: 'Plans', href: '#price' },
  { t: 'Questions', href: '#faq' },
]
export const START_FREE = { t: 'Start free', href: '/signup' } as const

export const HERO = {
  line1: 'Every contractor. Every supplier.',
  line2: 'One record.',
  sub: 'Not clever automation. Intelligent control — one explainable record for every contingent worker, supplier, timesheet, and invoice, so every decision can be defended, not just done.',
  offer: 'Free for the first five firms. No card, no contract — we set it up with you.',
  seeRole: 'See who it is for',
  micro: 'Set up with you, on your own contractors. Suppliers and contractors join at no cost.',
  stats: [
    { b: 'No spreadsheet', s: 'Rates, papers and approvals live on one record — not in five tabs and an inbox.' },
    { b: 'No Friday chase', s: 'Timesheets arrive matched. You sign. The invoice writes itself from the signed week.' },
    { b: 'No side hires', s: 'Every contractor comes through the same door, whoever asked for them.' },
  ],
} as const

export const ROLES = {
  kicker: 'Start where you sit',
  heading: 'Which one are you?',
  lead: 'Etyme is bought by the people who feel the mess first — not just the person who signs off at the end. Pick yours.',
  link: 'See this one',
  cards: [
    { h: 'Hiring manager', p: "Friday's hours arrive already matched — the rate, the papers, the invoice check done. You just sign.", ask: 'timesheets' },
    { h: 'Recruiter / supplier', p: 'Jobs arrive clear. Submissions are tracked on the record. The invoice writes itself from the signed week — no Friday timesheet chase.', ask: 'jobs' },
    { h: 'Program manager', p: 'Every supplier, every rate, every contractor — one record, so nothing is hired off the side.', ask: 'working' },
  ],
  cta: 'Get started',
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
  lead: "No dashboards to learn, no report to build. Ask the question you'd ask in the hallway — and check the rows behind the answer.",
  title: 'Ask Etyme — sample',
  tag: 'Counts only',
  doorsHeading: 'The same record, in the chat your firm already uses',
  doors: [
    { mark: 'T', h: 'Microsoft Teams', p: 'Approvals and alerts inside Teams, signed in through your work account.', soon: false, ready: true },
    { mark: 'G', h: 'Google Chat', p: 'The same record in Google Chat, signed in through your work account.', soon: true, ready: false },
    { mark: 'W', h: 'WhatsApp', p: 'Timesheet reminders and approvals where contractors actually reply.', soon: true, ready: false },
  ],
  doorsNote: 'Client tenants sign in only through their own identity provider — no password back door.',
  cta: 'See it with your numbers',
  ctaLine: 'Same questions, answered from your own record.',
} as const

export const GUARANTEE = {
  kicker: 'The guarantee',
  heading: 'You never pay for hours nobody signed.',
  sub: 'Payment is not a hope that three documents agree. In Etyme, they have to — on the record, where anyone can check.',
  items: [
    'The order, the signed week and the invoice must agree before anyone pays.',
    'A mismatch is flagged to the supplier with the reason, on the record — an invoice that disagrees is held and flagged, never silently paid.',
    'Nobody starts without papers — documents are asked for, sent and checked before day one.',
  ],
  cta: 'Get started',
  ctaLine: 'Put your next invoice through all three checks.',
} as const

export const FEATURES =
  'In it: Jobs · Submissions · Timesheets · Invoices · Papers · Tenure · Suppliers. Suppliers and contractors join at no cost. Signs in with your work account. Exports to your accounting system.'

/** Said on a door Etyme has not built yet: a public sentence is something the reader can check. */
export const DOOR_SOON = 'Not live yet'
/**
 * Said on a door that is built and no firm has connected yet (Pax's
 * ruling, 2026-12-02): Teams reads this, not live, until a real firm
 * connects it.
 */
export const DOOR_READY = 'Ready, not yet in use'

export const PRICE = {
  kicker: 'Founding firms',
  heading: 'Price',
  body: 'Free for the first five firms. Enterprise free for 60 days. No card, no contract — we set it up with you. Founding firms keep their terms when pricing starts. No cost for suppliers and contractors to join.',
  button: 'Claim a founding spot — Start free',
  rateCard: { t: 'See the rate card', href: '/pricing' },
  notHeading: "What Etyme doesn't do yet",
  not: [
    { b: 'No SOC 2 yet.', t: "We're a small team building in the open — ask us what we do today before you rely on us." },
    { b: 'Not payroll.', t: 'Etyme tracks and matches the work; your suppliers still pay their people.' },
    { b: 'Not a job board.', t: 'No marketplace of strangers — only your suppliers and your contractors.' },
    { b: 'Not for thousands of contractors.', t: "Built for firms running contractors across many suppliers. If we are not the right fit, we'll tell you honestly." },
  ],
} as const

/**
 * The plans, by who is buying (record 152: the home page is a sales page
 * and shows the plans). Every figure is read from `lib/money/pricing`, the
 * one place a price is written down; no number is typed here.
 */
export interface PlanCard {
  name: string
  who: string
  flag?: string
  price: string
  unit?: string
  terms: string
  action: { t: string; href: string }
  points: readonly string[]
  featured?: boolean
}
const PER_CONTRACTOR = 'per active contractor a month'
const NO_COST = 'No cost'
const SETUP_HELP: PlanCard = {
  name: 'Setup help',
  who: 'We import your records and set it up with you.',
  price: dollars(CONSULTING_HOURLY_CENTS),
  unit: 'an hour',
  terms: 'Only if you want it. Etyme works without it.',
  action: { t: 'Email us', href: 'mailto:support@etyme.com' },
  points: ['Contractors and suppliers imported', 'Rates and papers set up', 'Each person shown their own work'],
}
export const PLANS = {
  kicker: 'Plans',
  heading: 'Find the right plan for your company',
  tabsLabel: 'Who is buying',
  tabs: [
    {
      key: 'clients', label: 'For clients',
      cards: [
        {
          name: 'Pilot', who: 'One site, on your own contractors.', price: NO_COST, unit: `for ${PRICES.trialDays} days`,
          terms: 'No card and no contract. We set it up with you.', action: { t: 'Start the pilot', href: '/signup' },
          points: ['Every supplier and contractor on one record', 'Timesheets signed and matched to the order', 'Papers checked before day one'],
        },
        {
          name: 'Enterprise', who: 'Every site and every supplier.', flag: `The first ${PRICES.trialDays} days cost nothing`,
          price: dollars(PRICES.enterpriseUnitCents), unit: PER_CONTRACTOR,
          terms: `Plus ${dollars(PRICES.enterprisePlatformFeeCents)} a year, charged only when you grow past your one-site pilot.`,
          action: START_FREE, featured: true,
          points: ['Everything in the pilot, on every site', 'Approval chains and rate bands', 'Months on site added up across every supplier', 'Hours, rate and the supplier’s invoice agree before anyone is paid', 'Sign-in through your own directory', 'Exports to your accounting system'],
        },
        SETUP_HELP,
      ] as PlanCard[],
    },
    {
      key: 'firms', label: 'For staffing firms',
      cards: [
        {
          name: 'In a client’s record', who: 'Your client runs on Etyme and invited you.', price: NO_COST,
          terms: 'Work inside your client’s record.', action: { t: 'Sign in', href: '/login' },
          points: ['See the jobs sent to you', 'Submit people and follow them', 'Bill the hours your client signed'],
        },
        {
          name: 'Starter', who: 'Run your own staffing firm.', flag: 'Founding firms skip the yearly fee in year one',
          price: dollars(PRICES.starterUnitCents), unit: PER_CONTRACTOR,
          terms: `At least ${dollars(PRICES.starterFloorCents)} a month, plus ${dollars(PRICES.starterPlatformFeeCents)} a year. ${PRICES.trialDays} days to try it.`,
          action: { t: PRICE.button, href: START_FREE.href }, featured: true,
          points: ['Your bench, kept between projects', 'Submissions, interviews and contracts', 'Bills raised from signed weeks', 'Your own page on Etyme'],
        },
        SETUP_HELP,
      ] as PlanCard[],
    },
    {
      key: 'people', label: 'For contractors',
      cards: [
        {
          name: 'Contractor', who: 'You work through a company on Etyme.', price: NO_COST,
          terms: 'Always, for the person doing the work.', action: { t: 'Sign in', href: '/login' },
          points: ['File your week', 'See when you are paid', 'Your papers in one place'],
        },
        {
          name: 'Your own company', who: 'You bill clients through your own corporation.', flag: 'Free forever',
          price: NO_COST, terms: 'For a one-person company that supplies only itself.',
          action: START_FREE, featured: true,
          points: ['Your contracts and orders', 'Your hours, signed by the client', 'Your bills and what came back', 'Company papers and your own, kept apart'],
        },
      ] as PlanCard[],
    },
  ],
  note: 'An active contractor is a person on site under a contract in progress, counted once however many contracts they hold.',
  fine: [
    'The Starter minimum is on the contractor charge only. The yearly fee never counts toward it.',
    USAGE_SAYS,
    PREPAY_SAYS,
  ],
} as const

export const RESOURCES = {
  kicker: 'Resources',
  heading: 'See it before you talk to anyone',
  cards: [
    { h: 'The live demo', p: 'Open a working company and see each person’s work. No account needed.', link: 'Open the demo', href: '/demo' },
    { h: 'Security', p: 'What is done today, what is not done yet, and what comes next.', link: 'Read the security page', href: '/security' },
    { h: 'Documentation', p: 'The whole process, step by step, from job request to the bill that is paid.', link: 'Read the documentation', href: '/docs' },
  ],
} as const

export const FAQ = {
  kicker: 'Questions',
  heading: 'Questions buyers ask',
  items: [
    { q: 'Do our suppliers or contractors pay anything?', a: 'No. Suppliers and contractors join at no cost. The company that runs its contractors on Etyme pays.' },
    { q: 'What counts as an active contractor?', a: PLANS.note },
    { q: 'Is there a card or a contract to start?', a: `No. We set it up with you, on your own contractors. Enterprise costs nothing for its first ${PRICES.trialDays} days.` },
    { q: 'Does Etyme run our payroll?', a: 'No. Etyme tracks and matches the work. Your suppliers still pay their people.' },
    { q: 'Does it work with the tools we already use?', a: 'Approvals and alerts in Microsoft Teams are built and not yet in use. Signed work exports to your accounting system.' },
    { q: 'Can Etyme run the program for us?', a: 'Yes, if you would rather not staff it yourselves. Etyme can run it as your MSP, on the same record.' },
  ],
} as const

export const START = {
  kicker: 'Founding firms · 5 spots',
  heading: 'Start with your own contractors.',
  lead: 'Tell us the shape of your firm. We set up your tenant with you — your suppliers, your rates, your door — on your real contractors, not a demo.',
  points: [
    'No card, no contract to start',
    'We do the setup with you — suppliers invited at no cost to them',
    'Founding firms keep their terms when pricing starts',
  ],
  talkLead: 'Prefer to talk first? Email',
  talkTail: '— one sentence is enough.',
  address: 'support@etyme.com',
  panelHeading: 'Open your company',
  panelLine: 'Sign up with your work account. It takes a minute, and the company works at once.',
} as const

export const SAMPLE_NOTE = 'The Ask Etyme sample counts our own staffing firm’s live record when the page loads. It shows counts only: never a name, a rate or a client.'

/** The headline as one line, the way a reader says it. */
export const HOME_HEADLINE = `${HERO.line1} ${HERO.line2}`

/** The hero's lines, in reading order: the badge first, then the headline and what follows it. */
export function homeHeroLines(): string[] {
  return [HOME_BADGE, HOME_HEADLINE, HERO.sub, HERO.offer, START_FREE.t, HERO.seeRole, HERO.micro, ...HERO.stats.flatMap((s) => [s.b, s.s])]
}

/** Every line below the hero that is the page's own text, in reading order; the sample's lines go where the Ask panel is. */
export function homeBodyLines(sample: string[] = []): string[] {
  return [
    ROLES.kicker, ROLES.heading, ROLES.lead, ...ROLES.cards.flatMap((c) => [c.h, c.p, ROLES.link]), ROLES.cta, ROLES.ctaLine,
    ASK.kicker, ASK.heading, ASK.lead, ASK.title, ASK.tag, ...sample,
    ASK.doorsHeading, ...ASK.doors.flatMap((d) => [d.h, d.p]), ASK.doorsNote, ASK.cta, ASK.ctaLine,
    GUARANTEE.kicker, GUARANTEE.heading, GUARANTEE.sub, ...GUARANTEE.items, GUARANTEE.cta, GUARANTEE.ctaLine,
    FEATURES,
    PRICE.kicker, PRICE.heading, PRICE.body, PRICE.button, PRICE.rateCard.t, PRICE.notHeading, ...PRICE.not.flatMap((n) => [n.b, n.t]),
    ...planLines(),
    RESOURCES.kicker, RESOURCES.heading, ...RESOURCES.cards.flatMap((c) => [c.h, c.p, c.link]),
    FAQ.kicker, FAQ.heading, ...FAQ.items.flatMap((i) => [i.q, i.a]),
    START.kicker, START.heading, START.lead, ...START.points, `${START.talkLead} ${START.address} ${START.talkTail}`,
    START.panelHeading, START.panelLine, START_FREE.t,
    SAMPLE_NOTE,
  ]
}

/** Every word the plans print, for the guards that read the page's own words. */
export function planLines(): string[] {
  return [
    PLANS.kicker, PLANS.heading,
    ...PLANS.tabs.flatMap((tab) => [tab.label, ...tab.cards.flatMap((c) => [
      c.name, c.who, ...(c.flag ? [c.flag] : []), c.price, ...(c.unit ? [c.unit] : []), c.terms, c.action.t, ...c.points,
    ])]),
    PLANS.note, ...PLANS.fine,
  ]
}
