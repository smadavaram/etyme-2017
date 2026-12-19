import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'

const read = (p: string) => readFileSync(p, 'utf8')

describe('round 5, slice 2: words, contrast and one filled action (decision 213)', () => {
  it('the Ask Etyme log never names its columns in tokens', () => {
    expect(read('src/components/settings/ask-etyme-panel.tsx')).not.toMatch(/label: 'Tokens (in|out)'/)
  })
  it('the sign-in settings never tell an Owner about tokens', () => {
    expect(read('src/app/dashboard/settings/sign-in/page.tsx')).not.toMatch(/signs its tokens/)
  })
  it('a past-due amount on Receivables is drawn in the darker attention text color', () => {
    expect(read('src/app/dashboard/ar/page.tsx')).toContain("r.overdueMinor > 0 ? 'var(--color-attention-text)'")
  })
  it('the Urgent badge on Decisions is at least 11px and never the 4.3:1 red', () => {
    const s = read('src/app/dashboard/decisions/page.tsx')
    expect(s).not.toContain("'bg-etyme-danger/10 text-etyme-danger'")
    expect(s).not.toMatch(/text-\[9px\] font-semibold \$\{urgencyChipClass/)
  })
  it('the Activity row glyph is muted ink, never half-opacity ink', () => {
    expect(read('src/app/dashboard/automation/page.tsx')).not.toMatch(/text-\[13px\] opacity-50/)
  })
  it('a client expense row offers Accept as an outline button, not a filled one', () => {
    expect(read('src/app/dashboard/expenses/where-it-stands.tsx')).not.toContain('btn-primary')
  })
  it('the worker Your work page fills only its own Send for approval form, never the CV upload or a row', () => {
    const s = read('src/app/dashboard/my-work/page.tsx')
    expect(s).not.toMatch(/font-medium bg-etyme-action text-white cursor-pointer/)
    expect(s).not.toMatch(/bg-etyme-action text-white rounded text-sm font-medium hover:opacity-90 disabled:opacity-60 shrink-0/)
    expect(read('src/app/dashboard/my-work/papers.tsx')).not.toContain('bg-etyme-action text-white')
  })
  it('a supplier card on Suppliers says its status as chips, never "people on site now." as a sentence', () => {
    expect(read('src/app/dashboard/suppliers/page.tsx')).not.toMatch(/on site now\. /)
  })
  it('a candidate card never runs the latest job and date into one line', () => {
    expect(read('src/app/dashboard/people/page.tsx')).not.toMatch(/` · last \$\{when/)
  })
})
