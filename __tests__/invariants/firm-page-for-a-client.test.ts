import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

/**
 * A staffing or bench firm's public page, read by a client (the Tapin
 * walk, 2026-10-29: "a client reads nothing to act on: nobody coming
 * free, no ask box, no contact").
 */

type Row = Record<string, any>
const h = vi.hoisted(() => ({
  company: null as Row | null,
  people: [] as Row[],
  rolling: [] as Row[],
  bench: [] as Row[],
  working: [] as string[],
  seats: [] as Row[],
  notices: [] as Row[],
  leads: [] as Row[],
  noticeCount: 0,
  asks: [] as Row[],
  askCount: 0,
  askWriteFails: false,
  askCountWhere: null as Row | null,
  order: [] as string[],
  courses: [] as Row[],
}))

vi.mock('@/lib/alerts', () => ({ reportError: vi.fn() }))
vi.mock('@/lib/notify', () => ({
  notify: vi.fn(async (n: Row) => { h.order.push('notice'); h.notices.push(n); return { id: `n-${h.notices.length}` } }),
}))
vi.mock('@/lib/db', () => {
  const prisma: Row = {
    company: {
      findFirst: async ({ select }: Row) => (select?.peopleInCharge ? h.company : h.company && { id: h.company.id, name: h.company.name }),
    },
    // Tapin is grandfathered: no Website switch was ever written for it (record 123).
    pluginSwitch: { count: async () => 0 },
    person: { findMany: async ({ where }: Row) => h.people.filter((p) => where.id.in.includes(p.id)) },
    sellContract: {
      count: async () => 0,
      findMany: async ({ where }: Row) => {
        if (where.personId) return h.working.filter((id) => where.personId.in.includes(id)).map((personId) => ({ personId }))
        if (where.endDate) return h.rolling
        return []
      },
    },
    consultantProfile: { findMany: async () => [] },
    verification: { findMany: async () => [] },
    course: { findMany: async () => h.courses },
    requirement: { findMany: async () => [] },
    // The Owner's yes and take-downs on jobs (record 158); none here.
    event: { findMany: async () => [] },
    submission: { findMany: async () => [] },
    invoice: { findMany: async () => [] },
    benchListing: {
      // The query asks for GRANTED, live, shown beyond the firm; the mock
      // hands back every row so the pure gate is what is tested.
      findMany: async () => h.bench,
    },
    notification: { count: async () => h.noticeCount },
    pageAsk: {
      count: async ({ where }: Row) => { h.askCountWhere = where; return h.askCount },
      create: async ({ data }: Row) => {
        if (h.askWriteFails) throw new Error('the database is away')
        h.order.push('record'); h.asks.push(data); return { id: `ask-${h.asks.length}` }
      },
    },
    context: { findMany: async () => h.seats },
    marketingLead: {
      upsert: async (a: Row) => { h.leads.push(a); return { id: 'lead' } },
      findUnique: async () => null,
    },
  }
  return { prisma }
})

import { publicSite } from '@/lib/public-site'
import { GET as siteFeed } from '@/app/api/site/[slug]/route'
import { POST as askFirm } from '@/app/api/site/[slug]/ask/route'
import { firmContact, mayShowPublicly, FIRM_ASK_COPY, firmAskThanks, ASKS_PER_HOUR } from '@/lib/public-site/firm-page'
import { joinReply, joinReplyFor, joinReplyNoLetter, joinProblems, JOIN_BENCH_COPY, JOIN_EMAIL_NO_LETTER, TOO_MANY_SAYS } from '@/lib/public-site/join-bench'
import { NOBODY_READS } from '@/lib/public-site/firm-page'
import {
  check, copyFrom, britishSpellings, wordsNobodyUses, unverifiableClaims, readsAsAimedAtSuppliers, longSentences,
} from '@/lib/positioning'
import { writeFromRules, DEFAULT_HEADINGS, keepsTheHouseWords, saysItTrains, type SiteFacts } from '@/lib/site-voice'

const NOW = new Date()
const days = (n: number) => new Date(NOW.getTime() + n * 86_400_000)
const yes = { state: 'GRANTED', revokedAt: null, staysUntil: null, showInMatches: true, showBeforeFree: true }

function tapin(over: Row = {}): Row {
  return {
    id: 'tapin', name: 'Tapin', slug: 'tapin', kind: 'VENDOR', supplierPosture: 'BENCH',
    siteLiveAt: new Date('2026-10-29T00:00:00Z'), networkVerifiedAt: null, domain: null, domainVerified: false,
    claimedAt: new Date('2026-10-17T00:00:00Z'), _count: { contexts: 3 },
    siteTagline: null, siteIntro: null, siteHeadings: null, siteWrittenBy: null,
    phone: '(415) 555-0142', accountsEmail: 'Accounts@tapin.test', showPeopleOnPage: false,
    peopleInCharge: [
      { duty: 'OWNER', name: null, personId: 'sharath' },
      { duty: 'BILLING_CONTACT', name: 'Ravi Kalra', personId: null },
    ],
    locations: [{ city: 'San Antonio', state: 'TX', country: 'US' }],
    ...over,
  }
}

const benchRow = (personId: string, listing: Row, profile: Row = {}) => ({
  id: `listing-${personId}`, grantedAt: NOW,
  ...listing,
  consultant: { personId, headline: 'Data engineer', skills: ['Python', 'Spark'], location: 'San Antonio, TX', ...profile },
})

beforeEach(() => {
  h.company = tapin()
  h.people = [{ id: 'sharath', name: 'Sharath Madavaram', primaryEmail: 'sharath@etyme.com' }]
  h.rolling = []
  h.bench = []
  h.working = []
  h.seats = [{ personId: 'sharath' }, { personId: 'oliver' }]
  h.notices = []
  h.leads = []
  h.noticeCount = 0
  h.asks = []
  h.askCount = 0
  h.askWriteFails = false
  h.askCountWhere = null
  h.order = []
  h.courses = []
})

describe('a bench firm’s page, read by a client', () => {
  it('a client reading a bench firm’s page sees who is coming free, with no name or rate, an ask box and the firm’s contact', async () => {
    h.bench = [benchRow('marisol', yes)]
    h.rolling = [{
      id: 'sc-1', endDate: days(12), companyId: 'tapin',
      company: { id: 'tapin', name: 'Tapin' },
      clientCompany: { name: 'Brightmoor Staffing', kind: 'VENDOR' }, endClientCompany: { name: 'Northbend Athletic', kind: 'CLIENT' },
      person: {
        id: 'anika', name: 'Anika Shah',
        consultant: {
          headline: 'QA lead', skills: ['Selenium'], location: 'Austin, TX', rateFloor: 9_500,
          listings: [{ companyId: 'tapin', ...yes }],
        },
      },
      rolloff: null,
    }]
    const site = (await publicSite('tapin'))!
    expect(site.comingFree.map((c) => [c.headline, c.daysUntilFree])).toEqual([['Data engineer', 0], ['QA lead', 12]])
    expect(site.comingFreeSummary).toBe('1 person free now, 1 more within three months.')
    const shown = JSON.stringify(site.comingFree)
    for (const never of ['Marisol', 'Anika', 'Shah', '9500', '9_500', 'Northbend', 'Brightmoor', 'rate']) {
      expect(shown, never).not.toContain(never)
    }

    expect(site.askBox).toBe(true)
    expect(site.contact).toEqual({ phone: '(415) 555-0142', accountsEmail: 'accounts@tapin.test', people: [] })
    // A person's own address never reaches the page, even where it is known.
    expect(JSON.stringify(site)).not.toContain('sharath@etyme.com')

    const page = readFileSync(join(process.cwd(), 'src/app/site/[slug]/site-view.tsx'), 'utf8')
    expect(page).toContain('<Ask source="GENERATED_SITE" firm={{ slug: site.slug, name: site.name }} />')
    // Record 164: the Owner may hide the block; otherwise it is drawn whenever the firm set a contact.
    expect(page).toMatch(/if \(site\.contact && site\.look\.showContact\) out\.contact = <Contact/)
    // The date reads as a date, never the ISO string.
    expect(page).toContain('{formatDayLong(site.liveSince)}')
  })

  it('only a person who said yes to being shown beyond the firm appears on the open internet', () => {
    expect(mayShowPublicly(yes, NOW, false)).toBe(true)
    expect(mayShowPublicly({ ...yes, state: 'INVITED' }, NOW, false)).toBe(false)
    expect(mayShowPublicly({ ...yes, showInMatches: false }, NOW, false)).toBe(false)
    expect(mayShowPublicly({ ...yes, revokedAt: days(-1) }, NOW, false)).toBe(false)
    expect(mayShowPublicly({ ...yes, staysUntil: days(-1) }, NOW, false)).toBe(false)
    expect(mayShowPublicly({ ...yes, showBeforeFree: false }, NOW, true)).toBe(false)
  })

  it('somebody on a running contract is never said to be free now', async () => {
    h.bench = [benchRow('ravi', yes)]
    h.working = ['ravi']
    const site = (await publicSite('tapin'))!
    expect(site.comingFree).toEqual([])
    expect(site.comingFreeSummary).toBeNull()
  })

  it('a firm with no contact set shows the ask box and nothing invented', async () => {
    h.company = tapin({ phone: null, accountsEmail: '  ', peopleInCharge: [] })
    const site = (await publicSite('tapin'))!
    expect(site.contact).toBeNull()
    expect(site.askBox).toBe(true)
    expect(firmContact({ phone: ' ', accountsEmail: 'not an address', inCharge: [{ duty: 'HR', name: null, seatedName: null }] })).toBeNull()
  })

  it('a company page prints the firm\'s phone and accounts email and no person\'s name until the Owner opts in', async () => {
    const site = (await publicSite('tapin'))!
    expect(site.contact).toEqual({ phone: '(415) 555-0142', accountsEmail: 'accounts@tapin.test', people: [] })
    for (const never of ['Sharath', 'Madavaram', 'Ravi', 'Kalra']) expect(JSON.stringify(site), never).not.toContain(never)
    const page = readFileSync(join(process.cwd(), 'src/app/site/[slug]/site-view.tsx'), 'utf8')
    // The block still draws its heading, phone and accounts rows with no person row.
    expect(page).toContain('Contact {site.name}')
    expect(page).toContain('contact.phone &&')
    expect(page).toContain('contact.accountsEmail &&')
  })

  it('the public data feed carries no person\'s name until the Owner opts in', async () => {
    const res = await siteFeed(new NextRequest('http://x/api/site/tapin'), { params: Promise.resolve({ slug: 'tapin' }) })
    const body = JSON.stringify(await res.json())
    for (const never of ['Sharath', 'Madavaram', 'Ravi', 'Kalra']) expect(body, never).not.toContain(never)
    expect(body).toContain('accounts@tapin.test')
  })

  it('after the Owner opts in, the page shows the Owner, HR and billing contacts by name', async () => {
    h.company = tapin({
      showPeopleOnPage: true,
      peopleInCharge: [
        { duty: 'OWNER', name: null, personId: 'sharath' },
        { duty: 'HR', name: 'Dana Whitfield', personId: null },
        { duty: 'BILLING_CONTACT', name: 'Ravi Kalra', personId: null },
      ],
    })
    const site = (await publicSite('tapin'))!
    expect(site.contact!.people).toEqual([
      { role: 'Owner', name: 'Sharath Madavaram' }, { role: 'HR', name: 'Dana Whitfield' }, { role: 'Billing', name: 'Ravi Kalra' },
    ])
  })

  it('Tapin\'s public page shows the firm and no person', async () => {
    h.company = tapin({ phone: null, accountsEmail: null })
    const site = (await publicSite('tapin'))!
    // Only people were set: nothing is invented, the firm is named, the Ask box and Join the bench stay.
    expect(site.name).toBe('Tapin')
    expect(site.contact).toBeNull()
    expect(site.askBox).toBe(true)
    expect(site.joinBench).toBe(true)
    expect(JSON.stringify(site)).not.toContain('Sharath')
  })

  it('a client’s page, an MSP’s and an integrator’s carry no ask box for a client', async () => {
    for (const kind of ['CLIENT', 'MSP', 'GSI']) {
      h.company = tapin({ kind })
      expect((await publicSite('tapin'))!.askBox, kind).toBe(false)
    }
  })
})

const ask = (body: Row) =>
  askFirm(
    new NextRequest('http://x/api/site/tapin/ask', { method: 'POST', body: JSON.stringify({ filledInMs: 6000, ...body }) }),
    { params: Promise.resolve({ slug: 'tapin' }) }
  )

describe('the ask box on a firm’s page', () => {
  it('a client’s question lands in the firm’s own Ask Etyme, naming who asked and what, and never in Etyme’s lead list', async () => {
    const res = await ask({ email: 'Dana@Northbend.example', asked: 'A data engineer in Ohio from December.', name: 'Dana Whitfield', companyName: 'Northbend' })
    expect(res.status).toBe(200)
    expect((await res.json()).data.says).toBe(firmAskThanks('Tapin'))
    expect(h.notices.map((n) => n.personId)).toEqual(['sharath', 'oliver'])
    expect(h.notices[0].companyId).toBe('tapin')
    expect(h.notices[0].title).toBe('Dana Whitfield at Northbend asked from your page: “A data engineer in Ohio from December.”')
    expect(h.notices[0].body).toContain('Write back to dana@northbend.example.')
    expect(h.notices.map((n) => n.data.pageAsk)).toEqual(['FIRST', 'COPY'])
    expect(h.leads).toHaveLength(0)
    expect(h.asks).toHaveLength(1)
    const route = readFileSync(join(process.cwd(), 'src/app/api/site/[slug]/ask/route.ts'), 'utf8')
    expect(route).not.toMatch(/marketingLead|tellStaff/)
  })

  it('a question with no email or no words is refused in a sentence and nothing is written', async () => {
    const noMail = await ask({ asked: 'Need a nurse' })
    expect(noMail.status).toBe(422)
    expect((await noMail.json()).error.message).toBe('Your email, so the firm can write back.')
    const noWords = await ask({ email: 'a@b.example', asked: '' })
    expect((await noWords.json()).error.message).toBe('Say what you need. A sentence is enough.')
    expect(h.notices).toHaveLength(0)
  })

  it('a question asked on a firm’s page is kept as one record before any seat is told', async () => {
    const res = await ask({ email: 'Dana@Northbend.example', asked: 'A data engineer in Ohio from December.', name: 'Dana Whitfield', companyName: 'Northbend' })
    expect(res.status).toBe(200)
    expect(h.asks).toHaveLength(1)
    expect(h.asks[0]).toMatchObject({ companyId: 'tapin', asked: 'A data engineer in Ohio from December.', replyTo: 'dana@northbend.example', name: 'Dana Whitfield', companyName: 'Northbend' })
    // One record however many seats are told, and it comes first.
    expect(h.notices).toHaveLength(2)
    expect(h.order).toEqual(['record', 'notice', 'notice'])
  })

  it('where the record cannot be written, no seat is told and the visitor reads that it did not send', async () => {
    h.askWriteFails = true
    const res = await ask({ email: 'a@b.example', asked: 'Hello there' })
    expect(res.status).toBe(500)
    expect((await res.json()).error.message).toBe('That did not send. Try again in a minute.')
    expect(h.notices).toHaveLength(0)
  })

  it('the hour’s cap counts kept questions', async () => {
    h.askCount = 29
    expect((await ask({ email: 'a@b.example', asked: 'Hello there' })).status).toBe(200)
    expect(h.askCountWhere).toMatchObject({ companyId: 'tapin' })
    expect(h.askCountWhere!.createdAt.gte).toBeInstanceOf(Date)
    h.askCount = ASKS_PER_HOUR
    h.notices = []
    h.asks = []
    h.noticeCount = 0
    expect((await ask({ email: 'a@b.example', asked: 'Hello there' })).status).toBe(429)
    expect(h.asks).toHaveLength(0)
    expect(h.notices).toHaveLength(0)
    // Notices no longer decide it: a firm told 30 times by copies is not capped by them.
    h.askCount = 0
    h.noticeCount = 500
    expect((await ask({ email: 'a@b.example', asked: 'Hello there' })).status).toBe(200)
  })

  it('a form filled by a script, or a page past its hour’s cap, sends nothing', async () => {
    expect((await ask({ email: 'a@b.example', asked: 'Hello there', company_website: 'x' })).status).toBe(422)
    h.askCount = ASKS_PER_HOUR
    expect((await ask({ email: 'a@b.example', asked: 'Hello there' })).status).toBe(429)
    expect(h.notices).toHaveLength(0)
    expect(h.asks).toHaveLength(0)
  })

  it('a page that takes no questions refuses them on the route as well as on the screen', async () => {
    h.company = tapin({ kind: 'CLIENT' })
    expect((await ask({ email: 'a@b.example', asked: 'Hello there' })).status).toBe(404)
    expect(h.notices).toHaveLength(0)
  })

  it('the ask box speaks plainly and passes the same guards as every public page', () => {
    const words = [FIRM_ASK_COPY.heading('Tapin'), FIRM_ASK_COPY.means('Tapin'), firmAskThanks('Tapin'),
      FIRM_ASK_COPY.emailLabel, FIRM_ASK_COPY.askLabel, FIRM_ASK_COPY.askPlaceholder]
    const rules = check({ hero: [words[0]], body: words }).map((f) => f.rule)
    expect(rules).not.toContain('neutrality')
    expect(rules).not.toContain('never-lead-with-ai')
    for (const w of words) expect(w).not.toMatch(/\$|rate|guarantee|within \d+ hours|instantly/i)
  })
})

describe('Join the bench, said only as far as it is true', () => {
  it('the page never claims a letter went when none could', () => {
    expect(joinReplyFor('Tapin', false)).toBe('Tapin has your address and will be in touch.')
    expect(joinReplyNoLetter('Tapin')).not.toMatch(/letter|email|sent|on its way/i)
    expect(joinReplyFor('Tapin', true)).toBe(joinReply('Tapin'))
    const route = readFileSync(join(process.cwd(), 'src/app/api/site/[slug]/join/route.ts'), 'utf8')
    // One function knows whether email can leave (lib/notify/mail-leaves, 6bd3b86a).
    expect(route).toContain('joinReplyFor(firm.name, mailLeaves())')
    expect(route).not.toContain('emailSender() !== null')
  })

  it('where no email can leave, the email field on Join the bench says the ask shows in Etyme, never that a letter goes', () => {
    const empty = (letterCanLeave: boolean) => joinProblems({ name: 'Jo Park', email: '' }, letterCanLeave).find((p) => p.field === 'email')!.says
    expect(empty(true)).toBe('Your email. The letter that asks for your yes goes there.')
    expect(empty(false)).toBe(JOIN_EMAIL_NO_LETTER)
    expect(JOIN_EMAIL_NO_LETTER).toBe('Your email. The ask for your yes shows in Etyme when you sign in with it.')
    expect(JOIN_EMAIL_NO_LETTER).not.toMatch(/letter|sent|on its way/i)
  })

  it('whether email can leave is read on the server, by the route and by the page that hands it to the form, never in the browser', () => {
    const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')
    expect(read('src/app/api/site/[slug]/join/route.ts')).toContain('joinProblems({ name: body.name as string, email: body.email as string }, mailLeaves())')
    expect(read('src/app/site/[slug]/site-view.tsx')).toContain('<JoinBench slug={site.slug} letterCanLeave={mailLeaves()} />')
    const form = read('src/app/site/[slug]/join-bench.tsx')
    expect(form).toContain('joinProblems({ name, email }, letterCanLeave)')
    // The browser cannot see the server's email keys, so the form never asks itself.
    expect(form).not.toContain('mail-leaves')
  })
})

describe('the words on a firm’s public page (the second Tapin walk, 2026-10-31)', () => {
  const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')
  const PAGE = read('src/app/site/[slug]/site-view.tsx')

  /** The rules-written voice for the kinds of firm whose pages a stranger opens. */
  function ruleVoices(): string[] {
    const base: SiteFacts = {
      name: 'Tapin', kind: 'VENDOR', posture: 'BENCH', skills: [], locations: [], placements: 0, activeNow: 0,
      clients: 0, openPositions: 0, comingFree: 0, trainingCourses: 0,
    }
    const facts: SiteFacts[] = [
      base,
      { ...base, posture: 'PRIME', skills: ['Registered nurse', 'ICU'], locations: ['San Antonio, TX'], placements: 3, clients: 1, comingFree: 2 },
      { ...base, placements: 7, clients: 2, trainingCourses: 1 },
      { ...base, kind: 'CLIENT', posture: null, openPositions: 2, activeNow: 5, clients: 1, locations: ['Dayton, OH'] },
      { ...base, kind: 'MSP', posture: null },
    ]
    return facts.flatMap((f) => { const v = writeFromRules(f); return [v.tagline, v.intro] })
  }

  it('under the Clients figure the page says company or companies, the way a US buyer says it', () => {
    expect(PAGE).toContain("{site.track.clients === 1 ? 'company' : 'companies'}")
    expect(britishSpellings(PAGE)).toEqual([])
  })

  it('every word Etyme writes on a firm’s page is plain, American, and never says desk or program office', () => {
    const said = [
      ...copyFrom(PAGE),
      ...Object.values(DEFAULT_HEADINGS),
      FIRM_ASK_COPY.heading('Tapin'), FIRM_ASK_COPY.means('Tapin'), FIRM_ASK_COPY.emailLabel, FIRM_ASK_COPY.askLabel,
      FIRM_ASK_COPY.askPlaceholder, firmAskThanks('Tapin'),
      ...Object.values(JOIN_BENCH_COPY).filter((v): v is string => typeof v === 'string'),
      joinReply('Tapin'), joinReplyNoLetter('Tapin'),
      ...ruleVoices(),
    ]
    // A refusal tells the reader when to try again ("in an hour"), which is
    // an instruction rather than a promised speed, so it is read for the
    // words and not for claims.
    const refusals = [FIRM_ASK_COPY.failed, NOBODY_READS, TOO_MANY_SAYS].join(' ')
    expect(wordsNobodyUses(refusals)).toEqual([])
    expect(britishSpellings(refusals)).toEqual([])
    expect(longSentences(refusals, 25)).toEqual([])
    // The page's own sentences are read, not only its constants.
    expect(said).toContain('Rates are agreed with each supplier and are not published here.')
    expect(said.join(' ')).toContain('It is not a recommendation from Etyme.')
    const text = said.join(' ')
    expect(wordsNobodyUses(text)).toEqual([])
    expect(britishSpellings(text)).toEqual([])
    expect(unverifiableClaims(text)).toEqual([])
    expect(readsAsAimedAtSuppliers(text)).toEqual([])
    // Per string, since a heading and a label carry no full stop to end on.
    for (const w of said) expect(longSentences(w, 25), w).toEqual([])
    // Two lines that read as jargon or an idiom to a reader whose first language is not English.
    expect(text).not.toMatch(/open to the network|vouched for/i)
    const rules = check({ hero: [], body: said }).map((f) => f.rule)
    expect(rules).not.toContain('neutrality')
    expect(rules).not.toContain('never-lead-with-ai')
  })

  it('the model that writes a firm’s page is asked for American English and plain words, and a draft that breaks either is not used', () => {
    const voice = read('src/lib/site-voice.ts')
    expect(voice).not.toMatch(/default to British/i)
    expect(voice).toContain('American English, always')
    // The rule is said in other words, and the source never holds either word:
    // the check reads the one list in lib/positioning (two-words.test.ts reads the prompt).
    expect(voice).toContain('The firm that runs a client\'s program is an MSP.')
    expect(wordsNobodyUses(voice)).toEqual([])
    expect(voice).toContain("import { britishSpellings, wordsNobodyUses } from '@/lib/positioning'")
    expect(voice).toContain('if (!keepsTheHouseWords(parsed)) return null')
    const clean = { tagline: 'ICU nurses, out of San Antonio, TX.', intro: '3 placements across 1 organization.' }
    expect(keepsTheHouseWords(clean)).toBe(true)
    // Each word built from parts, so this file holds no British word for the spelling invariant.
    const british = ['organi' + 'sation', 'speciali' + 'sed', 'lic' + 'ence']
    for (const w of british) expect(keepsTheHouseWords({ ...clean, intro: `Placements across 1 ${w}.` }), w).toBe(false)
    expect(keepsTheHouseWords({ ...clean, intro: 'Ask our recruiting desk.' })).toBe(false)
    expect(keepsTheHouseWords({ ...clean, headings: { comingFree: 'Ready for your program office' } })).toBe(false)
  })

  it('when a client’s question fails to send, the firm’s page never tells them to write to Etyme', () => {
    expect(FIRM_ASK_COPY.failed).toBe('That did not send. Try again in a minute.')
    expect(FIRM_ASK_COPY.failed).not.toMatch(/\bus\b|Etyme/)
    expect(read('src/app/site/ask.tsx')).toContain("firm ? FIRM_ASK_COPY.failed : 'That did not send. Try again, or write to us directly.'")
  })
})

describe('a firm’s public page never says it trains people (the founder, 2026-11-14, record 69)', () => {
  const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')
  const course = { title: 'Spark for data engineers', category: 'Data', duration: 12, price: 0, isPublic: true }

  it('a firm that runs public courses shows a client no course, no training section and no word about training', async () => {
    h.courses = [course]
    const site = (await publicSite('tapin'))!
    const said = JSON.stringify(site)
    expect(said).not.toContain('Spark for data engineers')
    expect(saysItTrains(`${site.tagline} ${site.intro}`)).toBe(false)
    expect('training' in site).toBe(false)
  })

  it('the firm’s page has no training section for any firm', () => {
    const page = read('src/app/site/[slug]/page.tsx')
    expect(page).not.toContain('site.training')
    expect(page).not.toContain('Training they run')
    expect(page).not.toContain('Open to consultants on their bench')
    expect(Object.keys(DEFAULT_HEADINGS)).not.toContain('training')
  })

  it('the intro written from a firm’s own numbers never counts its courses', () => {
    const base: SiteFacts = {
      name: 'Tapin', kind: 'VENDOR', posture: 'BENCH', skills: ['Spark'], locations: [], placements: 0, activeNow: 0,
      clients: 0, openPositions: 0, comingFree: 0, trainingCourses: 3,
    }
    for (const f of [base, { ...base, placements: 4, clients: 2 }, { ...base, comingFree: 1 }]) {
      const v = writeFromRules(f)
      expect(saysItTrains(`${v.tagline} ${v.intro}`), v.intro).toBe(false)
    }
  })

  it('a written page that says the firm trains people is not used, and the model is never told about courses', () => {
    const clean = { tagline: 'Data engineers in San Antonio, TX.', intro: 'Four placements across two companies.' }
    expect(keepsTheHouseWords(clean)).toBe(true)
    expect(keepsTheHouseWords({ ...clean, intro: 'We train every consultant on Spark.' })).toBe(false)
    expect(keepsTheHouseWords({ ...clean, intro: '3 courses open to consultants on their bench.' })).toBe(false)
    expect(read('src/lib/site-voice.ts')).not.toContain('Training courses they run: ${f.trainingCourses}')
  })

  it('an intro saved before the rule that names the firm’s courses is not printed, and the page writes its own', async () => {
    h.company = tapin({ siteTagline: 'Data engineers in San Antonio, TX.', siteIntro: '2 courses open to consultants on their bench.' })
    const site = (await publicSite('tapin'))!
    expect(site.intro).not.toContain('courses')
    expect(site.tagline).toBe('Data engineers in San Antonio, TX.')
  })
})
