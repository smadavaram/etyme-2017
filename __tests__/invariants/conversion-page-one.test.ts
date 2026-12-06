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
import { PAIN, GUARANTEE, CAPTURE, PRICE, START, START_FREE, HERO, homeBodyLines } from '@/lib/public-site/home-page-words'
import { PRICING, SECURITY, COMPANY_PAGES, copyOfCompanyPage } from '@/lib/public-site/company'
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
  it('the sections run in the ruled order: who you are, the pain, price with its plans, Ask Etyme, proof, the compliance check, LearnAI, resources, questions, start (decision 162)', () => {
    const order = ['desks', 'pain', 'price', 'ask', 'proof', 'compliance-check', 'resources', 'faq', 'start'].map((id) => ids.indexOf(id))
    expect(order.every((i) => i >= 0)).toBe(true)
    expect([...order].sort((a, b) => a - b)).toEqual(order)
    const learn = HTML.indexOf('id="learnai"')
    expect(learn).toBeGreaterThan(HTML.indexOf('data-public-section="compliance-check"'))
    expect(learn).toBeLessThan(HTML.indexOf('data-public-section="resources"'))
  })

  it('the hero is untouched: the locked line, offer and first-five-firms promise are as before', () => {
    expect(HERO.offer).toBe('Free for the first five firms. No card, no contract — we set it up with you.')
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

  it('"What Etyme doesn\'t do yet" stays on the page, minus SOC 2', () => {
    expect(TEXT).toContain("What Etyme doesn't do yet")
    expect(GUARANTEE.not.map((n) => n.b)).toEqual(['Not payroll.', 'Not a job board.', 'Not for thousands of contractors.'])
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
  const CAPTURE_HTML = HTML.slice(HTML.indexOf('data-public-section="compliance-check"'), HTML.indexOf('id="learnai"'))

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

  it('it comes right after the proof and has no filled button', () => {
    expect(ids[ids.indexOf('proof') + 1]).toBe('compliance-check')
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

describe('Price, on the home page and /pricing (decision 155)', () => {
  it('the home page price line reads exactly as ruled, and links "How pricing works"', () => {
    expect(PRICE.body).toBe('The record is free for the firm that hires. No card, no contract — we set it up with you. Suppliers and contractors join at no cost; suppliers pay on the supply side after 60 days free, and agent actions are metered — rates are published before metered billing begins.')
    expect(PRICE.rateCard).toEqual({ t: 'How pricing works', href: '/pricing' })
    expect(TEXT).toContain(PRICE.body)
    expect(HTML).toContain('href="/pricing"')
  })

  it('/pricing has three editions: the firm that hires is free, suppliers and contractors are free to join, suppliers pay on the supply side', () => {
    const ed = PRICING.blocks.find((b) => b.id === 'editions')!
    expect(ed.items!.map((i) => i.t)).toEqual(['The firm that hires: free', 'Suppliers and contractors: free to join', 'Suppliers pay on the supply side'])
  })

  it('/pricing states no Starter or Enterprise rate, no worked example and no platform fee, and gives suppliers 60 days free (Pax, 2026-12-06)', () => {
    expect(PRICING_TEXT).toContain('Free for 60 days.')
    expect(PRICING_TEXT).not.toMatch(/\$19\.99|\$20 per|\$199|\$1,000|\$12,000|Starter|worked out|platform fee/i)
    expect(PRICING.blocks.map((b) => b.id)).toEqual(['editions', 'usage', 'consulting'])
  })

  it('/pricing keeps agent actions and consulting at $200 an hour, and its only dollar figure is consulting', () => {
    expect(PRICING.blocks.find((b) => b.id === 'usage')!.title).toBe('Agent actions')
    expect(PRICING_TEXT).toContain('$200 an hour.')
    expect(PRICING_TEXT.match(/\$[\d,.]+/g)).toEqual(['$200'])
  })

  it('"first five firms" appears only in the locked hero', () => {
    const below = homeBodyLines().join(' ') + ' ' + PRICING_TEXT
    expect(below).not.toMatch(/first five|founding/i)
    expect(TEXT.match(/first five firms/gi) ?? []).toHaveLength(1)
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
