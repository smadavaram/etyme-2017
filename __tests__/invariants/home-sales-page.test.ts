/**
 * The home page as a sales page (record 152, Sharath's yes of 2026-12-06):
 * the plans by who is buying, priced from the one pricing file, then
 * resources and the questions buyers ask.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PLANS, FAQ, RESOURCES, START_FREE, planLines } from '@/lib/public-site/home-page-words'
import { PRICES } from '@/lib/money/pricing'
import { dollars, CONSULTING_HOURLY_CENTS } from '@/lib/public-site/pricing-words'

const WORDS = readFileSync(join(process.cwd(), 'src/lib/public-site/home-page-words.ts'), 'utf8')
const PLANS_SRC = WORDS.slice(WORDS.indexOf('export const PLANS'), WORDS.indexOf('export const RESOURCES'))
const cards = PLANS.tabs.flatMap((t) => t.cards)
const card = (name: string) => cards.find((c) => c.name === name)!

describe('The plans are priced from the one pricing file', () => {
  it('there are three tabs: one for clients, one for staffing firms and one for contractors', () => {
    expect(PLANS.tabs.map((t) => t.label)).toEqual(['For clients', 'For staffing firms', 'For contractors'])
  })

  it('each tab shows exactly one filled button, on its featured plan', () => {
    for (const t of PLANS.tabs) expect(t.cards.filter((c) => c.featured).length, t.label).toBe(1)
  })

  it('every price on the plans is read from the pricing file, and no dollar figure is typed into the plans’ words', () => {
    expect(card('Enterprise').price).toBe(dollars(PRICES.enterpriseUnitCents))
    expect(card('Starter').price).toBe(dollars(PRICES.starterUnitCents))
    expect(card('Setup help').price).toBe(dollars(CONSULTING_HOURLY_CENTS))
    expect(PLANS_SRC).not.toMatch(/\$\s?\d/)
    expect(PLANS_SRC).not.toMatch(/\b\d{2,}\b/)
  })

  it('the Enterprise yearly fee is said to start only past the one-site pilot, as the owner decided', () => {
    expect(card('Enterprise').terms).toContain(dollars(PRICES.enterprisePlatformFeeCents))
    expect(card('Enterprise').terms).toContain('only when you grow past your one-site pilot')
  })

  it('the Starter plan says its monthly minimum and yearly fee, and that founding firms skip that fee in year one', () => {
    expect(card('Starter').terms).toContain(dollars(PRICES.starterFloorCents))
    expect(card('Starter').terms).toContain(dollars(PRICES.starterPlatformFeeCents))
    expect(card('Starter').flag).toBe('Founding firms skip the yearly fee in year one')
  })

  it('only a one-person company is called free forever', () => {
    const forever = cards.filter((c) => /free forever/i.test([c.flag, c.terms, c.who].join(' ')))
    expect(forever.map((c) => c.name)).toEqual(['Your own company'])
  })

  it('every start on a featured plan opens the sign-up', () => {
    for (const t of PLANS.tabs) for (const c of t.cards.filter((x) => x.featured)) expect(c.action.href, c.name).toBe(START_FREE.href)
  })
})

describe('Resources and the questions buyers ask', () => {
  it('the resources link to the live demo, the security page and the documentation', () => {
    expect(RESOURCES.cards.map((c) => c.href)).toEqual(['/demo', '/security', '/docs'])
  })

  it('the MSP option is offered once, in the questions, and never in a heading', () => {
    const all = [...planLines(), ...FAQ.items.flatMap((i) => [i.q, i.a]), PLANS.heading, FAQ.heading, RESOURCES.heading].join(' ')
    expect(all.match(/\bMSP\b/g)?.length).toBe(1)
    expect([PLANS.heading, FAQ.heading, RESOURCES.heading].join(' ')).not.toMatch(/MSP/)
  })

  it('the questions say plainly that Etyme does not run payroll and that suppliers and contractors pay nothing', () => {
    const answers = FAQ.items.map((i) => i.a).join(' ')
    expect(answers).toContain('Your suppliers still pay their people.')
    expect(answers).toContain('Suppliers and contractors join at no cost.')
  })
})
