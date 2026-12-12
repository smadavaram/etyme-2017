/**
 * About, contact and the security position, as data.
 *
 * ── One screen each. Decided by the founder, 2026-10-15 ──────────────
 *
 * "AI slop … no one is reading large content. Read all the public pages
 * like security documentation etc; make it real and make it simple." He
 * said "Build it" on a drawing of every public page cut to one screen,
 * and About and Security are written here as drawn:
 *
 *   - About was ten sections and 1,600 words: the four questions and why
 *     nobody can answer them, one hire in six milestones, what it sits
 *     beside, how we work, the two ways, neutrality and the price, all
 *     moved there from the home page on 2026-09-27. It was five lines:
 *     what we build, what we never do, the two ways, the price, where we
 *     are. It is four since 2026-11-22, when the two ways left (below). The rest left the site on purpose; the home page's panel
 *     answers the four questions by showing them.
 *   - Security was 630 words. It is what is done, what is not done yet,
 *     what comes next in order with no date, and how to report a problem.
 *     The drawing had a link to "the long version, for a security
 *     review". The long version is `docs/security-posture.md`, which is
 *     not published anywhere a reader can open it, so the link is not
 *     drawn rather than pointing at nothing.
 *
 * Contact is unchanged.
 *
 * ── What each line stands on ─────────────────────────────────────────
 *
 * Every security line is a claim `docs/security-posture.md` makes with
 * the file behind it. The drawing named the two sign-in providers; no
 * public page names a company (`lib/positioning`), so the sign-in lines
 * say "your directory". Since 2026-11-12 they say what `lib/identity`
 * does: a company may require its own directory alone, a person the
 * directory turns off is signed out on the next request, and a seat
 * invited on a personal address at a company with a directory holds no
 * money or signing act; SAML is said as not built. The internal posture
 * file still calls directory sign-in not built (section 2), and is
 * regulatory's to correct. Nothing here has a date, because no date is
 * contracted.
 */

import { ADDRESS } from './nav'
import { PRICING_BLOCKS, PRICING_LEDE, PARTNER_BLOCKS } from './pricing-words'

export interface Block {
  id: string
  title: string
  paragraphs?: string[]
  items?: { t: string; d: string }[]
  /**
   * Short lines, one fact each, with a dot: done (`ok`) or not done
   * (`no`). A line may open on a bold lead, as About's do.
   */
  lines?: { lead?: string; t: string }[]
  tone?: 'ok' | 'no'
  /** A numbered list, in the order the things in it will happen. */
  ordered?: string[]
  /** One small line under the block. */
  note?: string
  /** One plain link under the block, to the text that rules it. */
  link?: { t: string; href: string }
}

/**
 * The two ways to run a program on the record, in the founder's two
 * labels (decided 2026-09-20). About named both in one line until
 * 2026-11-22; the census letter reads the labels from here.
 */
export const TWO_WAYS: { label: string; says: string }[] = [
  {
    label: 'VMS software',
    says: 'Your own program manager runs the program on Etyme. Your people hold the seats. Etyme holds the record and the rules.',
  },
  {
    label: 'MSP provider',
    says: 'Etyme staff sit in seats your company grants them, work to your rules, and every read they make is logged.',
  },
]

export interface CompanyPage {
  route: '/about' | '/contact' | '/security' | '/pricing' | '/refunds' | '/partners'
  eyebrow: string
  title: string
  lede: string
  blocks: Block[]
}

export const ABOUT: CompanyPage = {
  route: '/about',
  eyebrow: 'About Etyme',
  title: 'About Etyme',
  lede: 'One list of every contractor, across every supplier.',
  blocks: [
    {
      id: 'about',
      title: '',
      tone: 'ok',
      lines: [
        // The drawing's line began "Software a company uses"; the word reads
        // as software staffing to the horizontal guard (lib/positioning),
        // which a buyer of travel nurses must not read. "A system" says the
        // same thing.
        { lead: 'What we build.', t: 'A system a company uses to manage contractors from all its suppliers: jobs, submissions, timesheets and invoices.' },
        // Until 2026-11-14 this line said Etyme never supplies workers and
        // never runs a bench. The founder's bench firm runs on Etyme as a
        // supplier like any other (docs/decisions/69), so that is no longer
        // a sentence a reader can check, and no page says it or its
        // opposite. What stays is what the product does for every supplier
        // alike, each half shown elsewhere on this site: rates closed at
        // every level (the documentation's who-does-what) and every look
        // logged (Security).
        { lead: 'The same for every supplier.', t: 'A supplier’s rates are never shown to another supplier. Every look at a person’s record is logged.' },
        // Two lines left on 2026-11-22, on the owner's sales-ready batch
        // (docs/decisions/110, item 4: the positioning lines he ruled out).
        // "Two ways to use it" named Etyme as software of one acronym and as
        // a provider of another, and the price line's last sentence said how
        // Etyme would be paid as that provider. About now says one thing:
        // the category's own span. `TWO_WAYS` stays above for the census
        // letter, which is not a public page.
        // Decision 210 (§1): one tier system, no editions.
        { lead: 'Price.', t: 'Free for 60 days. Every tier is on the price page.' },
        { lead: 'Where we are.', t: `${ADDRESS.company}, ${ADDRESS.street}, ${ADDRESS.city}. ${ADDRESS.phone}.` },
      ],
    },
  ],
}

export const CONTACT: CompanyPage = {
  route: '/contact',
  eyebrow: 'Contact',
  title: 'A person answers.',
  lede:
    'Questions about contractors, suppliers or the example program go to a person at Etyme in Durham, North Carolina. ' +
    'Nobody here is a bot, and nothing you send starts a sequence of emails.',
  blocks: [
    {
      id: 'office',
      title: 'Headquarters',
      paragraphs: [
        ADDRESS.company,
        ADDRESS.street,
        ADDRESS.city,
        ADDRESS.phone,
      ],
    },
    {
      id: 'write',
      title: 'Write to us',
      items: [
        { t: ADDRESS.email, d: 'Help with an account, the example program, or the documentation.' },
        { t: 'sales@etyme.com', d: 'Anything about running your own program on Etyme, or having Etyme run it.' },
      ],
    },
    {
      id: 'ask',
      title: 'Or leave a sentence',
      paragraphs: [
        'An email address and a sentence are enough. A person reads it and writes back, and your address is used for that reply and nothing else.',
      ],
    },
  ],
}

export const SECURITY: CompanyPage = {
  route: '/security',
  eyebrow: 'Security',
  title: 'Security',
  // The drawing's line was "What is done, and what is not done yet." It
  // names the records it is about, because every public page says what
  // kind of thing this is above the fold (lib/positioning, category first).
  lede: 'What protects your contractor and supplier records, and what is not done yet.',
  blocks: [
    {
      id: 'done',
      title: 'Done',
      tone: 'ok',
      lines: [
        { t: 'A company sees only its own records. The database filters them, not the screen.' },
        // Sign-in, as built 2026-11-11 and walked on 2026-11-12: a company's
        // own directory, the directory-only mode, a person the directory
        // turns off losing the session on the next request, and the limit
        // on a seat invited on a personal address (lib/identity/policy).
        { t: 'A company can require sign-in through its own directory alone.' },
        { t: 'Turned off in your directory, a person is out on their next click.' },
        { t: 'At a company with a directory, a personal-address seat cannot bill, pay or sign.' },
        { t: 'Every look at a person’s record is logged, and so is every refusal.' },
        { t: 'Nobody approves their own hours, job request or recommended supplier.' },
        { t: 'A person can download or erase their own data. Signed hours and amounts stay.' },
        { t: 'Our staff are emailed when something fails.' },
      ],
    },
    {
      id: 'not',
      title: 'Not done yet',
      tone: 'no',
      lines: [
        { t: 'No independent security report, no ISO 27001 certificate, no penetration test.' },
        { t: 'SAML sign-in is not built.' },
        { t: 'Etyme does not enforce two-step sign-in. Your directory or account does.' },
        { t: 'Restoring from backup has not been tested. No disaster recovery plan.' },
        { t: 'Encryption is the hosting provider’s. Etyme has not checked it.' },
        { t: 'No named security officer.' },
      ],
    },
    {
      // The order of the attestations, decided 2026-10-13 (CLAUDE.md,
      // "Nine decisions", item 1): the test first, because a report
      // written over controls nobody has attacked is the wrong way round.
      id: 'next',
      title: 'Next, in this order',
      // No SOC 2 copy anywhere (Sharath, 2026-12-03; decision 155).
      ordered: ['Penetration test', 'An independent security report', 'ISO 27001'],
      note: 'No dates yet, because none is contracted.',
    },
    {
      id: 'report',
      title: 'Found a problem?',
      paragraphs: [`Write to ${ADDRESS.email}. Test only on the demo.`],
    },
  ],
}

// PRICING_REFUNDS_LINK (decision 213, item 5) is drawn under the tier cards in ./pricing-cards.
export const PRICING: CompanyPage = {
  route: '/pricing',
  eyebrow: 'Price',
  title: 'Price',
  lede: PRICING_LEDE,
  blocks: PRICING_BLOCKS,
}

/**
 * Refunds and cancellation (decision 213, item 5), linked from /pricing and
 * the footer. Every line is one the record already rules: Terms section 9
 * (free 60 days, day 61 unpaid read-only, nothing deleted, cancel any time),
 * decision 169 (a payment link per charge, no card kept) and decision 177
 * (an invoice is never edited; a credit note corrects it). Whether a paid
 * month is refunded is not ruled, so the page does not say.
 */
export const REFUNDS: CompanyPage = {
  route: '/refunds',
  eyebrow: 'Refunds and cancellation',
  title: 'Refunds and cancellation',
  lede: 'Cancel at any time. Your records of contractors and suppliers stay yours.',
  blocks: [
    {
      id: 'cancel',
      title: 'Cancelling',
      tone: 'ok',
      lines: [
        { t: 'Cancel at any time.' },
        { t: 'Free for 60 days. No card, no contract.' },
        { t: 'On day 61, an unpaid account becomes read-only.' },
        { t: 'Nothing is deleted.' },
      ],
    },
    {
      id: 'charges',
      title: 'Charges and mistakes',
      tone: 'ok',
      lines: [
        { t: 'Every charge is a payment link. No card is kept on file.' },
        { t: 'A bill is never edited. A mistake on a bill is corrected with a credit note.' },
      ],
      link: { t: 'Read the Terms, section 9: Fees', href: '/terms' },
    },
  ],
}

/** The partner terms, moved off /pricing by decision 213 (item 2). */
export const PARTNERS: CompanyPage = {
  route: '/partners',
  eyebrow: 'Partners',
  title: 'Partners',
  lede: 'Bring a firm that runs contractors and suppliers on Etyme, and share in what it pays.',
  blocks: PARTNER_BLOCKS,
}

export const COMPANY_PAGES: CompanyPage[] = [ABOUT, CONTACT, SECURITY, PRICING, REFUNDS, PARTNERS]

/** Every word a reader sees on a company page, split at the fold. */
export function copyOfCompanyPage(p: CompanyPage): { hero: string[]; body: string[] } {
  return {
    hero: [p.title, p.lede],
    body: p.blocks.flatMap((b) => [
      ...(b.title ? [b.title] : []),
      ...(b.paragraphs ?? []),
      ...(b.items ?? []).flatMap((i) => [i.t, i.d]),
      ...(b.lines ?? []).map((l) => (l.lead ? `${l.lead} ${l.t}` : l.t)),
      ...(b.ordered ?? []).map((o) => `${o}.`),
      ...(b.note ? [b.note] : []),
    ]),
  }
}
