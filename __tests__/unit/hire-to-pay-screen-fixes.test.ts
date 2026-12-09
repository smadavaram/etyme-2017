/**
 * Three screen defects the hire-to-pay walk found (run 1, 2026-12-09):
 * D5 payment runs out of reach, D2 unlabelled day boxes and an OPEN week
 * that would not open to change, D1 no way for Procurement to check a
 * supplier's insurance.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'
import { openWeekToEdit } from '@/app/dashboard/timesheets/open-week'
import { supplierPapersToCheck } from '@/app/dashboard/suppliers/papers-to-check'

const src = (p: string) => readFileSync(join(process.cwd(), 'src', p), 'utf8')

describe('D5: a client reaches payment runs without a payables book', () => {
  const ap = src('app/dashboard/ap/page.tsx')
  it('the views are drawn once the answer is in, without waiting for a book', () => {
    expect(ap).toContain('{!loading && !error && !denied && data && (')
    expect(ap).not.toMatch(/\{book && \(\s*<>\s*<Mirror/)
  })
  it('without a book, the views offered are the exceptions and the payment runs', () => {
    expect(ap).toContain("TABS.filter((t) => t.key === 'exceptions' || t.key === 'runs')")
  })
  it('the Paying on box is a real label tied to its date field', () => {
    expect(ap).toContain('<label htmlFor="payment-run-paying-on" className="stat-label">Paying on</label>')
    expect(ap).toContain('id="payment-run-paying-on"')
  })
})

describe('D2: the worker’s week', () => {
  const ts = src('app/dashboard/timesheets/page.tsx')
  it('each day box is labelled with its day and date', () => {
    expect(ts).toContain('aria-label={`Hours on ${head.day} ${head.date}`}')
  })
  const rungs = [{ contractId: 'c1', weeks: [{ periodStart: '2026-11-29' }] }]
  const row = { status: 'OPEN', maySubmit: true, periodStart: '2026-11-29T00:00:00.000Z', sellContract: { id: 'c1' } }
  it('an OPEN week of the worker’s own opens to change, on its own week', () => {
    expect(openWeekToEdit(row, rungs)).toEqual({ contractId: 'c1', periodStart: '2026-11-29' })
  })
  it('a submitted week does not open to change', () => {
    expect(openWeekToEdit({ ...row, status: 'SUBMITTED' }, rungs)).toBeNull()
  })
  it('an OPEN week the reader may not submit does not open to change', () => {
    expect(openWeekToEdit({ ...row, maySubmit: false }, rungs)).toBeNull()
  })
  it('an OPEN week the filing door does not offer again does not open to change', () => {
    expect(openWeekToEdit(row, [{ contractId: 'c1', weeks: [] }])).toBeNull()
  })
})

describe('D1: Procurement checks the insurance a supplier recorded', () => {
  const rows = [
    { id: 'a', status: 'KEPT', subjectType: 'COMPANY', subjectId: 'sup', examinedAt: null },
    { id: 'b', status: 'KEPT', subjectType: 'COMPANY', subjectId: 'sup', examinedAt: '2026-12-01' },
    { id: 'c', status: 'UPLOADED', subjectType: 'PERSON', subjectId: 'p', examinedAt: null },
    { id: 'd', status: 'KEPT', subjectType: 'COMPANY', subjectId: 'me', examinedAt: null },
  ]
  it('a paper a supplier filed and nobody checked is offered for a check', () => {
    expect(supplierPapersToCheck(rows, 'me').map((r) => r.id)).toEqual(['a'])
  })
  it('the Suppliers page draws the check, through the same examine dialog Paperwork uses', () => {
    expect(src('app/dashboard/suppliers/page.tsx')).toContain('<SupplierPapersToCheck companyId={company?.id ?? null} />')
    const panel = src('app/dashboard/suppliers/papers-to-check-panel.tsx')
    expect(panel).toContain('<ExaminePaper')
    expect(panel).toContain('Check {r.template.name}')
  })
})
