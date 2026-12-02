import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { maySendAdd, addedAndTicked } from '@/app/dashboard/requirements/[id]/send-add'

/**
 * D-007 row 11: "+ Add" on "Send this job to suppliers". The rule is run;
 * the page and the send route are read as text, so the form and the
 * route cannot drift apart.
 */

const root = join(__dirname, '..', '..')
const page = readFileSync(join(root, 'src/app/dashboard/requirements/[id]/page.tsx'), 'utf8')
const route = readFileSync(join(root, 'src/app/api/requisitions/[id]/distribute/route.ts'), 'utf8')
const base = { permissions: ['vendors.manage'], jobRead: true, site: null, cleared: [] as string[] }

describe('Send this job to suppliers offers + Add only where the job can be sent to the firm added', () => {
  it('a seat that manages suppliers is offered + Add on a job with no site and no Procurement list', () => {
    expect(maySendAdd(base)).toBe(true)
  })

  it('a seat without vendors.manage is never offered + Add', () => {
    expect(maySendAdd({ ...base, permissions: ['requirements.distribute'] })).toBe(false)
  })

  it('a job at the firm’s own site never offers + Add, because a supplier just added is not approved there', () => {
    expect(maySendAdd({ ...base, site: { ids: [], everyApproved: true } })).toBe(false)
    expect(maySendAdd({ ...base, site: { ids: ['a'], everyApproved: false } })).toBe(false)
  })

  it('a job Procurement cleared for named suppliers never offers + Add', () => {
    expect(maySendAdd({ ...base, cleared: ['a'] })).toBe(false)
  })

  it('a job whose working view the seat could not read never offers + Add', () => {
    expect(maySendAdd({ ...base, jobRead: false })).toBe(false)
  })

  it('the supplier just added joins the list once and is ticked, and every earlier tick is kept', () => {
    const made = { id: 'new', name: 'Larkspur Talent' }
    const out = addedAndTicked([{ id: 'a', name: 'A' }], new Set(['a']), made, (m) => m)
    expect(out.vendors.map((v) => v.id)).toEqual(['a', 'new'])
    expect([...out.ticked].sort()).toEqual(['a', 'new'])
    const again = addedAndTicked(out.vendors, out.ticked, made, (m) => m)
    expect(again.vendors).toHaveLength(2)
  })

  it('the form draws + Add as a Supplier, from the seat’s permissions, gated by the same rule', () => {
    expect(page).toMatch(/<InlineAdd\s+field="SUPPLIER"\s+permissions=\{permissions \?\? \[\]\}/)
    expect(page).toMatch(/const canAdd = maySendAdd\(\{ permissions: permissions \?\? \[\], jobRead, site, cleared \}\)/)
    expect(page).toMatch(/\{canAdd && \(\s*<InlineAdd/)
  })

  it('the two refusals the rule steers round are still the send route’s: a site’s approved suppliers and Procurement’s list', () => {
    expect(route).toMatch(/mayFillAtSite\(/)
    expect(route).toMatch(/requisition\.clearedSupplierIds/)
  })
})
