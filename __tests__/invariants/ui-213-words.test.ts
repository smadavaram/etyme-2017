import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { chainSays } from '../../src/app/api/conversations/twin/worker'

const words = readFileSync('src/lib/public-site/home-page-words.ts', 'utf8')
const home = readFileSync('src/app/page.tsx', 'utf8')
const password = readFileSync('src/lib/password-words.ts', 'utf8')

describe('the trade words decision 213 asks for', () => {
  it('the home hero says one record for every contractor, supplier, timesheet and invoice', () => {
    expect(words).toContain("'One record for every contractor, supplier, timesheet and invoice.'")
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
    expect(password).toContain('We cannot send email right now. Etyme staff will pass your confirmation link to you.')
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
