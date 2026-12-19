/**
 * Decision 213, the home, pricing and trust area (items 2, 4, 5 and 6):
 * no "Enterprise" on a public page, demo supplier names never cut, the demo
 * label once per section, /pricing one offer ending on the one ask, a real
 * clients door, refund and cancellation terms linked from pricing and the
 * footer, trust beside the ask, and the proof video slot empty until set.
 */
import { describe, it, expect, vi } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import LandingPage from '@/app/page'
import ClientsDoor from '@/app/(site)/for/clients/page'
import RefundsPage from '@/app/(site)/refunds/page'
import { companyPage } from '@/lib/public-site/company-page'
import { FOOTER_LINKS } from '@/lib/public-site/skeleton-words'
import { PARTY_PAGES, partyAt } from '@/lib/public-site/parties'
import { ProofVideo, PROOF_VIDEO } from '@/lib/public-site/proof-video'
import { PRICING_BLOCKS, PRICING_REFUNDS_LINK } from '@/lib/public-site/pricing-words'
import { START_FREE } from '@/lib/public-site/home-page-words'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: () => {}, replace: () => {} }), usePathname: () => '/', useSearchParams: () => new URLSearchParams() }))
vi.mock('@/lib/public-site/home-learnai-live', async () => {
  const { HomeLearnAI } = await import('@/lib/public-site/home-learnai')
  const { createElement: h } = await import('react')
  return { LiveHomeLearnAI: () => h(HomeLearnAI, { entry: null }) }
})

const HOME = renderToStaticMarkup(createElement(LandingPage))
const PRICE = renderToStaticMarkup(createElement(companyPage('/pricing').Page))
const REFUNDS = renderToStaticMarkup(createElement(RefundsPage))
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')

describe('A real clients door and refund terms (decision 213, item 5)', () => {
  it('the footer lists Clients and it opens a real page at /for/clients, not the home page', () => {
    expect(FOOTER_LINKS[0]).toEqual({ t: 'Clients', href: '/for/clients' })
    expect(partyAt('clients')?.route).toBe('/for/clients')
    expect(PARTY_PAGES[0].slug).toBe('clients')
  })

  it('the clients door is drawn in the door pattern: one headline, three lines, the panel and its own sign-up', async () => {
    const html = renderToStaticMarkup(createElement(ClientsDoor))
    const door = partyAt('clients')!
    expect(html.match(/<h1\b/g)?.length).toBe(1)
    expect(text(html)).toContain(door.headline)
    for (const l of door.lines) expect(text(html)).toContain(l)
    expect(html).toContain(`href="${door.signUp.href}"`)
  })

  it('the footer links "Refunds and cancellation" to /refunds, and /pricing links to it beside the ask', () => {
    expect(PRICING_REFUNDS_LINK).toEqual({ t: 'Refunds and cancellation', href: '/refunds' })
    expect(FOOTER_LINKS).toContainEqual(PRICING_REFUNDS_LINK)
    expect(PRICE).toContain('href="/refunds"')
  })

  it('/refunds says only what the record rules: cancel any time, read-only on day 61 unpaid, nothing deleted, no card kept, a credit note for a mistake', () => {
    const t = text(REFUNDS)
    for (const s of ['Cancel at any time.', 'Free for 60 days. No card, no contract.', 'On day 61, an unpaid account becomes read-only.', 'Nothing is deleted.', 'No card is kept on file.', 'A mistake on a bill is corrected with a credit note.'])
      expect(t).toContain(s)
    expect(REFUNDS).toContain('href="/terms"')
  })
})

describe('/pricing is one offer (decision 213, items 2 and 6)', () => {
  it('/pricing carries no Partners block and no once-for-life tier', () => {
    expect(PRICING_BLOCKS.map((b) => b.id)).not.toContain('affiliates')
    const main = PRICE.slice(PRICE.indexOf('<main>'), PRICE.indexOf('</main>'))
    expect(text(main)).not.toMatch(/Partners|once-for-life|lifetime/i)
  })

  it('/pricing ends on the one ask, Start free, with the demo as a plain link and no second ask band', () => {
    const t = text(PRICE)
    expect(t).not.toContain('Ask a person')
    expect(t).not.toContain('See it working before you talk to anybody')
    expect(PRICE).toContain('href="/demo"')
    const asks = [...PRICE.matchAll(/<a [^>]*href="([^"]+)"[^>]*>([^<]*)</g)].filter((m) => m[2].trim() === START_FREE.t)
    expect(asks.every((m) => m[1] === START_FREE.href)).toBe(true)
  })

  it('the last thing on /pricing before the footer is the one ask, Start free, with nothing after it but its trust links', () => {
    const main = PRICE.slice(PRICE.indexOf('<main>'), PRICE.indexOf('</main>'))
    const close = main.slice(main.indexOf('data-pricing-close'))
    expect(close).toContain(`>${START_FREE.t}<`)
    expect(text(close)).not.toMatch(/How you pay|What you pay/)
  })

  it('trust sits beside the ask on /pricing: the security facts are linked under Start free', () => {
    const at = PRICE.lastIndexOf(`>${START_FREE.t}<`)
    expect(PRICE.slice(at, at + 1500)).toContain('href="/security"')
  })
})

describe('Polish on the home page (decision 213, item 4)', () => {
  it('no public page says Enterprise: home, pricing, refunds and the clients door', async () => {
    const door = renderToStaticMarkup(createElement(ClientsDoor))
    for (const html of [HOME, PRICE, REFUNDS, door]) expect(text(html)).not.toMatch(/\bEnterprise\b/)
  })

  it('the hero sample never cuts a demo supplier name or its title: nothing in it is truncated', () => {
    const panel = HOME.slice(HOME.indexOf('aria-label="Demo — not a customer"'), HOME.indexOf('data-section-nav'))
    expect(panel.length).toBeGreaterThan(0)
    expect(panel).not.toMatch(/class="[^"]*\btruncate\b/)
  })

  it('"Demo — not a customer" is said at most once in each section of the home page', () => {
    for (const s of HOME.match(/<section\b[\s\S]*?<\/section>/g) ?? [])
      expect(text(s).split('Demo — not a customer').length - 1).toBeLessThanOrEqual(1)
  })
})

describe('The proof video slot (decision 213, item 6)', () => {
  it('renders nothing while no video is set, and a lazy video when one is', () => {
    expect(PROOF_VIDEO.src).toBeNull()
    expect(renderToStaticMarkup(createElement(ProofVideo))).toBe('')
    const on = renderToStaticMarkup(ProofVideo({ src: '/x.mp4', poster: '/x.png' })!)
    expect(on).toContain('preload="none"')
    expect(on).toContain(PROOF_VIDEO.heading)
  })
})
