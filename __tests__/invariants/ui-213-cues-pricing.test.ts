/**
 * Decision 213, items 1 and the pricing half of 2 (2026-12-11): status is
 * shown with badges and icons, /pricing is tier cards carrying the one ask,
 * the violet fill is kept for the primary buy button alone, and the free
 * offer reads word for word "Free for 60 days. No card, no contract."
 */
import { describe, it, expect, vi } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import LandingPage from '@/app/page'
import { companyPage } from '@/lib/public-site/company-page'
import { PRICING, copyOfCompanyPage } from '@/lib/public-site/company'
import { PRICING_OFFER, PRICING_ASK } from '@/lib/public-site/pricing-words'
import { ASK, GUARANTEE, START_FREE } from '@/lib/public-site/home-page-words'
import { SEAT_TIERS } from '@/lib/money/pricing-flow'

vi.mock('@/lib/public-site/home-learnai-live', async () => {
  const { HomeLearnAI } = await import('@/lib/public-site/home-learnai')
  const { createElement: h } = await import('react')
  return { LiveHomeLearnAI: () => h(HomeLearnAI, { entry: null }) }
})

const HOME = renderToStaticMarkup(createElement(LandingPage))
const { Page } = companyPage('/pricing')
const PRICE_HTML = renderToStaticMarkup(createElement(Page))
const section = (html: string, id: string) => (html.match(/<section\b[\s\S]*?<\/section>/g) ?? []).find((s) => s.includes(`id="${id}"`)) ?? ''
const filled = (html: string) => [...html.matchAll(/<(?:a|button) [^>]*class="([^"]*)"[^>]*>([^<]*)</g)]
  .filter((m) => /(^|\s)bg-etyme-action(\s|$)/.test(m[1])).map((m) => m[2].trim())

describe('Visual cues on the home page (decision 213, item 1)', () => {
  it('the Ask Etyme section leads with status badges, each with an icon, and has no prose paragraph under the sample', () => {
    const ask = section(HOME, 'ask')
    expect(ask.match(/data-cue=""/g)?.length).toBe(ASK.cues.length)
    expect(ASK.cues.length).toBeGreaterThanOrEqual(3)
    for (const c of ASK.cues) expect(ask).toContain(c.t)
    expect(ask).not.toMatch(/<p class="mt-6 max-w-\[720px\][^"]*">[^<]*identity provider/)
  })

  it('the Proof section shows each guarantee under a status badge: matched, held, blocked', () => {
    const proof = section(HOME, 'proof')
    expect(GUARANTEE.cues.map((c) => c.badge)).toEqual(['Matched', 'Held', 'Blocked'])
    expect(proof.match(/data-cue=""/g)?.length).toBe(3)
    for (const c of GUARANTEE.cues) expect(proof).toContain(`>${c.badge}<`)
  })

  it('the violet fill is used only by the Start free button: no violet hero, no violet chip, no violet icon tile', () => {
    expect(HOME).not.toMatch(/from-etyme-action|via-etyme-action|to-etyme-action/)
    expect(HOME).not.toMatch(/bg-etyme-action\/\d+/)
    expect(new Set(filled(HOME))).toEqual(new Set([START_FREE.t]))
  })
})

describe('One free story (decision 213, item 2)', () => {
  it('the hero pill reads word for word "Free for 60 days. No card, no contract." and never "the first five firms"', () => {
    expect(HOME).toContain(PRICING_OFFER)
    expect(HOME).not.toMatch(/first five firms/i)
  })
})

describe('/pricing as tier cards (decision 213, items 1 and 2)', () => {
  it('/pricing draws one card per tier, each with a tier badge, its seats, its price and the free offer', () => {
    expect(PRICE_HTML.match(/data-tier-card=""/g)?.length).toBe(SEAT_TIERS.length)
    for (const t of SEAT_TIERS) {
      expect(PRICE_HTML).toContain(`>${t.name}<`)
      expect(PRICE_HTML).toContain(`Up to ${t.maxSeats} team seats`)
      expect(PRICE_HTML).toContain(`$${t.priceCents / 100}`)
    }
  })

  it('the free offer reads word for word "Free for 60 days. No card, no contract." on the page and in its words', () => {
    expect(PRICING_OFFER).toBe('Free for 60 days. No card, no contract.')
    expect(PRICE_HTML).toContain(PRICING_OFFER)
    const c = copyOfCompanyPage(PRICING)
    expect([...c.hero, ...c.body].join(' ')).toContain('Free for 60 days No card, no contract.')
  })

  it('every tier card carries the one ask, Start free, to sign-up, and only one button on the page is filled', () => {
    expect(PRICING_ASK).toEqual(START_FREE)
    expect(PRICE_HTML.match(/data-tier-ask=""/g)?.length).toBe(SEAT_TIERS.length)
    expect(new Set(filled(PRICE_HTML))).toEqual(new Set([START_FREE.t]))
  })

  it('/pricing reads as one offer: no per-customer fee and no "Enterprise" in its intro', () => {
    const all = [PRICING.lede, ...copyOfCompanyPage(PRICING).body].join(' ')
    expect(all).not.toMatch(/per customer|\$100/i)
    expect(PRICING.lede).not.toMatch(/Enterprise/)
  })
})
