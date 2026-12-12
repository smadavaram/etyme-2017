/**
 * The two-page conversion build, page one: etyme.com below the hero and
 * /pricing (Pax relaying Sharath, 2026-12-04; decisions 155 and 156).
 * Each sentence reads what a visitor reads on the rendered page.
 */
import { describe, it, expect, vi } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import LandingPage from '@/app/page'
import { homeSample } from '@/lib/public-site/home-sample'
import { corvaneContractors } from '@/lib/seed-corvane'
import { namedCompanies } from '@/lib/positioning'
import { PAIN, GUARANTEE, HONESTY, CAPTURE, PRICE, PLANS, START, START_FREE, HERO, homeBodyLines } from '@/lib/public-site/home-page-words'
import { ABOUT, PRICING, PARTNERS, SECURITY, COMPANY_PAGES, copyOfCompanyPage } from '@/lib/public-site/company'
import { checkComplianceCheckAsk, COMPLIANCE_CHECK_THANKS, COMPLIANCE_CHECK_ENDPOINT } from '@/lib/public-site/compliance-check'
import { CTA_PRIMARY } from '@/lib/public-site/grid'

vi.mock('@/lib/public-site/home-learnai-live', async () => {
  const { HomeLearnAI } = await import('@/lib/public-site/home-learnai')
  const { createElement: h } = await import('react')
  return { LiveHomeLearnAI: () => h(HomeLearnAI, { entry: null }) }
})

const ROOT = process.cwd()
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8')
const HTML = renderToStaticMarkup(createElement(LandingPage))
const text = (h: string) => h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ')
  .replace(/&amp;/g, '&').replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim()
const TEXT = text(HTML)
const PRICING_TEXT = (() => { const c = copyOfCompanyPage(PRICING); return [...c.hero, ...c.body].join(' ') })()
const ids = [...HTML.matchAll(/data-public-section="([^"]*)"/g)].map((m) => m[1])
const walk = (dir: string): string[] => readdirSync(join(ROOT, dir)).flatMap((n) => {
  const rel = `${dir}/${n}`
  return statSync(join(ROOT, rel)).isDirectory() ? walk(rel) : [rel]
})

describe('The home page below the hero converts a firm owner, one job per section', () => {
  it('the sections run in the Confidence Flow: your door, the pain, Ask Etyme and the proof, what Etyme does not do yet, the price, the compliance check, resources with the LearnAI tile, questions, start (decision 210)', () => {
    const order = ['desks', 'pain', 'ask', 'proof', 'honesty', 'price', 'compliance-check', 'resources', 'faq', 'start'].map((id) => ids.indexOf(id))
    expect(order.every((i) => i >= 0)).toBe(true)
    expect([...order].sort((a, b) => a - b)).toEqual(order)
    const learn = HTML.indexOf('id="learnai"')
    expect(learn).toBeGreaterThan(HTML.indexOf('data-public-section="resources"'))
    expect(learn).toBeLessThan(HTML.indexOf('data-public-section="faq"'))
  })

  it('the demo figures are shown once, in the proof, and nowhere else on the open page; the CFO view stays closed until asked (decision 210)', () => {
    const s = homeSample()
    const cfoAt = HTML.indexOf('id="cfoPanel"')
    const open = text(HTML.slice(0, cfoAt) + HTML.slice(HTML.indexOf('</ul>', cfoAt)))
    expect(cfoAt).toBeGreaterThan(0)
    // Independent review, 2026-12-11: all three figures, not the first alone. The Ask panel opened on the pay
    // question, whose answer said the supplier count and the month's spend a second and third time.
    for (const figure of [s.proof.contractors, s.proof.suppliers, s.proof.spend!]) expect(open.split(figure).length - 1, figure).toBe(1)
    expect(open.indexOf(s.proof.spend!)).toBeGreaterThan(open.indexOf(GUARANTEE.heading))
    expect(s.context).not.toMatch(/\d/)
    expect(HTML).not.toContain('aria-label="What Etyme replaces"')
  })

  it('the hero offer is the one free story of decision 213, word for word', () => {
    expect(HERO.offer).toBe('Free for 60 days. No card, no contract.')
    expect(TEXT).toContain(HERO.offer)
  })

  it('the pain section says, in the buyer\'s words, "You don\'t know who actually worked today."', () => {
    expect(PAIN.heading).toBe("You don't know who actually worked today.")
    expect(TEXT).toContain(PAIN.heading)
  })

  it('the pain section names the incumbent plainly: spreadsheets, one portal per agency and email', () => {
    expect(PAIN.today.map((t) => t.b)).toEqual(['Spreadsheets', 'One portal per agency', 'Email'])
  })

  it('the fix is one line: one record for every contractor, supplier, timesheet and invoice', () => {
    expect(PAIN.fix).toBe('Etyme is one record for every contractor, supplier, timesheet and invoice.')
    expect(TEXT).toContain(PAIN.fix)
  })

  it('the pain section and the compliance check name no real company', () => {
    expect(namedCompanies([PAIN.heading, PAIN.lead, ...PAIN.today.flatMap((t) => [t.b, t.t]), PAIN.fix, CAPTURE.what].join(' '))).toEqual([])
  })

  it('every section below the hero has one next action, and none is a dead end', () => {
    const blocks = HTML.split('data-public-section="').slice(1)
    for (const b of blocks) {
      const id = b.slice(0, b.indexOf('"'))
      if (id === '') continue // the LearnAI band brings its own section and its own door
      const body = b.slice(0, b.indexOf('</section>') > 0 ? b.indexOf('</section>') : undefined)
      expect(/<a [^>]*href=|<form/.test(body), `${id} has no next action`).toBe(true)
    }
  })

  it('the proof figures are Corvane\'s, labeled demo, and read from the seed: 359 contractors, 25 suppliers, $3,615,443.20', () => {
    const s = homeSample()
    expect(s.proof.contractors).toBe(`${corvaneContractors().onSite.length} contractors`)
    expect(s.proof).toEqual({ contractors: '359 contractors', suppliers: '25 suppliers', spend: '$3,615,443.20' })
    const proof = text(HTML.slice(HTML.indexOf('data-public-section="proof"'), HTML.indexOf('data-public-section="compliance-check"')))
    for (const f of [s.proof.contractors, s.proof.suppliers, s.proof.spend!]) expect(proof).toContain(f)
    expect(proof).toContain('Demo — not a customer')
    expect(proof).toContain('Corvane Packaging')
    // Typed nowhere: the page's source and words hold none of the three figures.
    expect(read('src/app/page.tsx') + read('src/lib/public-site/home-page-words.ts')).not.toMatch(/359|3,615,443/)
  })

  it('the guarantee reads "You never pay for hours nobody signed."', () => {
    expect(GUARANTEE.heading).toBe('You never pay for hours nobody signed.')
    expect(TEXT).toContain(GUARANTEE.heading)
  })

  it('"What Etyme doesn\'t do yet" stays on the page as its own block after the proof, minus SOC 2 (decision 210)', () => {
    expect(TEXT).toContain("What Etyme doesn't do yet")
    expect(ids[ids.indexOf('proof') + 1]).toBe('honesty')
    expect(HONESTY.items.map((n) => n.b)).toEqual(['Not payroll.', 'Not a job board.', 'Not for thousands of contractors.'])
  })

  it('no page says SOC 2', () => {
    expect(TEXT).not.toMatch(/SOC ?2/i)
    for (const p of COMPANY_PAGES) {
      const c = copyOfCompanyPage(p)
      expect([...c.hero, ...c.body].join(' '), p.route).not.toMatch(/SOC ?2/i)
    }
    const pub = [...walk('src/app/(site)'), 'src/app/page.tsx', ...walk('src/lib/public-site')].filter((f) => /\.tsx?$/.test(f))
    const said = pub.filter((f) => /['"`>][^'"`<]*SOC ?2[^'"`<]*['"`<]/.test(read(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')))
    expect(said).toEqual([])
    expect(copyOfCompanyPage(SECURITY).body.join(' ')).toContain('Penetration test')
  })
})

describe('The free compliance check (decision 156)', () => {
  const CAPTURE_HTML = HTML.slice(HTML.indexOf('data-public-section="compliance-check"'), HTML.indexOf('data-public-section="resources"'))

  it('the compliance-check offer never says audit', () => {
    expect(Object.values(CAPTURE).join(' ')).not.toMatch(/audit/i)
    expect(text(CAPTURE_HTML)).not.toMatch(/audit/i)
    expect(COMPLIANCE_CHECK_THANKS).not.toMatch(/audit/i)
  })

  it('it says in one plain line what it is: a review against a standard checklist, findings as findings, nothing certified or attested', () => {
    expect(CAPTURE.what).toBe("A review of your firm's own record-keeping against a standard checklist. Findings are stated as findings. Nothing is certified and nothing is attested.")
    expect(text(CAPTURE_HTML)).toContain(CAPTURE.what)
  })

  it('the consent line is exactly "Email me the free compliance check and Etyme updates. I can stop anytime."', () => {
    expect(CAPTURE.consent).toBe('Email me the free compliance check and Etyme updates. I can stop anytime.')
    expect(text(CAPTURE_HTML)).toContain(CAPTURE.consent)
  })

  it('it comes right after the price, as the low-risk first step, and has no filled button (decision 210)', () => {
    expect(ids[ids.indexOf('price') + 1]).toBe('compliance-check')
    expect(CAPTURE_HTML).not.toContain('bg-etyme-action ')
    expect(CAPTURE_HTML).not.toContain(CTA_PRIMARY)
  })

  it('no lead is kept without a real tick on the yes', () => {
    expect(checkComplianceCheckAsk({ email: 'a@firm.example', consent: 'true' })).toMatchObject({ ok: false, code: 'CONSENT_NEEDED' })
    expect(checkComplianceCheckAsk({ email: 'a@firm.example' })).toMatchObject({ ok: false, code: 'CONSENT_NEEDED' })
  })

  it('a form filled by a script, or with no email, keeps nothing', () => {
    expect(checkComplianceCheckAsk({ email: 'a@firm.example', consent: true, company_website: 'x' })).toMatchObject({ ok: false, code: 'SCRIPTED' })
    expect(checkComplianceCheckAsk({ email: 'nope', consent: true })).toMatchObject({ ok: false, code: 'EMAIL_NEEDED' })
    expect(checkComplianceCheckAsk({ email: ' A@Firm.Example ', consent: true })).toEqual({ ok: true, email: 'a@firm.example' })
  })

  it('the capture writes a consented lead and a ledger row, and sends no email', () => {
    const route = read('src/app/api/market/compliance-check/route.ts')
    expect(COMPLIANCE_CHECK_ENDPOINT).toBe('/api/market/compliance-check')
    expect(route).toContain('prisma.marketingLead.create')
    expect(route).toContain("action: 'COMPLIANCE_CHECK_LEAD'")
    expect(route).toContain('consentWords: CAPTURE.consent')
    expect(route).not.toMatch(/sendEmail|tellStaff|notify\//)
  })
})

describe('Price, on the home page and /pricing (decision 210, §1, superseding 169’s copy)', () => {
  it('the home page price section has no intro paragraph above the tabs, and links "How pricing works"', () => {
    expect('body' in PRICE).toBe(false)
    const price = HTML.slice(HTML.indexOf('data-public-section="price"'), HTML.lastIndexOf('<', HTML.indexOf('role="tablist"')))
    expect(text(price.slice(price.indexOf('>') + 1)).replace(PRICE.heading, '').trim()).toBe('')
    expect(PRICE.rateCard).toEqual({ t: 'How pricing works', href: '/pricing' })
    expect(HTML).toContain('href="/pricing"')
  })

  it('the hiring firm and supplier tabs show Tier 1 $49 up to 3 seats, Tier 2 $99 up to 10, Tier 3 $199 up to 25, and nothing more', () => {
    for (const key of ['clients', 'suppliers']) {
      const tab = PLANS.tabs.find((t) => t.key === key)!
      expect(tab.cards.map((c) => [c.h, c.price, c.who]), key).toEqual([
        ['Tier 1', '$49', 'Up to 3 team seats.'], ['Tier 2', '$99', 'Up to 10 team seats.'], ['Tier 3', '$199', 'Up to 25 team seats.'],
      ])
    }
    for (const t of ['Tier 1', 'Tier 2', 'Tier 3', '$49', '$99', '$199']) expect(TEXT).toContain(t)
    expect(TEXT).not.toMatch(/Tier 4|\$499|per seat|\$19 /)
  })

  it('the contractor tab is free, and the page says workers, clients and viewers are never seats', () => {
    expect(PLANS.tabs.find((t) => t.key === 'contractors')!.cards.map((c) => c.price)).toEqual(['Free'])
    expect(TEXT).toContain(PRICE.note)
  })

  // Decision 213 (item 2): /pricing is one offer; the partner terms moved to /partners.
  it('/pricing says what you pay and how you pay, in that order, and the partner terms are on /partners', () => {
    expect(PRICING.blocks.map((b) => b.id)).toEqual(['tiers', 'paying'])
    expect(PARTNERS.blocks.map((b) => b.id)).toEqual(['affiliates'])
    expect(PRICING.blocks.find((b) => b.id === 'tiers')!.items!.map((i) => i.t)).toEqual([
      'Tier 1: $49 a month', 'Tier 2: $99 a month', 'Tier 3: $199 a month', 'Free for 60 days',
      'Workers, clients and viewers: free', 'AI: prepaid bundles', 'Implementation: priced separately',
    ])
  })

  it('/pricing states no per-seat price, no Tier 4, no flow charge and no price for implementation', () => {
    expect(PRICING_TEXT).not.toMatch(/per seat|a month each|Tier 4|\$499|Buyer: |Seller: |white.?label|resell/i)
  })

  // Decision 213 (item 2): the payout minimum moved to /partners with the partner terms.
  it('/pricing’s dollar figures are the three tiers, and nothing else', () => {
    expect([...new Set(PRICING_TEXT.match(/\$[\d,.]+/g))].sort()).toEqual(['$199', '$49', '$99'])
  })

  it('the About page’s price line names no edition: free for 60 days, and the tiers are on the price page (decision 210)', () => {
    const about = (() => { const c = copyOfCompanyPage(ABOUT); return [...c.hero, ...c.body].join(' ') })()
    expect(about).toContain('Price. Free for 60 days. Every tier is on the price page.')
    expect(about).not.toMatch(/\bedition|Enterprise is free/i)
  })

  it('"first five firms" appears nowhere: decision 213 replaced the hero pill with the 60 free days', () => {
    const below = homeBodyLines().join(' ') + ' ' + PRICING_TEXT
    expect(below).not.toMatch(/first five|founding/i)
    expect(TEXT.match(/first five firms/gi) ?? []).toHaveLength(0)
  })
})

describe('Start', () => {
  it('the page\'s only filled button is Start free', () => {
    const filled = [...HTML.matchAll(/<a [^>]*class="([^"]*)"[^>]*>([^<]*)<\/a>|<button [^>]*class="([^"]*)"[^>]*>([^<]*)<\/button>/g)]
      .filter((m) => /(^|\s)bg-etyme-action(\s|$)/.test(m[1] ?? m[3] ?? ''))
      .map((m) => (m[2] ?? m[4]).trim())
    expect(filled.length).toBeGreaterThan(0)
    expect(new Set(filled)).toEqual(new Set([START_FREE.t]))
  })

  it('the start section has one filled "Start free" and "Prefer to talk first" as a plain link', () => {
    const start = HTML.slice(HTML.indexOf('data-public-section="start"'))
    expect(start).toContain(`>${START_FREE.t}</a>`)
    expect(START.talk).toBe('Prefer to talk first')
    const talk = start.match(new RegExp(`<a [^>]*class="([^"]*)"[^>]*>${START.talk}</a>`))!
    expect(talk[1]).not.toMatch(/bg-etyme-action(\s|$)/)
  })
})
