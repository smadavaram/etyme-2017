/**
 * The firm's Add expense picker (2026-12-15, Pax's expense walk): it reads
 * every page of the firm's own placements, and offers a placement ended
 * within the grace days, so a last trip claimed after the last day has a
 * line to go on. Each sentence fails if its fix is undone.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { offersExpense, EXPENSE_GRACE_DAYS, PICKER_PAGE_SIZE } from '@/lib/money/expense-on-draft'

const page = readFileSync(join(process.cwd(), 'src/app/dashboard/expenses/page.tsx'), 'utf8')
const contracts = readFileSync(join(process.cwd(), 'src/app/api/contracts/route.ts'), 'utf8')

describe('which placements the picker offers', () => {
  it('a live placement is offered', () => {
    expect(offersExpense({ state: 'IN_PROGRESS', endDate: null }, '2026-12-15')).toBe(true)
  })
  it('a placement ended within 14 days is offered, and one ended 15 days ago is not', () => {
    expect(EXPENSE_GRACE_DAYS).toBe(14)
    expect(offersExpense({ state: 'ENDED', endDate: '2026-12-01' }, '2026-12-15')).toBe(true)
    expect(offersExpense({ state: 'ENDED', endDate: '2026-11-30' }, '2026-12-15')).toBe(false)
  })
  it('a draft, a cancelled placement, or an ended one with no last day is never offered', () => {
    for (const state of ['DRAFT', 'CANCELLED', 'PENDING_VERIFICATION']) expect(offersExpense({ state, endDate: null }, '2026-12-15')).toBe(false)
    expect(offersExpense({ state: 'ENDED', endDate: null }, '2026-12-15')).toBe(false)
  })
})

describe('the picker reads every page', () => {
  it('asks for pages no bigger than the list allows, and stops at the last page', () => {
    expect(contracts).toMatch(/Math\.min\(50, /)
    expect(PICKER_PAGE_SIZE).toBe(50)
    expect(page).not.toMatch(/limit=100/)
    expect(page).toContain('&page=${page}&books=own')
    expect(page).toContain("if (page >= (body.data?.pagination?.totalPages ?? 1)) break")
  })
})
