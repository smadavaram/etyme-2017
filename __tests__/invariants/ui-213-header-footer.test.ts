/**
 * Decision 213, item 5 and the header additions (2026-12-11): one full
 * public header on every public page, sticky; the "On this page" strip
 * reads as section navigation; signed in, the header shows the account
 * initials; the footer is one flat list of real links, with fees and
 * cancellation linked; the proof video slot renders nothing until a
 * source is set; /login never paints an empty card.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { renderToStaticMarkup } from 'react-dom/server'
import { createElement } from 'react'
import { SiteHeader } from '@/lib/public-site/frame'
import { FOOTER_LINKS } from '@/lib/public-site/skeleton-words'
import { HOME_NAV, START_FREE } from '@/lib/public-site/home-page-words'
import { PROOF_VIDEO, ProofVideo } from '@/lib/public-site/proof-video'
import { PRICING_REFUNDS_LINK } from '@/lib/public-site/pricing-words'

const read = (f: string) => readFileSync(f, 'utf8')
const hrefs = (html: string) => [...html.matchAll(/<a [^>]*href="([^"]*)"/g)].map((m) => m[1])

describe('one public header on every public page (decision 213, header additions)', () => {
  const plain = renderToStaticMarkup(createElement(SiteHeader))
  const home = renderToStaticMarkup(SiteHeader({ button: START_FREE, links: HOME_NAV }))

  it('the header a page draws with no options is the same header the home page draws', () => {
    expect(plain).toBe(home)
  })

  it('the header carries the wordmark, the home sections, Pricing, About, Learn AI, Sign in and Start free', () => {
    // The phone Menu repeats the same links (decision 213); the wide header is read without it.
    const wide = plain.slice(0, plain.indexOf('<details')) + plain.slice(plain.indexOf('</details>'))
    expect(hrefs(wide)).toEqual(['/', '/#desks', '/#ask', '/pricing', '/about', '/learnai', '/login', '/signup?type=client']) // 213 r4 item 3: kind filled from the door
    expect(plain).toContain('>Start free<')
  })

  it('the home sections open from any page, so every in-page link starts with /#', () => {
    for (const l of HOME_NAV) expect(l.href, l.t).toMatch(/^\/#/)
  })

  it('the header stays at the top while the reader scrolls', () => {
    expect(plain).toMatch(/<header class="sticky top-0/)
  })

  it('signed in, the header swaps Sign in and Start free for the account initials linking to the dashboard', () => {
    const src = read('src/lib/public-site/header-account.tsx')
    expect(src).toContain("'/api/auth/session'")
    expect(src).toContain('href="/dashboard"')
    expect(plain).toContain('data-header-account=""')
  })

  it('the "On this page" strip under the hero is section navigation, not a second sticky bar', () => {
    const page = read('src/app/page.tsx')
    const bar = page.slice(page.indexOf('aria-label="On this page"') - 200, page.indexOf('aria-label="On this page"') + 400)
    expect(bar).not.toContain('sticky')
    expect(bar).toContain('data-section-nav=""')
  })
})

describe('the footer is one flat list of real links (decision 213, item 5)', () => {
  // Decision 213 item 5, "Clients gets a page or leaves": it now has a page, the clients door.
  it('Clients stays in the footer only because it opens a page of its own, the clients door', () => {
    expect(FOOTER_LINKS).toContainEqual({ t: 'Clients', href: '/for/clients' })
  })

  it('every footer link opens a page of its own, never the home page', () => {
    for (const l of FOOTER_LINKS) expect(l.href, l.t).not.toBe('/')
  })

  it('the footer links Pricing and the refund and cancellation terms', () => {
    expect(FOOTER_LINKS).toContainEqual({ t: 'Pricing', href: '/pricing' })
    expect(FOOTER_LINKS).toContainEqual(PRICING_REFUNDS_LINK)
    expect(PRICING_REFUNDS_LINK.href).toBe('/refunds')
  })

  it('/pricing links the refund and cancellation terms', () => {
    expect(read('src/lib/public-site/pricing-cards.tsx')).toContain('PRICING_REFUNDS_LINK')
  })

  it('Terms section 9 says a Customer may cancel at any time and the account stays read-only, nothing deleted', () => {
    const terms = read('src/lib/legal/terms-text.ts')
    const nine = terms.slice(terms.indexOf('## 9. Fees'), terms.indexOf('## 10.'))
    expect(nine).toContain('A Customer may cancel at any time.')
    expect(nine).toContain('Nothing is deleted.')
    expect(terms).not.toMatch(/March 31, 2026/)
  })
})

describe('the hire-to-pay proof video (decision 213, item 6)', () => {
  it('no video source is set, so the slot renders nothing', () => {
    expect(PROOF_VIDEO.src).toBeNull()
    expect(renderToStaticMarkup(createElement(ProofVideo))).toBe('')
  })

  it('with a source set, the slot is a lazy video that never preloads, headed "Watch the 3-minute walk"', () => {
    const html = renderToStaticMarkup(ProofVideo({ src: '/walk.mp4', poster: '/walk.png' })!)
    expect(html).toContain('preload="none"')
    expect(html).toContain('Watch the 3-minute walk')
  })

  it('the slot sits at the top of the Proof section and on /demo, never in the hero', () => {
    const page = read('src/app/page.tsx')
    const proof = page.slice(page.indexOf('id="proof"'))
    expect(proof.indexOf('<ProofVideo />')).toBeGreaterThan(-1)
    expect(page.slice(0, page.indexOf('id="proof"'))).not.toContain('<ProofVideo')
    expect(read('src/app/demo/page.tsx')).toContain('<ProofVideo />')
  })
})

describe('/login never paints an empty card (decision 213, item 3)', () => {
  it('the form is drawn while the session is still being read', () => {
    const src = read('src/app/(auth)/login/page.tsx')
    expect(src).not.toContain('{signedIn !== undefined && (')
  })
})

describe('the Sign in link on /login (decision 213)', () => {
  it('is marked as the current page on /login and nowhere else', () => {
    const onLogin = renderToStaticMarkup(SiteHeader({ here: '/login' }))
    expect(onLogin).toMatch(/<a href="\/login" class="[^"]*" aria-current="page"/)
    expect(renderToStaticMarkup(createElement(SiteHeader))).not.toContain('aria-current')
    expect(read('src/app/(auth)/login/page.tsx')).toContain('<DoorFrame here="/login">')
  })
})

describe('one look on every public page (decision 213)', () => {
  it('/demo uses the shared container width the header uses', () => {
    expect(read('src/app/demo/page.tsx')).toContain('className={`${CONTAINER} pb-24 pt-8`}')
  })
  it('every public headline reads the brand kit’s one serif stack, never Gelasio first', () => {
    for (const f of ['src/app/page.tsx', 'src/lib/public-site/grid.ts', 'src/lib/public-site/home-ask.tsx', 'src/lib/public-site/home-plans.tsx', 'src/lib/public-site/home-learnai.tsx']) {
      expect(read(f), f).not.toContain("'var(--font-gelasio), Georgia, serif'")
    }
  })
  it('the not-found page draws its buttons as pills, the public pages’ one shape', () => {
    expect(read('src/app/not-found.tsx')).not.toMatch(/btn-primary|btn-secondary/)
  })
})
