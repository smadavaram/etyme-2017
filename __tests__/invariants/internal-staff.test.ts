import { describe, it, expect } from 'vitest'
import {
  isInternalStaff, mayBeOnBench, benchStanding, STANDING_WORD, INTERNAL_STAFF_WORD,
  internalStaffSays, mayMarkInternalStaff,
} from '@/lib/bench-filter'

/**
 * D-004 (ruling of 2026-12-01): a fourth people state beside Candidate,
 * Bench and Placed — Internal staff, the firm's own admin and operations
 * people and its role accounts.
 */

describe('Internal staff, the fourth people state', () => {
  it('a seat-holder at the firm with an office role and no project history is internal staff by default', () => {
    expect(isInternalStaff({ seatHere: true, desk: true, lineHistory: false, mark: null })).toBe(true)
  })

  it('a role account is internal staff by default even where a bench listing names it', () => {
    // The listing is not a fact the rule reads: role accounts and the Owner reached a bench through listings.
    expect(isInternalStaff({ seatHere: true, desk: true, lineHistory: false, mark: null })).toBe(true)
    expect(mayBeOnBench({ internal: true, liveListing: true, lineHistory: false })).toBe(false)
  })

  it('a seat-holder who came off a project here is not internal staff by default', () => {
    expect(isInternalStaff({ seatHere: true, desk: true, lineHistory: true, mark: null })).toBe(false)
  })

  it('somebody who holds no seat at the firm is never its internal staff, even if marked', () => {
    expect(isInternalStaff({ seatHere: false, desk: false, lineHistory: false, mark: true })).toBe(false)
  })

  it('the Owner can set internal staff on somebody the default would not mark', () => {
    expect(isInternalStaff({ seatHere: true, desk: false, lineHistory: true, mark: true })).toBe(true)
  })

  it('the Owner can unset internal staff, and the mark is reversible, never a lock', () => {
    expect(isInternalStaff({ seatHere: true, desk: true, lineHistory: false, mark: false })).toBe(false)
    expect(isInternalStaff({ seatHere: true, desk: true, lineHistory: false, mark: true })).toBe(true)
    expect(isInternalStaff({ seatHere: true, desk: true, lineHistory: false, mark: null })).toBe(true)
  })

  it('internal staff are never on the bench, project history or not', () => {
    expect(mayBeOnBench({ internal: true, liveListing: false, lineHistory: true })).toBe(false)
    expect(mayBeOnBench({ internal: true, liveListing: true, lineHistory: true })).toBe(false)
  })

  it('the firm’s own person with no project line is never put on the bench by that absence alone', () => {
    expect(mayBeOnBench({ internal: false, liveListing: false, lineHistory: false })).toBe(false)
  })

  it('the firm’s own person who came off a project may be on the bench', () => {
    expect(mayBeOnBench({ internal: false, liveListing: false, lineHistory: true })).toBe(true)
  })

  it('a supplier’s consented bench person stays on the bench, project or no project', () => {
    expect(mayBeOnBench({ internal: false, liveListing: true, lineHistory: false })).toBe(true)
    expect(mayBeOnBench({ internal: false, liveListing: true, lineHistory: true })).toBe(true)
  })

  it('a row for internal staff reads “Internal staff” on screens, never on the bench', () => {
    const s = benchStanding({ onBench: true, listingState: 'GRANTED', internal: true })
    expect(s).toBe('INTERNAL_STAFF')
    expect(STANDING_WORD[s!]).toBe('Internal staff')
    expect(INTERNAL_STAFF_WORD).toBe('Internal staff')
  })

  it('a row that is not internal staff reads as it did before', () => {
    expect(benchStanding({ onBench: true, listingState: 'GRANTED', internal: false })).toBe('ON_BENCH')
    expect(benchStanding({ onBench: false, listingState: null })).toBe('EMPLOYED')
  })

  it('only the Owner, or an admin the Owner chose, may set or unset internal staff, and a refusal is a sentence', () => {
    expect(mayMarkInternalStaff({ isOwner: true, delegated: false }).ok).toBe(true)
    expect(mayMarkInternalStaff({ isOwner: false, delegated: true }).ok).toBe(true)
    const no = mayMarkInternalStaff({ isOwner: false, delegated: false })
    expect(no.ok).toBe(false)
    if (!no.ok) expect(no.says).toMatch(/Owner/)
  })

  it('a set or unset says the person, the change and who made it', () => {
    expect(internalStaffSays({ name: 'Ines Varga', internal: true, by: 'Dalia Moreno' })).toMatch(/^Ines Varga is internal staff, set by Dalia Moreno\./)
    expect(internalStaffSays({ name: 'Ines Varga', internal: false, by: 'Dalia Moreno' })).toMatch(/no longer marked internal staff, by Dalia Moreno/)
  })
})
