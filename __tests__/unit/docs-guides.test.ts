import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { GUIDES, HELD_GUIDES, GUIDES_HOME, guideDoc, guideRoute, blocksOf, wordsOfGuide } from '@/lib/public-site/docs/guides'
import { GUIDE_TEXT } from '@/lib/public-site/docs/guides-text'
import { copyOfDocsHome, DOCS_HOME, docRoutes } from '@/lib/public-site/docs/index'
import { wordsNobodyUses, namedCompanies, britishSpellings, vendorManagementSystem, unverifiableClaims, longSentences } from '@/lib/positioning'
import { PUBLIC_PAGES } from '@/lib/public-site/pages'

const ROOT = join(__dirname, '..', '..')

/** The guides built for the Dec 20 release, by the address each is published at. */
const DEC_20_GUIDES = [
  'timesheets-file-and-approve', 'bills-and-credit-notes',
  'invoice-receipts-three-way-check', 'payment-runs-second-check', 'pay-schedules-and-periods',
  'payroll-file-and-pay-stubs', 'purchase-orders-and-sales-orders', 'papers-to-start',
  'etyme-statement-and-fees', 'bank-details-and-checks',
]

const RUNBOOKS = ['runbook-new-tenant-setup', 'runbook-first-payroll-cycle', 'runbook-month-end-statement', 'runbook-alerts-and-failures', 'runbook-staging-and-rollback']

const homeLinks = DOCS_HOME.groups.flatMap((g) => g.links.map((l) => l.href))
const indexLinks = GUIDES_HOME.groups.flatMap((g) => g.guides.map((x) => guideRoute(x.slug)))

/** The guard every public page is held to for what a supplier sends (positioning.test.ts). */
const SUPPLIER_DOCUMENT_MISNAMED = /\bsupplier(?:’s|'s) bills?\b|\bsuppliers’ bills\b|\bsupplier bill\b|\bsupplier bills (?:you hold|and|open|with|a client)\b|\bsupplier invoices?\b/gi

function failures(slug: string): string[] {
  const words = wordsOfGuide(slug)
  const text = words.join(' ')
  return [
    ...wordsNobodyUses(text), ...namedCompanies(text), ...vendorManagementSystem(text), ...britishSpellings(text),
    // "Under 5 minutes old" is the age limit on the second check before a
    // payment run is approved, not a promised speed; the guard reads it as one.
    ...unverifiableClaims(text.replace(/under 5 minutes old/g, 'fresh')),
    ...(text.match(/\btokens?\b/gi) ?? []),
    ...(text.match(SUPPLIER_DOCUMENT_MISNAMED) ?? []),
    ...words.flatMap((w) => longSentences(w, 25)),
  ]
}

describe('the guides on the public documentation site', () => {
  it('every Dec 20 feature has a published guide, or one held back with its reason', () => {
    for (const slug of DEC_20_GUIDES) {
      if (HELD_GUIDES[slug]) { expect(GUIDE_TEXT[slug], slug).toBeDefined(); continue }
      expect(GUIDES.some((g) => g.slug === slug), slug).toBe(true)
      expect(indexLinks, slug).toContain(guideRoute(slug))
      expect(PUBLIC_PAGES.some((p) => p.route === guideRoute(slug)), slug).toBe(true)
    }
  })

  it('the documentation home links to the guides, and the guides page lists every guide once', () => {
    expect(homeLinks).toContain('/docs/guides')
    expect(docRoutes()).toContain('/docs/guides')
    expect(indexLinks.slice().sort()).toEqual(GUIDES.map((g) => guideRoute(g.slug)).sort())
    expect(new Set(indexLinks).size).toBe(indexLinks.length)
  })

  it('every guide written in docs/guides is published, or held back with its reason', () => {
    const files = readdirSync(join(ROOT, 'docs/guides')).filter((f) => f.endsWith('.md')).map((f) => f.replace(/\.md$/, '')).sort()
    expect([...GUIDES.map((g) => g.slug), ...Object.keys(HELD_GUIDES)].sort()).toEqual(files)
  })

  it('a guide held back still fails a guard, so it is published the day its words are fixed', () => {
    for (const slug of Object.keys(HELD_GUIDES)) {
      expect(GUIDES.some((g) => g.slug === slug), slug).toBe(false)
      expect(failures(slug).length, slug).toBeGreaterThan(0)
    }
  })

  it('the words published are the words in docs/guides, word for word', () => {
    for (const g of GUIDES) {
      expect(GUIDE_TEXT[g.slug], g.slug).toBe(readFileSync(join(ROOT, 'docs/guides', `${g.slug}.md`), 'utf8'))
    }
  })

  it('no runbook is published, because runbooks are for Etyme staff only', () => {
    for (const r of RUNBOOKS) {
      expect(existsSync(join(ROOT, 'docs/runbooks', `${r}.md`)), r).toBe(true)
      expect(GUIDE_TEXT[r], r).toBeUndefined()
      expect(homeLinks.some((h) => h.includes(r)), r).toBe(false)
    }
  })

  it('the guides page groups the guides under Getting started, the four steps, then Payroll, Papers, Your Etyme bill and Trainings', () => {
    expect(GUIDES_HOME.groups.map((g) => g.heading)).toEqual(['Getting started', 'Job', 'Timesheets', 'Bills and invoice receipts', 'Payroll', 'Papers', 'Your Etyme bill', 'Trainings'])
  })

  it('no guide uses a banned word or names a real company', () => {
    for (const g of GUIDES) expect(failures(g.slug), g.slug).toEqual([])
  })

  it('the documentation home never prints desk or program office', () => {
    const c = copyOfDocsHome()
    expect(wordsNobodyUses([...c.hero, ...c.body].join(' '))).toEqual([])
  })

  it('every guide opens on its title and a line saying whom it is for', () => {
    for (const g of GUIDES) {
      const d = guideDoc(g.slug)!
      expect(d.group, g.slug).toBe(g.group)
      expect(d.title.length, g.slug).toBeGreaterThan(0)
      expect(d.lede, g.slug).toMatch(/^For /)
    }
  })
})

describe('reading a guide’s Markdown', () => {
  it('a table becomes a header and its rows, with the dashes line dropped', () => {
    expect(blocksOf('| A | B |\n|---|---|\n| 1 | 2 |')).toEqual([{ kind: 'table', head: ['A', 'B'], rows: [['1', '2']] }])
  })
  it('numbered steps stay numbered and bullet lines stay a list', () => {
    expect(blocksOf('1. Open it.\n2. Save it.\n\n- one\n- two')).toEqual([
      { kind: 'ol', items: ['Open it.', 'Save it.'] }, { kind: 'ul', items: ['one', 'two'] },
    ])
  })
  it('a code block is kept as it was drawn', () => {
    expect(blocksOf('```\na   b\n```')).toEqual([{ kind: 'pre', text: 'a   b' }])
  })
})
