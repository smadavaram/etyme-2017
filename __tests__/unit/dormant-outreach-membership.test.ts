import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { membershipRefusal } from '@/lib/outreach/membership'
import { ACTIONS } from '@/lib/autonomy'

const source = readFileSync('src/lib/agents/dormant-outreach.ts', 'utf8')
const walk = source.slice(source.indexOf('export async function walkOutreach'))

describe('a check-in to a company gone quiet stops when the company lost its place', () => {
  it('a supplier check-in to a company marked End client only is not sent, and the reason says so', () => {
    const r = membershipRefusal({ side: 'SUPPLIER', positions: ['SUPPLIER'], firmClass: 'END_CLIENT_ONLY', companyName: 'Corvane Packaging' })
    expect(r?.reason).toBe('END_CLIENT_ONLY')
  })

  it('a supplier check-in to a company that is no longer a supplier on the firm’s record is not sent', () => {
    expect(membershipRefusal({ side: 'SUPPLIER', positions: ['CUSTOMER'], firmClass: null, companyName: 'Corvane Packaging' })?.reason).toBe('NO_LONGER_SUPPLIER')
  })

  it('a customer check-in to a company that is no longer a customer on the firm’s record is not sent', () => {
    expect(membershipRefusal({ side: 'CUSTOMER', positions: [], firmClass: null, companyName: 'Corvane Packaging' })?.reason).toBe('NO_LONGER_CUSTOMER')
  })

  it('a company that still holds its place is written to as before', () => {
    expect(membershipRefusal({ side: 'CUSTOMER', positions: ['CUSTOMER'], firmClass: null, companyName: 'Corvane Packaging' })).toBeNull()
    expect(membershipRefusal({ side: 'SUPPLIER', positions: ['SUPPLIER'], firmClass: null, companyName: 'Corvane Packaging' })).toBeNull()
  })

  it('the check-in sender asks the firm’s own register and the End-client-only mark before the letter leaves', () => {
    const ask = walk.indexOf('membershipRefusal(')
    expect(ask).toBeGreaterThan(-1)
    expect(walk).toContain('positionsFor(companyId')
    expect(walk).toContain('firmClassOf(companyId')
    expect(ask).toBeLessThan(walk.indexOf('await send('))
  })

  it('a stopped check-in writes an automation log row with a plain reason and says it cannot be undone', () => {
    const stopRow = walk.slice(walk.indexOf('if (lost)'), walk.indexOf('if (lost)') + 900)
    expect(stopRow).toContain("action: 'CHECK_IN_NOT_SENT'")
    expect(stopRow).toMatch(/reason: 'A check-in goes only to a company that still holds the place/)
    expect(stopRow).toContain('reversible: false')
    expect(ACTIONS.CHECK_IN_NOT_SENT?.kind).toBe('ENFORCEMENT')
  })
})
