import { describe, it, expect } from 'vitest'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { PUBLIC_WORDS_PENDING as P } from '@/lib/money/pricing-flow'
import { PAYOUT_MINIMUM_CENTS } from '@/lib/money/affiliate-commission'
import { COMPANY_PAGES, PRICING, copyOfCompanyPage } from '@/lib/public-site/company'
import { dollars } from '@/lib/public-site/pricing-words'
import { PRICE, PLANS, homeBodyLines } from '@/lib/public-site/home-page-words'
import { PUBLIC_PAGES } from '@/lib/public-site/pages'
import { check, longSentences, namedCompanies } from '@/lib/positioning'
import { countWords } from '@/lib/public-site/skeleton-words'

/** Decision 169 (2026-12-06) superseded decision 155's copy and decision 163 on this page. */
const words = () => {
  const c = copyOfCompanyPage(PRICING)
  return [...c.hero, ...c.body]
}
const text = () => words().join(' ')

describe('The rate card page (decision 169)', () => {
  it('the rate card is a public page at /pricing, registered and mounted by a real file', () => {
    const p = PUBLIC_PAGES.find((x) => x.route === '/pricing')
    expect(p).toBeTruthy()
    expect(existsSync(join(process.cwd(), p!.routeFile))).toBe(true)
    expect(COMPANY_PAGES).toContain(PRICING)
  })

  it('every dollar figure on the rate card is read from the money modules', () => {
    const found = [...new Set(text().match(/\$[\d,]+(?:\.\d{2})?/g) ?? [])].sort()
    expect(found).toEqual([dollars(P.seatCentsPerMonth), dollars(P.creditMinimumCents), dollars(PAYOUT_MINIMUM_CENTS)].sort())
  })

  it('the rate card states seats after 60 free days, 2% to the buyer and 2% to the seller, and credits from $20', () => {
    expect(text()).toContain('Team seats: $10 a month each')
    expect(text()).toContain('after 60 days free')
    expect(text()).toContain('Buyer: 2%')
    expect(text()).toContain('Seller: 2%')
    expect(text()).toContain('Credits: $20 minimum')
  })

  it('workers are never charged, and the page says so', () => {
    expect(text()).toContain('Workers: never charged')
  })

  it('every charge is a payment link and no card is kept', () => {
    expect(text()).toContain('A payment link for every charge')
    expect(text()).toContain('No card is kept on file.')
  })

  it('the affiliate terms on the page stay as published until Sharath approves the decision 175 words: 40% for 12 paid months, then 20%, paid out from $50', () => {
    expect(text()).toContain(`${P.partnerFirstBp / 100}% for ${P.partnerFirstMonths} paid months`)
    expect(text()).toContain(`${P.partnerAfterBp / 100}% after that`)
    expect(text()).toContain('Paid out from $50')
  })

  it('the rate card never says tokens, a platform fee, or SOC 2, and keeps no decision-155 line', () => {
    expect(text()).not.toMatch(/token|platform fee|SOC 2|supply side|\$200 an hour/i)
  })

  it('the rate card fits one screen, in short lines with no paragraph blocks', () => {
    expect(countWords(words())).toBeLessThanOrEqual(200)
    expect(words().flatMap((l) => longSentences(l))).toEqual([])
    expect(PRICING.blocks.every((b) => !b.paragraphs || b.paragraphs.length === 0)).toBe(true)
  })

  it('the rate card names the category first, names no company and makes no neutrality or unverifiable claim', () => {
    const c = copyOfCompanyPage(PRICING)
    expect(c.hero.join(' ')).toContain('Enterprise contingent workforce management')
    expect(namedCompanies(text())).toEqual([])
    const bad = check(c).filter((f) => ['neutrality', 'category-first', 'module-not-category', 'claims-no-stake'].includes(f.rule))
    expect(bad).toEqual([])
  })

  it('the home page price section says seats, the 2% + 2% and credits, that workers never pay, and links to the rate card', () => {
    expect(PRICE.body).toContain('Team seats $10 a month after 60 days free.')
    expect(PRICE.body).toContain('2% to the buyer and 2% to the seller')
    expect(PRICE.body).toContain('Workers never pay.')
    expect(PRICE.body).not.toMatch(/token/i)
    expect(PRICE.rateCard.href).toBe('/pricing')
    expect(homeBodyLines()).toContain(PRICE.rateCard.t)
  })

  it('the contractor tab charges nothing, and every other card price is read from the money module', () => {
    const prices = PLANS.tabs.flatMap((t) => t.cards.map((c) => c.price))
    expect([...new Set(prices)].sort()).toEqual(['$10', '$20', '2%', 'Free'].sort())
    expect(PLANS.tabs.find((t) => t.key === 'contractors')!.cards.every((c) => c.price === 'Free')).toBe(true)
  })
})
