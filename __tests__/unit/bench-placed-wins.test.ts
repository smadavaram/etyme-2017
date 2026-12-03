import { describe, it, expect } from 'vitest'
import { benchStanding, STANDING_WORD } from '@/lib/bench-filter'

// Pax, 2026-12-02: a live placement wins over an unanswered bench invitation.
describe('a live placement reads placed on Candidates', () => {
  it('a person on a live placement reads Placed even while her bench invitation waits for her yes', () => {
    const s = benchStanding({ onBench: false, listingState: 'INVITED', placed: true })
    expect(s).toBe('ON_A_PROJECT')
    expect(STANDING_WORD[s!]).toBe('On a placement')
  })

  it('a person placed through another firm reads Placed even where this seat does not count the bench', () => {
    expect(benchStanding({ onBench: null, listingState: 'INVITED', placed: true })).toBe('ON_A_PROJECT')
  })

  it('placing her changes nothing on her invitation', () => {
    const o = { onBench: false, listingState: 'INVITED', placed: true }
    benchStanding(o)
    expect(o.listingState).toBe('INVITED')
  })

  it('an invitation with no live placement still reads asked, not answered', () => {
    expect(benchStanding({ onBench: false, listingState: 'INVITED', placed: false })).toBe('ASKED')
  })

  it('internal staff on a placement still read internal staff, never placed or on the bench', () => {
    expect(benchStanding({ onBench: true, listingState: 'GRANTED', internal: true, placed: true })).toBe('INTERNAL_STAFF')
  })

  it('the firm\'s own employee on a live placement with no bench listing still reads employed here', () => {
    expect(benchStanding({ onBench: false, listingState: null, placed: true })).toBe('EMPLOYED')
  })
})
