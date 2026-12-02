import { describe, it, expect } from 'vitest'
import {
  chainPositionsOf, chainCounts, carriedCustomerType, supplierDirectionRefused, maySetFirmClass, readCustomerType,
  CHAIN_WORDS, COMPANIES_COUNT_SAYS, POSITIONS_COUNT_SAYS,
} from '@/lib/counterparty/chain'
import { TWIN_ACTS } from '@/lib/autonomy'
import { PERFORMERS } from '@/lib/twin/performers'
import { PARTY_GAP_ACT, partyGapCardRationale } from '@/lib/twin/party-gap-card'
import { tierIn, DEFAULT_CONTRACT } from '@/lib/twin/role-contract'

/**
 * Record 147, Sharath's Dec 1 taxonomy ruling (D-006): one chain-position
 * field replaces "To you" and the Kind column on screen. Made-up firms only.
 */

describe('the move to one chain-position field, with nothing deleted', () => {
  it('a customer nobody has typed reads "Customer, type not set", and is never read as an End Client', () => {
    expect(chainPositionsOf({ positions: ['CUSTOMER'], customerType: null, kind: 'CLIENT' })).toEqual(['CUSTOMER_TYPE_NOT_SET'])
    expect(chainPositionsOf({ positions: ['CUSTOMER'], customerType: null, kind: 'VENDOR' })).toEqual(['CUSTOMER_TYPE_NOT_SET'])
    expect(carriedCustomerType('CLIENT')).toBeNull()
    expect(CHAIN_WORDS.CUSTOMER_TYPE_NOT_SET).toBe('Customer, type not set')
  })

  it('a customer whose old Kind is MSP reads MSP, and one whose old Kind is GSI reads SI', () => {
    expect(chainPositionsOf({ positions: ['CUSTOMER'], customerType: null, kind: 'MSP' })).toEqual(['MSP'])
    expect(chainPositionsOf({ positions: ['CUSTOMER'], customerType: null, kind: 'GSI' })).toEqual(['SI'])
  })

  it('a supplier stays a supplier, whatever its old Kind', () => {
    for (const kind of ['VENDOR', 'CLIENT', 'MSP', 'GSI', 'CONSULTANT_CORP', 'UNCLASSIFIED']) {
      expect(chainPositionsOf({ positions: ['SUPPLIER'], customerType: null, kind })).toEqual(['SUPPLIER'])
    }
  })

  it('a register row of Prime reads Prime Vendor, and a row of MSP reads MSP', () => {
    expect(chainPositionsOf({ positions: ['PRIME'], customerType: null, kind: 'VENDOR' }).map((p) => CHAIN_WORDS[p])).toEqual(['Prime Vendor'])
    expect(chainPositionsOf({ positions: ['MSP'], customerType: null, kind: 'MSP' })).toEqual(['MSP'])
    // A customer row beside a Prime row is not said twice as "type not set".
    expect(chainPositionsOf({ positions: ['CUSTOMER', 'PRIME'], customerType: null, kind: 'VENDOR' })).toEqual(['PRIME'])
  })

  it('a customer type a person picked wins over the one carried from the old Kind', () => {
    expect(chainPositionsOf({ positions: ['CUSTOMER'], customerType: 'END_CLIENT', kind: 'GSI' })).toEqual(['END_CLIENT'])
    expect(readCustomerType('VENDOR')).toBeNull()
    expect(readCustomerType('SI')).toBe('SI')
  })
})

describe('counting companies and positions apart', () => {
  it('a company that is both an SI and a supplier holds two positions', () => {
    expect(chainPositionsOf({ positions: ['CUSTOMER', 'SUPPLIER'], customerType: 'SI', kind: 'GSI' })).toEqual(['SI', 'SUPPLIER'])
  })

  it('the tiles count each company once and each position apart, so a company holding two positions is one company and two positions', () => {
    const rows = [
      { chain: ['SI', 'SUPPLIER'] as const },
      { chain: ['END_CLIENT'] as const },
      { chain: ['SUPPLIER'] as const },
      { chain: [] as const },
    ]
    const c = chainCounts(rows as any)
    expect(c.companies).toBe(4)
    expect(c.positions).toBe(4)
    expect(c.by.SUPPLIER).toBe(2)
    expect(c.by.SI).toBe(1)
    expect(c.holdingSeveral).toBe(1)
    expect(COMPANIES_COUNT_SAYS).toBe('each company counted once')
    expect(POSITIONS_COUNT_SAYS).toBe('a company with two positions counts twice')
  })
})

describe('End client only', () => {
  it('a company marked End client only is refused the Supplier direction in one sentence that names the Owner', () => {
    expect(supplierDirectionRefused('END_CLIENT_ONLY', 'Larkspur Freight')).toBe(
      'Larkspur Freight is marked End client only on your record, so it cannot be your supplier. Your Owner can change that on its page.',
    )
    expect(supplierDirectionRefused(null, 'Larkspur Freight')).toBeNull()
  })

  it('only an Owner may mark a company End client only', () => {
    expect(maySetFirmClass({ isOwner: true, companyName: 'Quillmoor Staffing' })).toEqual({ ok: true })
    expect(maySetFirmClass({ isOwner: false, companyName: 'Quillmoor Staffing' })).toEqual({
      ok: false, says: 'Only an Owner of Quillmoor Staffing marks a company End client only. Ask your Owner.',
    })
  })
})

describe('a gap marked done raises a card', () => {
  it('the card a completed gap raises is a question in the one approval route, with a yes that only notes it', () => {
    expect(TWIN_ACTS[PARTY_GAP_ACT]).toBeDefined()
    expect(TWIN_ACTS[PARTY_GAP_ACT].money).toBe(false)
    expect(TWIN_ACTS[PARTY_GAP_ACT].external).toBe(false)
    expect(PERFORMERS[PARTY_GAP_ACT]).toEqual({})
    expect(tierIn(DEFAULT_CONTRACT, PARTY_GAP_ACT)).toBe('NEEDS_APPROVAL')
  })

  it('the card says in twelve words or fewer what it asks, and says who closed which gap for whom', () => {
    expect(TWIN_ACTS[PARTY_GAP_ACT].says.split(/\s+/).length).toBeLessThanOrEqual(12)
    expect(partyGapCardRationale({ byName: 'Rowan Pike', gap: 'Signed rate card', partyName: 'Larkspur Freight' }))
      .toBe('Rowan Pike marked “Signed rate card” done for Larkspur Freight.')
  })
})
