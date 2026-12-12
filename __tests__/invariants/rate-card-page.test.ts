import { describe, it, expect } from 'vitest'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { SEAT_TIERS } from '@/lib/money/pricing-flow'
import { AFFILIATE_TERMS, PAYOUT_MINIMUM_CENTS } from '@/lib/money/affiliate-commission'
import { COMPANY_PAGES, PRICING, PARTNERS, copyOfCompanyPage } from '@/lib/public-site/company'
import { dollars } from '@/lib/public-site/pricing-words'
import { PRICE, PLANS, homeBodyLines } from '@/lib/public-site/home-page-words'
import { PUBLIC_PAGES } from '@/lib/public-site/pages'
import { check, longSentences, namedCompanies } from '@/lib/positioning'
import { countWords } from '@/lib/public-site/skeleton-words'

/** Decision 210 (§1, 2026-12-10) superseded decision 169's copy on this page: the tiers by seats. */
const words = () => {
  const c = copyOfCompanyPage(PRICING)
  return [...c.hero, ...c.body]
}
const text = () => words().join(' ')
const partners = () => { const c = copyOfCompanyPage(PARTNERS); return [...c.hero, ...c.body].join(' ') }

describe('The rate card page (decision 210)', () => {
  it('the rate card is a public page at /pricing, registered and mounted by a real file', () => {
    const p = PUBLIC_PAGES.find((x) => x.route === '/pricing')
    expect(p).toBeTruthy()
    expect(existsSync(join(process.cwd(), p!.routeFile))).toBe(true)
    expect(COMPANY_PAGES).toContain(PRICING)
  })

  it('every dollar figure on the rate card is read from the money modules', () => {
    const found = [...new Set(text().match(/\$[\d,]+(?:\.\d{2})?/g) ?? [])].sort()
    // Decision 213 (item 2): the payout minimum moved to /partners with the partner terms.
    expect(found).toEqual(SEAT_TIERS.map((t) => dollars(t.priceCents)).sort())
    expect(partners()).toContain(dollars(PAYOUT_MINIMUM_CENTS))
  })

  it('the rate card states Tier 1 $49 up to 3 seats, Tier 2 $99 up to 10, Tier 3 $199 up to 25, after 60 free days, with no per-seat price and no Tier 4', () => {
    expect(text()).toContain('Tier 1: $49 a month Up to 3 team seats.')
    expect(text()).toContain('Tier 2: $99 a month Up to 10 team seats.')
    expect(text()).toContain('Tier 3: $199 a month Up to 25 team seats.')
    expect(text()).toContain('Free for 60 days')
    expect(text()).not.toMatch(/Tier 4|\$499|a month each|per seat|Buyer: |Seller: /i)
  })

  it('workers, clients and viewers are free, AI is a bundle bought in the app, and implementation is priced separately with no number', () => {
    expect(text()).toContain('Workers, clients and viewers: free')
    expect(text()).toContain('AI: prepaid bundles')
    expect(text()).toContain('Implementation: priced separately')
    // Decision 213 (item 2): the once-for-life line left; no lifetime deal exists (record 144).
    expect(text()).not.toMatch(/once-for-life|lifetime/i)
  })

  it('every charge is a payment link and no card is kept', () => {
    expect(text()).toContain('A payment link for every charge')
    expect(text()).toContain('No card is kept on file.')
  })

  // Decision 213 (item 2): /pricing is one offer, so the partner terms are on /partners.
  it('the partner terms are the pack’s, on /partners: 30% of net earnings for 24 months, then 15% while active, paid out from $50 (decision 210)', () => {
    expect(partners()).toContain('30% for 24 months')
    expect(partners()).toContain(`${AFFILIATE_TERMS.afterBp / 100}% after that`)
    expect(partners()).toContain('Of net earnings from a firm you bring.')
    expect(partners()).toContain('Paid out from $50')
    expect(text()).not.toContain('30% for 24 months')
  })

  it('the rate card never says tokens, a platform fee, or SOC 2, and keeps no decision-155 line', () => {
    expect(text()).not.toMatch(/token|platform fee|SOC 2|supply side|\$200 an hour|white.?label|resell/i)
  })

  it('the rate card fits one screen, in short lines with no paragraph blocks', () => {
    expect(countWords(words())).toBeLessThanOrEqual(200)
    expect(words().flatMap((l) => longSentences(l))).toEqual([])
    expect(PRICING.blocks.every((b) => !b.paragraphs || b.paragraphs.length === 0)).toBe(true)
  })

  it('the rate card names the category first, names no company and makes no neutrality or unverifiable claim', () => {
    const c = copyOfCompanyPage(PRICING)
    expect(c.hero.join(' ')).toContain('contingent workforce management') // decision 213 (item 4): no "Enterprise" in the pricing intro
    expect(c.hero.join(' ')).not.toContain('Enterprise')
    expect(namedCompanies(text())).toEqual([])
    const bad = check(c).filter((f) => ['neutrality', 'category-first', 'module-not-category', 'claims-no-stake'].includes(f.rule))
    expect(bad).toEqual([])
  })

  it('the home page price section has no intro paragraph, says who is never a seat, and links to the rate card (decision 210)', () => {
    expect('body' in PRICE).toBe(false)
    expect(PRICE.note).toContain('Workers, clients and viewers are free')
    expect(PRICE.note).not.toMatch(/token/i)
    expect(PRICE.rateCard.href).toBe('/pricing')
    expect(homeBodyLines()).toContain(PRICE.rateCard.t)
  })

  it('the contractor tab charges nothing, and every other card price is a tier read from the money module', () => {
    const prices = PLANS.tabs.flatMap((t) => t.cards.map((c) => c.price))
    expect([...new Set(prices)].sort()).toEqual([...SEAT_TIERS.map((t) => dollars(t.priceCents)), 'Free'].sort())
    expect(PLANS.tabs.find((t) => t.key === 'contractors')!.cards.every((c) => c.price === 'Free')).toBe(true)
  })
})
