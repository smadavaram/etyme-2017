import { describe, it, expect } from 'vitest'
import {
  addressMoved, isAnAddress, movedSays, primaryNeedsAnother, siteAddressLine,
  MOVED_BOX_SAYS, MOVED_NEEDS_A_NEW_ADDRESS, type SiteAddress,
} from '@/lib/site-rules'

/**
 * A site that moved (owner, 2026-12-13). A company's several addresses
 * are its branches, which are its sites, one primary. "Unless sometimes
 * company switches the address": then the site keeps its old address as a
 * past address and stays one site. These are the pure rules; the route
 * and the record are `__integration__/site-moved-keeps-the-old-address`.
 */

const dock: SiteAddress = { address: '100 Dock Road', city: 'Toledo', state: 'OH', postalCode: '43604', country: 'US' }

describe('whether an address reads differently', () => {
  it('the same five boxes are not a move', () => {
    expect(addressMoved(dock, { ...dock })).toBe(false)
  })
  it('a change of letter case or outer spaces is not a move', () => {
    expect(addressMoved(dock, { ...dock, address: '  100 dock road ', city: 'TOLEDO' })).toBe(false)
  })
  it('an empty box and a missing box read the same', () => {
    expect(addressMoved({ ...dock, state: null }, { ...dock, state: '' })).toBe(false)
  })
  it.each([
    ['street', { address: '7 Canal Street' }],
    ['city', { city: 'Dayton' }],
    ['state', { state: 'MI' }],
    ['ZIP', { postalCode: '45402' }],
    ['country', { country: 'CA' }],
  ])('a different %s is a move', (_box, change) => {
    expect(addressMoved(dock, { ...dock, ...change })).toBe(true)
  })
  it('an address typed where there was none reads differently', () => {
    expect(addressMoved({ address: null, city: null, state: null, postalCode: null, country: 'US' }, dock)).toBe(true)
  })
})

describe('what is worth keeping as a past address', () => {
  it('a street is', () => {
    expect(isAnAddress({ address: '100 Dock Road', city: null, state: null, postalCode: null, country: 'US' })).toBe(true)
  })
  it('a city alone is', () => {
    expect(isAnAddress({ address: null, city: 'Toledo', state: null, postalCode: null, country: 'US' })).toBe(true)
  })
  it('a country alone is not: nobody was anywhere', () => {
    expect(isAnAddress({ address: null, city: null, state: null, postalCode: null, country: 'US' })).toBe(false)
  })
  it('a state and a ZIP with no street or city are not', () => {
    expect(isAnAddress({ address: ' ', city: '', state: 'OH', postalCode: '43604', country: 'US' })).toBe(false)
  })
})

describe('the sentences a person reads', () => {
  it('the save says the site moved and names the old address', () => {
    expect(movedSays('North yard', siteAddressLine(dock, 'US')!)).toBe(
      'North yard moved. Its old address, 100 Dock Road, Toledo, OH 43604, is kept as a past address.'
    )
  })
  it('an old address abroad names its country', () => {
    expect(movedSays('Leeds office', siteAddressLine({ address: '4 Mill Lane', city: 'Leeds', state: null, postalCode: 'LS1 4DY', country: 'GB' }, 'US')!)).toContain('LS1 4DY, GB')
  })
  it('the tick says what it does in one plain sentence', () => {
    expect(MOVED_BOX_SAYS).toBe('This site moved here. Keep the old address as a past address.')
  })
  it('a move with no new address is refused in a sentence that says what to do', () => {
    expect(MOVED_NEEDS_A_NEW_ADDRESS).toBe('A move needs a new address. Change the address, then save.')
  })
  it('unmarking the primary site is refused by name, with the way to do it', () => {
    expect(primaryNeedsAnother('Lakewood office')).toBe(
      'Lakewood office is your primary site. Make another site primary instead, so a new job always has a site to open at.'
    )
  })
  it('no sentence says "desk" or "program office"', () => {
    for (const says of [MOVED_BOX_SAYS, MOVED_NEEDS_A_NEW_ADDRESS, movedSays('A', 'B'), primaryNeedsAnother('A')]) {
      expect(says).not.toMatch(/desk|program office/i)
    }
  })
})
