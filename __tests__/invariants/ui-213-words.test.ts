import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { chainSays } from '../../src/app/api/conversations/twin/worker'

const words = readFileSync('src/lib/public-site/home-page-words.ts', 'utf8')
const home = readFileSync('src/app/page.tsx', 'utf8')
const password = readFileSync('src/lib/password-words.ts', 'utf8')

describe('the trade words decision 213 asks for', () => {
  // Decision 213 (fix pack, 2026-12-12; "at most one one-line subheading"): the record line is said once on
  // the page, in The problem, and the hero's subhead says what the headline does not.
  it('the home page says one record for every contractor, supplier, timesheet and invoice once', () => {
    expect(words.match(/one record for every contractor, supplier, timesheet and invoice/gi)).toHaveLength(1)
    expect(words).not.toContain('Not clever automation')
  })
  it('the home page never says tenant or identity provider to a buyer', () => {
    expect(words).not.toMatch(/your tenant|identity provider/)
    expect(words).toContain('Your people sign in with your company account.')
  })
  it('the proof section says Demo — not a customer once, beside the company, never above each figure', () => {
    const proof = home.slice(home.indexOf('id="proof"'), home.indexOf('</PublicSection>', home.indexOf('id="proof"')))
    expect(proof.match(/GUARANTEE\.demoTag/g)).toHaveLength(1)
  })
  it('sign-up never tells a visitor about this deployment', () => {
    expect(password).not.toContain('This deployment cannot send email')
    // Round 4 of 213 (ui-213-r4-slice-two) worded it as the visitor's state, not the deployment's.
    expect(password).toContain('Email is not set up yet. Etyme staff will pass your confirmation link to you.')
  })
  it('a worker employed by a firm whose name ends in a period reads one period, not two', () => {
    const s = chainSays({ site: 'Northbend', through: [], employer: 'Tecwyn Inc.', tie: 'EMPLOYED' } as never)
    expect(s).toBe('You work at Northbend, employed by Tecwyn Inc.')
  })
})

describe('Etyme is never required on a tenant door; "Runs on Etyme" is the firm\'s own opt-in (decision 164, Pax 2026-12-12)', () => {
  for (const f of ['src/app/site/door-kit.tsx', 'src/app/site/[slug]/door-view.tsx', 'src/app/site/[slug]/site-view.tsx']) {
    it(`${f} draws no forced "Powered by Etyme" line`, () => {
      const src = readFileSync(f, 'utf8')
      expect(src).not.toMatch(/>Powered by Etyme</)
    })
  }
  for (const f of ['src/app/site/[slug]/door-view.tsx', 'src/app/site/[slug]/site-view.tsx']) {
    it(`${f} shows "Runs on Etyme" only behind the firm's own setting`, () => {
      const src = readFileSync(f, 'utf8')
      expect(src.match(/site\.runsOnEtyme === true && <p[^>]*><a href="https:\/\/etyme\.com" data-runs-on=""[^>]*>Runs on Etyme</g)).toHaveLength(1)
    })
  }
})

describe('the sign-up card (decision 213)', () => {
  it('carries the free line, word for word the home page’s, and one security fact under the heading', async () => {
    const { SIGNUP_TRUST } = await import('../../src/lib/password-words')
    const { HERO } = await import('../../src/lib/public-site/home-page-words')
    expect(SIGNUP_TRUST[0]).toBe(HERO.offer)
    expect(SIGNUP_TRUST).toHaveLength(2)
    const form = readFileSync('src/app/(auth)/signup/form.tsx', 'utf8')
    expect(form).toContain('data-signup-trust=""')
  })
})

describe('the partners page (decision 213, terms from decision 176)', () => {
  it('asks once, a plain link to Contact, and states the first payout after 90 days and what active means', async () => {
    const { PARTNER_BLOCKS } = await import('../../src/lib/public-site/pricing-words')
    const b = PARTNER_BLOCKS[0]
    expect(b.link).toEqual({ t: 'Ask about the partner program', href: '/contact' })
    const lines = (b.lines ?? []).map((l) => l.t).join(' ')
    expect(lines).toContain('The first payout comes after 90 days, then monthly.')
    expect(lines).toContain('at least 30% of the same quarter last year')
  })
})

describe('the pricing page at full width (decision 213)', () => {
  it('lets the three tier cards span the full column instead of the reading measure', () => {
    const src = readFileSync('src/lib/public-site/company-page.tsx', 'utf8')
    expect(src).toContain("p.route === '/pricing' && b.id === 'tiers'")
    expect(src).toMatch(/wideBlock\(p, b\) \? '' : TYPE\.measure/)
  })
})
