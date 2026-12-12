/**
 * Decision 213, round 4, slice two: the nine defects 10 to 18 of the round-3
 * audit (audit213-r3.json). Each test is a sentence the owner can read.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { renderToStaticMarkup } from 'react-dom/server'
import { createElement } from 'react'
import { SiteHeader } from '@/lib/public-site/frame'
import { HOME_NAV } from '@/lib/public-site/home-page-words'
import { NO_EMAIL_HERE } from '@/lib/password-words'
import { NO_SENDER_SAYS } from '@/lib/notify/sending-domain'
import { SYLLABUS_WORDS } from '@/lib/public-site/syllabus'
import { HOME_LEARNAI_WORDS } from '@/lib/public-site/home-learnai-words'
import { kitIconFor } from '@/components/shell/nav-icon-kit'

const read = (f: string) => readFileSync(f, 'utf8')
const hrefs = (html: string) => [...html.matchAll(/<a [^>]*href="([^"]*)"/g)].map((m) => m[1])

describe('the public header says Pricing once (r3 defect 10)', () => {
  it('the header carries Pricing and no second "Price" link beside it', () => {
    const html = renderToStaticMarkup(createElement(SiteHeader))
    expect(hrefs(html)).not.toContain('/#price')
    expect(html).not.toContain('>Price<')
    expect(HOME_NAV.map((l) => l.t)).not.toContain('Price')
  })
  it('the home page keeps Price in its own "On this page" strip', () => {
    expect(read('src/lib/public-site/home-page-words.ts')).toContain("{ t: 'Price', href: '#price' }")
  })
})

describe('no screen a person reads talks about the deployment (r3 defect 11)', () => {
  it('Settings says email is not set up yet, never "this deployment"', () => {
    expect(NO_SENDER_SAYS).not.toMatch(/deployment/i)
    expect(NO_SENDER_SAYS).toMatch(/^Email is not set up yet/)
  })
  it('sign-up says email is not set up yet, in plain words', () => {
    expect(NO_EMAIL_HERE).not.toMatch(/right now/)
    expect(NO_EMAIL_HERE).toMatch(/^Email is not set up yet/)
  })
  it('the map gate names no deployment key', () => {
    expect(read('src/lib/map-gate.ts')).not.toContain("given this deployment\\'s map key")
  })
  it('the ready page shows its setup instructions only to Etyme staff', () => {
    const p = read('src/app/ready/page.tsx')
    expect(p).toContain('isStaffAddress')
    expect(p).toContain('staff && edge.fix')
  })
})

describe('the staff limits say credits, never tokens, and every select has a label (r3 defect 12)', () => {
  const s = read('src/app/dashboard/superadmin/page.tsx')
  it('no limit label on the staff page reads "in tokens"', () => {
    expect(s).not.toContain('label={`${l.name}, in ${l.unit}`}')
  })
  it('every select on the staff page is the labelled Select', () => {
    expect(s).not.toMatch(/<select /)
  })
})

describe('a screen makes no call its own seat is refused (r3 defect 13)', () => {
  it('client Settings draws the courses switch only where the public site editor is open', () => {
    expect(read('src/app/dashboard/settings/page.tsx')).toContain('{c.siteEditorOpen && <CoursesOnPagePanel />}')
    expect(read('src/app/api/settings/route.ts')).toContain('siteEditorOpen')
  })
  it('a staff caller with no company is told so by Ask Etyme without a refused call', () => {
    const a = read('src/app/dashboard/conversations/ask-etyme.tsx')
    expect(a).toContain('session.superadmin && !session.company && !session.isWorker')
    expect(a).toContain('NO_COMPANY_SAYS')
  })
})

describe('every caption and glyph reads at 4.5 to 1 (r3 defect 14)', () => {
  it('story-panel messages appear without fading their text', () => {
    const p = read('src/lib/public-site/story-panel.tsx')
    expect(p).not.toContain('transition-[opacity,transform]')
    expect(p).not.toContain("'translate-y-1.5 opacity-0'")
  })
  it('the setup checklist tick is white on the verified green', () => {
    expect(read('src/app/dashboard/settings/setup/checklist.tsx')).toContain('bg-etyme-verified text-[11px] font-bold text-white')
  })
  it('decision rows draw brand-kit icons, never text glyphs', () => {
    const p = read('src/app/dashboard/decisions/page.tsx')
    for (const g of ['▧', '✎', '◫', '⚠']) expect(p).not.toContain(`'${g}'`)
    expect(p).toContain('KIT_ICONS[typeIcon(d.type)]')
  })
})

describe('icons, one "?" and labelled fields (r3 defect 15)', () => {
  it('the worker menu draws brand-kit icons for Who has you, Your data and Your paperwork', () => {
    expect(kitIconFor('/dashboard/my-benches')).toBe('network')
    expect(kitIconFor('/dashboard/my-data')).toBe('database')
    expect(kitIconFor('/dashboard/my-work/paperwork')).toBe('compliance')
  })
  it('Timesheets has one "?" beside its heading, holding who files hours too', () => {
    const t = read('src/app/dashboard/timesheets/page.tsx')
    expect(t).not.toContain('<HelpTip label="Who files hours">')
    expect(t).toContain('filing && !filing.may && filing.says')
  })
  it('the address, headline and intro on Your page each have a label a screen reader reads', () => {
    const p = read('src/app/dashboard/my-page/page.tsx')
    for (const l of ['aria-label="Your address"', 'aria-label="Headline"', 'aria-label="A line or two"']) expect(p).toContain(l)
  })
  it('the supplier import box has a label a screen reader reads', () => {
    expect(read('src/app/dashboard/suppliers/page.tsx')).toContain('aria-label="Suppliers to import, one per line"')
  })
})

describe('every target is at least 24px to tap (r3 defect 16)', () => {
  it('a row checkbox sits in a 24px label', () => {
    const d = read('src/components/data-table.tsx')
    expect(d.match(/<label className="inline-flex h-6 w-6 cursor-pointer items-center justify-center">/g)?.length).toBe(2)
  })
  it('row actions in a table are 24px tall, 44px at phone width', () => {
    const g = read('src/app/globals.css')
    expect(g).toContain('.data-table td button { min-height: 24px; }')
    expect(g).toMatch(/@media \(max-width: 639px\) \{\s*\.data-table td button \{ min-height: 44px; \}/)
  })
  it('tenant-door menu links are 24px tall', () => {
    expect(read('src/app/site/[slug]/layouts.css')).toContain('.tsite .menu a{text-decoration:none;opacity:.75;display:inline-flex;align-items:center;min-height:24px}')
    expect(read('src/app/site/[slug]/door.css')).toContain('.d-nav a{text-decoration:none;display:inline-flex;align-items:center;min-height:24px}')
  })
  it('the home consent checkbox is 24px', () => {
    expect(read('src/lib/public-site/compliance-check-form.tsx')).toContain('className="mt-1 h-6 w-6 flex-none"')
  })
})

describe('the syllabus link says it downloads a file (r3 defect 18)', () => {
  it('both syllabus links name the download and its kind', () => {
    expect(SYLLABUS_WORDS.download).toBe('Download the syllabus (text file)')
    expect(HOME_LEARNAI_WORDS.syllabusDownload).toBe('Download the syllabus (text file)')
  })
})
