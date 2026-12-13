import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'

const read = (p: string) => readFileSync(p, 'utf8')

describe('decision 213, slice 2: the words and figures on signed-in screens', () => {
  it('the contracts page never says Vendor to a reader (decision 147)', () => {
    const page = read('src/app/dashboard/contracts/page.tsx')
    expect(page).not.toMatch(/'Vendor'/)
    expect(page).not.toMatch(/', vendor'/)
  })

  it('the Master contract column is hidden when no line is tagged', () => {
    const page = read('src/app/dashboard/contracts/page.tsx')
    expect(page).toMatch(/anyMasterTagged \? columns : columns\.filter/)
  })

  it('a published job never also says nobody was asked to look at it; it counts the suppliers asked', () => {
    const page = read('src/app/dashboard/requisitions/page.tsx')
    expect(page).toMatch(/if \(published\) return null/)
    expect(page).toContain("published={r.status === 'OPEN'}")
  })
})

import { renderToStaticMarkup } from 'react-dom/server'
import { createElement } from 'react'
import { SiteHeader } from '@/lib/public-site/frame'

describe('decision 213, slice 2: the phone Menu closes like a menu', () => {
  it('the Menu closes on Escape and on a tap outside it', () => {
    const src = read('src/lib/public-site/header-menu-closer.tsx')
    expect(src).toContain("'Escape'")
    expect(src).toContain("'pointerdown'")
    expect(read('src/lib/public-site/frame.tsx')).toContain('<HeaderMenuCloser />')
    expect(renderToStaticMarkup(createElement(SiteHeader))).toContain('data-header-menu=""')
  })
})

describe('decision 213, slice 2: the proof section leads with badges', () => {
  it('the guarantee sentence comes after the guarantee badges, not before them', () => {
    const page = read('src/app/page.tsx')
    const proof = page.slice(page.indexOf('id="proof"'), page.indexOf('id="honesty"'))
    expect(proof.indexOf('GUARANTEE.cues')).toBeGreaterThan(-1)
    expect(proof.indexOf('{GUARANTEE.sub}')).toBeGreaterThan(proof.indexOf('GUARANTEE.cues'))
  })
})

describe('decision 213, slice 2: setup and Ask Etyme landmarks', () => {
  it('/setup has a header with the wordmark linking home, and a main landmark', () => {
    const src = read('src/app/(auth)/setup/page.tsx')
    expect(src).toMatch(/<Link href="\/" aria-label="Etyme home"><EtymeLogo/)
    expect(src).toContain('<main ')
  })
  it('Ask Etyme keeps an h1 at phone width for a screen reader', () => {
    expect(read('src/app/dashboard/conversations/ask-etyme.tsx')).toContain('<h1 className="sr-only md:hidden">Ask Etyme</h1>')
  })
  it('Compliance and Bench skip no heading level under their h1', () => {
    expect(read('src/app/dashboard/compliance/page.tsx')).not.toContain('<h3')
    expect(read('src/app/dashboard/bench/page.tsx')).not.toMatch(/<h3 className="text-base font-serif font-medium text-etyme-ink">\s*Bench Burn/)
  })
})

describe('decision 213, slice 2: one date format and readable small text', () => {
  it('Jobs, Expenses and orders print dates through the one formatter', () => {
    for (const f of ['src/app/dashboard/requirements/page.tsx', 'src/app/dashboard/requirements/[id]/page.tsx', 'src/app/dashboard/expenses/page.tsx']) {
      expect(read(f), f).not.toContain('toLocaleDateString()')
    }
    expect(read('src/app/dashboard/purchase-orders/page.tsx')).toContain('runs to {formatDay(po.endDate)}')
  })
  it('Reject on a timesheet is the danger color at 13px, never text-red-500 at 11px', () => {
    const src = read('src/app/dashboard/timesheets/page.tsx')
    expect(src).not.toContain('text-[11px] text-red-500')
    expect(src).toContain('text-[13px] text-etyme-danger')
  })
  it('a finished setup step shows white on the verified fill, which reads at 4.5:1', () => {
    expect(read('src/app/(auth)/setup/page.tsx')).toContain("isDone ? 'bg-etyme-verified text-white'")
  })
})
