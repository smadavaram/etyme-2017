/**
 * The home page, the owner-approved design of 2026-11-18
 * (`prototypes/homepage/approved-2026-11-18.html`), which replaced the
 * founder's brief of 2026-11-12/13. The sentences below are the ones the
 * founder reads to check what was built: the owner's seven non-negotiables
 * first, then what the page says and does. The page is rendered, and each
 * sentence reads what a visitor would read.
 */

import { describe, it, expect, vi } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import LandingPage, { metadata, viewport } from '@/app/page'
import { homeSample } from '@/lib/public-site/home-sample'
import { namedCompanies, sizesTheBuyer, incumbentComparison, unverifiableClaims } from '@/lib/positioning'
import { LEARN_WORDS, LEARN_TILES } from '@/lib/public-site/learn-tiles'
import { CITATIONS, citationLine } from '@/lib/public-site/home-learnai-words'
import { FOOTER_LINKS } from '@/lib/public-site/skeleton-words'
import { HOME_TITLE, HOME_BADGE, HERO, PRICE, CAPTURE, START_FREE, ASK, ROLES, SAMPLE_NOTE, FAQ, homeBodyLines, homeHeroLines } from '@/lib/public-site/home-page-words'

const ROOT = process.cwd()
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8')
// The Ask Etyme sample is Corvane, the demo company, read from the seed (record 152).
const SAMPLE = homeSample()
vi.mock('@/lib/public-site/home-learnai-live', async () => {
  const { HomeLearnAI } = await import('@/lib/public-site/home-learnai')
  const { createElement: h } = await import('react')
  return { LiveHomeLearnAI: () => h(HomeLearnAI, { entry: null }) }
})
const HTML = renderToStaticMarkup(createElement(LandingPage))
const text = (html: string) =>
  html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim()
const TEXT = text(HTML)
const walk = (dir: string): string[] =>
  readdirSync(join(ROOT, dir)).flatMap((n) => {
    const rel = `${dir}/${n}`
    return statSync(join(ROOT, rel)).isDirectory() ? walk(rel) : [rel]
  })

describe('The homepage keeps the owner’s seven non-negotiables', () => {
  it('the homepage title is "Etyme | Contingent workforce management", without "Enterprise" (decision 210)', () => {
    expect(HOME_TITLE).toBe('Etyme | Contingent workforce management')
    expect(metadata.title).toEqual({ absolute: HOME_TITLE })
  })

  it('the hero badge reads "Contingent workforce management." above the headline', () => {
    expect(HOME_BADGE).toBe('Contingent workforce management.')
    expect(TEXT.indexOf(HOME_BADGE)).toBeGreaterThanOrEqual(0)
    expect(TEXT.indexOf(HOME_BADGE)).toBeLessThan(TEXT.indexOf('Every contractor. Every supplier.'))
    expect(HTML).toMatch(/<h1[^>]*>Every contractor\. Every supplier\. <em[^>]*>One record\.<\/em><\/h1>/)
  })

  it('the homepage says free only in the hero offer, the price section and the start buttons', () => {
    // Take away the three places it may stand; nothing else may say it.
    // Since decision 162 the price section holds the plans, so the whole section is taken away.
    // Pax's ruling, 2026-12-02: the course headline "AI from Zero in 3 Hours. Free." is locked and
    // carries the word, so the LearnAI headline is the fourth place, and only its headline.
    // Decision 210: the price section follows the honesty block and comes before the compliance check.
    const priceHtml = HTML.slice(HTML.indexOf('data-public-section="price"'), HTML.indexOf('data-public-section="compliance-check"'))
    const rest = text(HTML.replace(priceHtml, ' ')).split(HERO.offer).join(' ').split(PRICE.button).join(' ').split(START_FREE.t).join(' ')
      .split(`${LEARN_WORDS.headline} ${LEARN_WORDS.free}`).join(' ')
      // Decision 156: the compliance check is the free offer by its ruled name, and its consent line is word for word.
      .split(CAPTURE.heading).join(' ').split(CAPTURE.consent).join(' ')
    expect(TEXT.split(`${LEARN_WORDS.headline} ${LEARN_WORDS.free}`).length - 1).toBe(1)
    expect(rest).not.toMatch(/\bfree\b/i)
    // And each of the three places is really there.
    expect(TEXT).toContain(HERO.offer)
    expect(TEXT).toContain(PRICE.note)
    expect(TEXT).toContain(PRICE.button)
    // Every Start free is a button that opens the sign-up.
    const startLinks = [...HTML.matchAll(/<a [^>]*href="([^"]*)"[^>]*>([^<]*Start free[^<]*)<\/a>/g)]
    expect(startLinks.length).toBeGreaterThanOrEqual(4)
    // 213 r4 item 3: the client's own Start free fills the kind; a tier card leaves it open.
    for (const [, href] of startLinks) expect(['/signup', '/signup?type=client']).toContain(href)
  })

  it('the homepage has no dark color scheme', () => {
    expect(viewport.colorScheme).toBe('light')
    for (const f of ['src/app/page.tsx', 'src/lib/public-site/home-ask.tsx', 'src/lib/public-site/home-page-words.ts', 'src/app/globals.css', 'src/app/layout.tsx']) {
      expect(read(f), f).not.toMatch(/prefers-color-scheme\s*:\s*dark|color-scheme\s*:\s*dark|\bdark:/)
    }
    expect(HTML).not.toMatch(/prefers-color-scheme/)
  })

  it('the homepage states no company-size range, and names no company but the labeled sample', () => {
    expect(sizesTheBuyer(TEXT)).toEqual([])
    expect(TEXT).not.toMatch(/\b\d[\d,]*\s*(?:–|-|to)\s*\d[\d,]*\s+(?:contractors|consultants|employees|people|workers)\b/i)
    expect(TEXT).not.toMatch(/Under 20|Over 200|101–200/)
    expect(incumbentComparison(TEXT)).toEqual([])
    // The approved design names the three chat doors, Teams, Google Chat and WhatsApp. CLAUDE.md says
    // "never name any real company" with one exception that is not this one; the owner approved the
    // doors by name, so they are pinned here exactly and positioning.test.ts keeps refusing them.
    expect(namedCompanies(TEXT)).toEqual([])
  })

  it('the homepage ends in the standard site footer: the fourteen links of decision 213 and the © line', () => {
    expect(FOOTER_LINKS.map((l) => l.t)).toEqual([
      // Decision 213 (item 5): Clients opens its own door; refunds have their own page.
      'Clients', 'MSPs', 'Integrators', 'Suppliers', 'Workers', 'Demo', 'Pricing', 'Partners', 'Documentation', 'About', 'Security', 'Privacy', 'Terms', 'Refunds and cancellation', 'DPA', 'Contact',
    ])
    const footer = HTML.slice(HTML.lastIndexOf('<footer'))
    for (const l of FOOTER_LINKS) expect(footer, l.t).toContain(`href="${l.href}"`)
    expect(footer).toMatch(/©\s*\d{4}/)
    // It is the shared component, not a copy of it.
    expect(read('src/app/page.tsx')).toContain('<SkeletonFooter />')
    expect(read('src/app/page.tsx')).not.toContain('<footer')
  })

  it('the Ask Etyme sample is Corvane, labeled "Demo — not a customer", no real firm’s count is on the page, and no customer or logo is claimed', () => {
    expect(TEXT).toContain(ASK.tag)
    expect(ASK.tag).toBe('Demo — not a customer')
    // Decision 213 (item 4): demo is said once per section, on the badge; the panel line names the company.
    expect(TEXT).toContain('Corvane Packaging')
    expect(TEXT).toContain(ASK.cfoNote)
    expect(TEXT).not.toMatch(/Tapin|our own staffing firm/)
    expect(TEXT).toContain(SAMPLE_NOTE)
    expect(TEXT).not.toMatch(/\b(?:our customers|trusted by|used by|logos?)\b/i)
  })

  it('analytics is on the marketing pages and not in the signed-in app', () => {
    const users = walk('src').filter((f) => /\.(tsx?|jsx?)$/.test(f) && read(f).includes('@vercel/analytics'))
    // One place draws it: the footer every public page ends in.
    expect(users).toEqual(['src/lib/public-site/frame.tsx'])
    const frame = read('src/lib/public-site/frame.tsx')
    expect(frame.slice(frame.indexOf('export function HomeFooter'))).toContain('<Analytics />')
    // The home page, the product pages, the doors, the demo and the legal pages all end in that footer.
    expect(read('src/lib/public-site/skeleton.tsx')).toContain('<HomeFooter')
    for (const f of ['src/app/page.tsx', 'src/app/demo/page.tsx', 'src/app/legal/document.tsx', 'src/lib/public-site/module-page.tsx', 'src/lib/public-site/sub-page.tsx']) {
      expect(read(f), f).toMatch(/SkeletonFooter|SiteFooter|HomeFooter|SiteFrame/)
    }
    // The signed-in app, the root layout and the tenants' own pages never draw it.
    for (const f of [...walk('src/app/dashboard'), 'src/app/layout.tsx', ...walk('src/app/site'), ...walk('src/components')].filter((x) => /\.tsx?$/.test(x))) {
      expect(read(f), f).not.toMatch(/HomeFooter|SiteFooter|SkeletonFooter|@vercel\/analytics/)
    }
    expect(JSON.parse(read('package.json')).dependencies['@vercel/analytics']).toBeTruthy()
  })
})

describe('The homepage says what the approved design says', () => {
  it('the hero says the headline, the offer and two calls, and no strip under it repeats the pain section (decision 210)', () => {
    expect(homeHeroLines().slice(0, 3)).toEqual([HOME_BADGE, 'Every contractor. Every supplier. One record.', HERO.sub])
    expect('stats' in HERO).toBe(false)
    expect(HTML).not.toContain('aria-label="What Etyme replaces"')
    expect(TEXT).toContain('See who it is for')
  })

  it('every sign-up button opens the sign-up that exists, and the only form on the page is the compliance check', () => {
    // Decision 156 (2026-12-04): one email capture for the free compliance check, and nothing else sends.
    expect(HTML.split('<form').length - 1).toBe(1)
    expect(HTML).toContain('<form novalidate="" class="mt-6 grid max-w-[560px] gap-3" data-compliance-check=""')
    expect(read('src/app/(auth)/signup/page.tsx')).toContain('export default')
    const signUpLinks = [...HTML.matchAll(/href="(\/signup[^"]*)"/g)].map((m) => m[1])
    // Seven since 2026-12-02: the doors' own call went when they joined the Ask section.
    // Thirteen since decision 213 (item 6): each of the six tier cards in the two paying tabs carries Start free.
    expect(signUpLinks.length).toBe(13)
    expect([...new Set(signUpLinks)].every((h) => h === '/signup' || h === '/signup?type=client')).toBe(true)
  })

  it('a role card that leads to the Ask panel opens it on one of its four questions', () => {
    // Since tester P-004 (2026-12-06) each card leads to its own section; only those on #ask carry a question.
    const keys = [...HTML.matchAll(/data-q="(\w+)"/g)].map((m) => m[1])
    expect(keys).toEqual(['pay', 'limit', 'held', 'start'])
    const asks = [...HTML.matchAll(/data-ask="(\w+)"/g)].map((m) => m[1])
    expect(asks).toEqual(ROLES.cards.filter((c) => c.href === '#ask').map((c) => c.ask))
    expect(asks.length).toBeGreaterThan(0)
    for (const a of asks) expect(keys).toContain(a)
  })

  it('the Ask panel sends nothing: no request, no form, no mail', () => {
    expect(read('src/lib/public-site/home-ask.tsx')).not.toMatch(/fetch\(|sendBeacon|XMLHttpRequest|<form|mailto:/)
    expect(TEXT).not.toMatch(/\b(?:we(?:'ll| will)|will be) (?:email|send|reply)|\bemailed\b|\bnotified by email\b/i)
  })

  it('Ask Etyme is one section: status badges (sign-in among them, decision 213), the question and the answer, with one call at its foot', () => {
    const sections = HTML.match(/<section\b[\s\S]*?<\/section>/g) ?? []
    const ask = sections.find((x) => x.includes('id="ask"')) ?? ''
    expect(ask).not.toBe('')
    expect(HTML).not.toContain('id="doors"')
    const t = text(ask)
    const order = [ASK.heading, ASK.doorsNote, ASK.title, ASK.cta]
    const at = order.map((w) => t.indexOf(w))
    expect(at.every((i) => i >= 0), order.join(' | ')).toBe(true)
    expect([...at].sort((a, b) => a - b)).toEqual(at)
    expect(t.split(ASK.cta).length - 1).toBe(1)
  })

  it('the questions answer setup time, bringing in your own records, security and leaving, after the first three (decision 210)', () => {
    expect(FAQ.items.map((f) => f.q)).toEqual([
      'Do contractors pay anything?', 'Is there a contract or a card to start?', 'Is Etyme payroll?',
      'How long does setup take?', 'Can we bring in our own records?', 'How is our data kept safe?', 'What happens if we leave?',
    ])
    for (const f of FAQ.items) { expect(TEXT).toContain(f.q); expect(TEXT).toContain(f.a.replace(/’/g, '’')) }
    expect(FAQ.items.map((f) => f.a).join(' ')).not.toMatch(/\b\d+ (?:minutes?|hours?|days?) to set up|guarantee|certified|SOC/i)
  })

  it('no tile on the home page shows an internal state: no "Ready, not yet in use" and no "Not live yet" (decision 210)', () => {
    expect(TEXT).not.toContain('Ready, not yet in use')
    expect(TEXT).not.toContain('Not live yet')
    expect('doors' in ASK).toBe(false)
    expect(TEXT).not.toMatch(/\blive now\b|\bis live\b/i)
  })

  it('the CFO view is the demo company’s, closed until asked for, behind one button', () => {
    expect(HTML).toMatch(/aria-expanded="false"[^>]*aria-controls="cfoPanel"|aria-controls="cfoPanel"[^>]*aria-expanded="false"/)
    expect(HTML).toMatch(/id="cfoPanel" hidden=""/)
    expect(TEXT).toContain(ASK.cfoShow)
  })

  it('the page’s own words are the ones the guards read', () => {
    const all = [...homeHeroLines(), ...homeBodyLines()].join(' ')
    for (const line of [...homeHeroLines(), ...homeBodyLines()]) expect(TEXT, line).toContain(line)
    // The sample's lines, the answer on show and the context, are on the page too.
    expect(TEXT).toContain(SAMPLE.context)
    expect(all.length).toBeGreaterThan(2000)
  })
})

describe('The homepage never says what it must not', () => {
  it('never says desk or program office in text a person reads, though the section id stays a machine name', () => {
    expect(TEXT).not.toMatch(/\bdesks?\b/i)
    expect(TEXT).not.toMatch(/\bprogram(?:me)? offices?\b/i)
    expect(HTML).toContain('id="desks"')
  })

  it('never says design partner, never says SOC 2, and names a certification only to say the compliance check certifies nothing', () => {
    expect(TEXT).not.toMatch(/design partner/i)
    expect(TEXT).not.toMatch(/SOC ?2/i)
    const named = TEXT.split(/(?<=[.;])\s+/).filter((x) => /SOC ?2|ISO ?27001|HIPAA|FedRAMP|GDPR[- ]compliant|certified/i.test(x))
    expect(named).toEqual(['Nothing is certified and nothing is attested.'])
  })

  it('never says money is paid automatically', () => {
    expect(TEXT).not.toMatch(/\b(?:paid|pays?|paying) (?:automatically|itself|themselves|on (?:its|their) own|by itself)\b/i)
    expect(TEXT).not.toMatch(/\bauto[- ]?(?:pay|payment)/i)
  })

  it('promises no speed and no result', () => {
    // Pax's F3, 2026-12-03: a superlative inside an approved, attributed citation is the report's claim, not ours.
    let ours = TEXT.replace(/ ,/g, ',')
    for (const c of CITATIONS) ours = ours.split(citationLine(c)).join(' ')
    expect(unverifiableClaims(ours)).toEqual([])
    // Pax's ruling, 2026-12-02: the course headline and the ten topic tiles are locked as written
    // ("in 3 Hours", "Faster, sharper answers" describe the course, not a result Etyme promises).
    let rest = TEXT.split(`${LEARN_WORDS.headline} ${LEARN_WORDS.free}`).join(' ')
    for (const t of LEARN_TILES) rest = rest.split(t.line).join(' ')
    expect(rest).not.toMatch(/\b(?:in (?:minutes|seconds|days|a day|an hour)|faster|instantly|overnight|save[sd]? \$?\d)/i)
  })
})
