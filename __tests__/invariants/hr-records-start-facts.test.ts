/**
 * The hire-to-pay walk: HR holds consultants.write and records the I-9, but
 * the start-facts forms (decision 207) were drawn only beside an Activate
 * button, so HR, who does not start placements, saw no form. The forms are
 * drawn for any seat the start-facts route accepts, with or without Activate.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { viewBefore, type StartPreflight } from '@/app/dashboard/contracts/activate-view'
import { START_FACT_FIELDS, startFactBody, type StartFactKind } from '@/app/dashboard/contracts/start-facts-form'
import { readStartFact } from '@/app/api/contracts/[id]/start-facts/read'
import { hasPermission } from '@/lib/permissions'

const root = process.cwd()
const route = readFileSync(join(root, 'src/app/api/contracts/[id]/activate/route.ts'), 'utf8')
const panel = readFileSync(join(root, 'src/app/dashboard/contracts/activate-panel.tsx'), 'utf8')

const hrSees: StartPreflight = {
  may: false, state: 'DRAFT', code: 'FORBIDDEN', says: 'Starting a placement is done by an Account Manager.',
  terms: null, papers: null, startFacts: ['I9_SECTION_1', 'BACKGROUND_CHECK_UNDECIDED', 'EXPERIENCE'],
}
const typed: Record<StartFactKind, Record<string, string>> = {
  I9_SECTIONS: { section1On: '2026-12-01', section2On: '2026-12-02' },
  BGC_DECISION: { decision: 'PROCEED' },
  EXPERIENCE: { verifiedYears: '7', claimedYears: '8' },
}

describe('HR records what a start waits on without the Activate button (decision 207)', () => {
  it('a seat that may not start the placement but records the I-9 is drawn every start-fact form the route holds', () => {
    const v = viewBefore(hrSees)
    expect(v.button).toBeNull()
    expect(v.says).toBe(hrSees.says)
    expect(v.forms).toEqual(['I9_SECTIONS', 'BGC_DECISION', 'EXPERIENCE'])
  })
  it('a seat that may neither start nor record is drawn no form', () => {
    expect(viewBefore({ ...hrSees, startFacts: undefined }).forms ?? []).toEqual([])
  })
  for (const kind of Object.keys(START_FACT_FIELDS) as StartFactKind[]) {
    it(`HR filling every field of the ${kind} form posts a body the start-facts route accepts`, () => {
      const r = readStartFact(startFactBody(kind, typed[kind]), new Date('2026-12-10T12:00:00Z'))
      expect(r.ok).toBe(true)
      if (r.ok) expect(r.kind).toBe(kind)
    })
  }
  it('HR holds the permission the start-facts route asks for', () => {
    expect(hasPermission(['consultants.write'] as never, 'consultants.write')).toBe(true)
  })
  it('the activate route tells a refused seat which start facts it may record, only where it employs the person and holds consultants.write', () => {
    expect(route).toMatch(/startFacts/)
    expect(route).toMatch(/caller\.company\?\.id === contract\.companyId && hasPermission\(caller\.permissions, 'consultants\.write'\)/)
  })
  it('the panel draws the start-fact forms where there is no Activate button', () => {
    const noButton = panel.slice(panel.indexOf('if (!view.button)'), panel.indexOf('return (\n    <div className="card mt-3 space-y-3">'))
    expect(noButton).toContain('StartFactsPanel')
  })
  // Decision 209, answer 10: a seat that cannot save a form is drawn none.
  it('a seat that may start the placement but cannot record start facts is told no start-rule forms, so none is drawn', () => {
    const tail = route.slice(route.indexOf('startRule:'))
    expect(tail.slice(0, 200)).toMatch(/startRule: recordsHere\b/)
    expect(route).toMatch(/const recordsHere = caller\.company\?\.id === contract\.companyId && hasPermission\(caller\.permissions, 'consultants\.write'\)/)
  })
  it('a seat with the Activate button and no forms reads the sentence and no form', () => {
    const v = viewBefore({ may: true, state: 'DRAFT', code: null, says: null, terms: null, papers: { outcome: 'BLOCK', says: 'Held.', fix: null, startRule: [] } } as StartPreflight)
    expect(v.forms ?? []).toEqual([])
  })
})

