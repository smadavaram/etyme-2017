import { describe, it, expect } from 'vitest'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { USAGE_SAYS } from '@/lib/money/pricing'
import { COMPANY_PAGES, PRICING, copyOfCompanyPage } from '@/lib/public-site/company'
import { CONSULTING_HOURLY_CENTS, dollars } from '@/lib/public-site/pricing-words'
import { PRICE, homeBodyLines } from '@/lib/public-site/home-page-words'
import { PUBLIC_PAGES } from '@/lib/public-site/pages'
import { check, longSentences, namedCompanies } from '@/lib/positioning'
import { countWords } from '@/lib/public-site/skeleton-words'

const words = () => {
  const c = copyOfCompanyPage(PRICING)
  return [...c.hero, ...c.body]
}
const text = () => words().join(' ')

describe('The rate card page', () => {
  it('the rate card is a public page at /pricing, registered and mounted by a real file', () => {
    const p = PUBLIC_PAGES.find((x) => x.route === '/pricing')
    expect(p).toBeTruthy()
    expect(existsSync(join(process.cwd(), p!.routeFile))).toBe(true)
    expect(COMPANY_PAGES).toContain(PRICING)
  })

  it('the only dollar figure on the rate card is consulting, and no supplier or edition rate is stated (decision 155)', () => {
    const found = text().match(/\$[\d,]+(?:\.\d{2})?/g) ?? []
    expect(found).toEqual([dollars(CONSULTING_HOURLY_CENTS)])
  })

  it('agent actions say rates are published before metered billing begins', () => {
    expect(text()).toContain(USAGE_SAYS)
    expect(USAGE_SAYS).toBe('Metered per action; rates published before metered billing begins.')
  })

  it('about 15% off usage for paying a year ahead, on usage only, and never a per-action price', () => {
    expect(text()).toContain('About 15% off usage when you pay a year ahead. The discount is on usage only.')
    const usage = PRICING.blocks.find((b) => b.id === 'usage')!.paragraphs!.join(' ')
    expect(usage).not.toContain('$')
  })

  it('consulting is $200 an hour', () => {
    expect(text()).toContain('$200 an hour.')
  })

  it('the rate card says nothing about affiliates or commissions to refer', () => {
    expect(text()).not.toMatch(/affiliate|referr|40%|20%/i)
  })

  it('the rate card fits one screen and no sentence on it runs past twenty-five words', () => {
    expect(countWords(words())).toBeLessThanOrEqual(200)
    expect(words().flatMap((l) => longSentences(l))).toEqual([])
  })

  it('the rate card names the category first, names no company and makes no neutrality or unverifiable claim', () => {
    const c = copyOfCompanyPage(PRICING)
    expect(c.hero.join(' ')).toContain('Enterprise contingent workforce management')
    expect(namedCompanies(text())).toEqual([])
    const bad = check(c).filter((f) => ['neutrality', 'category-first', 'module-not-category', 'claims-no-stake'].includes(f.rule))
    expect(bad).toEqual([])
  })

  it('the home page price section says the record is free for the firm that hires and links to the rate card', () => {
    expect(PRICE.body).toContain('The record is free for the firm that hires.')
    expect(PRICE.rateCard.href).toBe('/pricing')
    expect(homeBodyLines()).toContain(PRICE.rateCard.t)
  })
})
