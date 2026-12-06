/**
 * Tester defects P-002 and P-004 (2026-12-06). A sentence that points at the
 * email form on /learnai sits next to it or links straight to it, and each
 * role card on the home page leads to its own real place.
 */

import { describe, it, expect } from 'vitest'
import { readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { ROLES } from '@/lib/public-site/home-page-words'

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')
const LEARNAI = ['src/app/(site)/learnai/page.tsx', 'src/app/(site)/learnai/placement-form.tsx',
  'src/app/(site)/learnai/door-form.tsx', 'src/lib/public-site/placement-check.ts']

describe('Pointers to the email form on /learnai', () => {
  it('every pointer on /learnai to the email form sits next to it or links straight to it', () => {
    for (const f of LEARNAI) {
      // No sentence sends a visitor "below" or "above" to find the form.
      const said = read(f).split('\n').filter((l) => !/^\s*(\*|\/\/|\/\*)/.test(l)).join('\n')
      expect(said, f).not.toMatch(/email (below|above)|(below|above)[^'"`]{0,40}email/i)
    }
    const page = read(LEARNAI[0])
    expect(page).toMatch(/href="#what-are-you">[^<]*leave your email/)
    expect(page).toContain('id="what-are-you"')
    // The placement result's line says no direction: the email form is the very next panel.
    expect(read(LEARNAI[3])).toContain("notKept: 'Nothing you answered is saved unless you leave your email.'")
  })
})

describe('The role cards on the home page', () => {
  it('each role card on the home page leads somewhere different and real', () => {
    const hrefs = ROLES.cards.map((c) => c.href)
    expect(new Set(hrefs).size).toBe(ROLES.cards.length)
    for (const h of hrefs) {
      if (h.startsWith('#')) {
        expect(read('src/app/page.tsx')).toContain(`id="${h.slice(1)}"`)
      } else {
        expect(h).not.toContain('#') // never into the middle of another page
        expect(existsSync(join(process.cwd(), 'src/app/(site)', h, 'page.tsx')), h).toBe(true)
      }
      expect(h).not.toBe('#desks') // never back to the cards themselves
    }
    expect(read('src/app/page.tsx')).toContain('href={c.href}')
  })
})
