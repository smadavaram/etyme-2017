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

describe('every tenant door says it runs on Etyme (decision 213, item 5)', () => {
  for (const f of ['src/app/site/door-kit.tsx', 'src/app/site/[slug]/door-view.tsx', 'src/app/site/[slug]/site-view.tsx']) {
    it(`the footer of ${f} carries one "Powered by Etyme" link to https://etyme.com`, () => {
      const src = readFileSync(f, 'utf8')
      expect(src.match(/href="https:\/\/etyme\.com" data-powered-by=""[^>]*>Powered by Etyme</g)).toHaveLength(1)
    })
  }
})
