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
