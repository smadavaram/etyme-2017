import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'

// Decision 213, round-4 audit item 17: every field has a name a screen reader says, and one h1 per page.
const read = (f: string) => readFileSync(f, 'utf8')
describe('fields and headings a screen reader can read', () => {
  it('the contacts search box has a name', () => {
    expect(read('src/app/dashboard/contacts/page.tsx')).toContain('aria-label="Search contacts"')
  })
  it('the approver name, email and pasted approval on a week each have a name', () => {
    const s = read('src/app/dashboard/weeks/[id]/page.tsx')
    for (const l of ["aria-label=\"Approver's name\"", "aria-label=\"Approver's email\"", 'aria-label="The approval email"']) expect(s).toContain(l)
  })
  it('the cost centers page draws its h1 even for a seat the codes route refuses', () => {
    expect(read('src/app/dashboard/settings/cost-centers/page.tsx')).toMatch(/if \(refused\) return <><PageHead[^>]*title="Cost centers"/)
  })
  it('the decisions page has one h1: the second head is drawn as an h2', () => {
    const s = read('src/app/dashboard/decisions/page.tsx')
    expect(s).toMatch(/level=\{2\}\s+title="Needs attention"/)
  })
})

// Decision 213, round-4 audit item 16: tap targets of at least 24px.
describe('tap targets', () => {
  it('every checkbox and radio is at least 24px, set once in the shared styles', () => {
    expect(read('src/app/globals.css')).toMatch(/input\[type='checkbox'\], input\[type='radio'\] \{\s*min-width: 24px;\s*min-height: 24px;/)
  })
  it('the door strip on the public pages draws each door at least 24px tall', () => {
    expect(read('src/lib/public-site/skeleton.tsx')).toContain('inline-flex min-h-[24px] items-center`}>{d.t}</a>')
  })
})

// Decision 213, round-4 audit item 18: a link to an anchor lands on an element with that id.
describe('anchors that links point at', () => {
  it('"Buy credits" lands on the billing panel\'s #credits section', () => {
    expect(read('src/components/settings/billing-panel.tsx')).toContain('id="credits"')
  })
  it('"Set the Sunday your pay periods are counted from" lands on #first-pay-day', () => {
    expect(read('src/components/settings/payroll-panel.tsx')).toContain("FIRST_PAY_DAY_ID = 'first-pay-day'")
  })
})

// Decision 213, round-5 defect: 26 tap targets under 24px.
describe('tap targets, round 5', () => {
  it('every button is at least 24px each way, set once in the shared styles', () => {
    expect(read('src/app/globals.css')).toMatch(/\n  button \{\s*min-width: 24px;\s*min-height: 24px;\s*\}/)
  })
  it('no button is given a fixed height under 24px that the shared rule would fight', () => {
    const { globSync } = require('glob') as typeof import('glob')
    const small = /<button\b[^>]*?className=(?:"[^"]*(?<![-\w])h-(?:\[(?:1\d|2[0-3])px\]|[1-5](?:\.5)?)\b[^"]*"|\{`[^`]*(?<![-\w])h-(?:\[(?:1\d|2[0-3])px\]|[1-5](?:\.5)?)\b[^`]*`\})/
    const bad = globSync('src/**/*.tsx').filter((f) => small.test(read(f)))
    expect(bad).toEqual([])
  })
  it('a small text link that stands alone as an action is at least 24px tall', () => {
    const links: Array<[string, string]> = [
      ['src/app/dashboard/invoices/invoice-money.tsx', 'coding?format=csv'],
      ['src/app/dashboard/my-data/page.tsx', 'href={r.downloadUrl}'],
      ['src/app/dashboard/my-work/page.tsx', 'href={t.door.href}'],
      ['src/app/dashboard/suppliers/page.tsx', 'href={r.link}'],
      ['src/app/dashboard/bench/page.tsx', 'href={row.publicPage}'],
    ]
    for (const [f, mark] of links) {
      const s = read(f)
      const at = s.indexOf(mark)
      expect(at, `${f} ${mark}`).toBeGreaterThan(-1)
      expect(s.slice(at, at + 200)).toContain('min-h-[24px]')
    }
  })
  it('no standalone small link is left without the 24px hit area', () => {
    const { globSync } = require('glob') as typeof import('glob')
    const tiny = /<(?:a|Link)\b[^>]*?className="(?![^"]*(?:min-h-|btn-|py-[1-9]|\bp-[1-9]))[^"]*text-(?:\[1[012]px\]|xs)\b[^"]*"/g
    const bad: string[] = []
    for (const f of globSync('src/app/dashboard/**/*.tsx')) {
      for (const m of read(f).matchAll(tiny)) bad.push(`${f}: ${m[0].slice(0, 80)}`)
    }
    expect(bad).toEqual([])
  })
})
