import { describe, it, expect } from 'vitest'
import { outsideConfirmer } from '@/lib/money/tenant-fee'

/** Decision 218: an Etyme invoice is confirmed paid only by someone with no seat at the invoiced firm. */
describe('decision 218: who may confirm an Etyme invoice paid', () => {
  it('a confirmer holding a live seat at the invoiced firm is refused in one sentence naming the firm', () => {
    expect(outsideConfirmer({ firmName: 'Marrow Talent', liveSeats: 1 })).toEqual({ ok: false, says: 'You hold a seat at Marrow Talent, so someone outside it confirms its payment.' })
  })
  it('a confirmer holding several seats there is refused the same way', () => {
    expect(outsideConfirmer({ firmName: 'Marrow Talent', liveSeats: 3 }).ok).toBe(false)
  })
  it('a confirmer with no seat at the invoiced firm may confirm', () => {
    expect(outsideConfirmer({ firmName: 'Marrow Talent', liveSeats: 0 })).toEqual({ ok: true })
  })
})
