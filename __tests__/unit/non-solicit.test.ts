import { describe, it, expect } from 'vitest'
import { nonSolicitApplies, nonSolicitOpen, nonSolicitTerms, nameBeforeAccept } from '@/lib/non-solicit'

describe('the non-solicit on a hop across business layers (decision 215)', () => {
  it('fires on a hop up to a firm with no relationship with her, never inside one firm or where the firm holds her', () => {
    expect(nonSolicitApplies({ fromCompanyId: 'a', toCompanyId: 'b', receiverHoldsHer: false })).toBe(true)
    expect(nonSolicitApplies({ fromCompanyId: 'a', toCompanyId: 'b', receiverHoldsHer: true })).toBe(false)
    expect(nonSolicitApplies({ fromCompanyId: 'a', toCompanyId: 'a', receiverHoldsHer: false })).toBe(false)
  })

  it('is open until the receiving firm accepts', () => {
    expect(nonSolicitOpen({ nonSolicitRequired: true, nonSolicitAcceptedAt: null })).toBe(true)
    expect(nonSolicitOpen({ nonSolicitRequired: true, nonSolicitAcceptedAt: new Date() })).toBe(false)
    expect(nonSolicitOpen({ nonSolicitRequired: false, nonSolicitAcceptedAt: null })).toBe(false)
  })

  it('protects the firm that sent her, in plain words, and masks her name until accepted', () => {
    expect(nonSolicitTerms('Example Staffing')).toContain('except through Example Staffing')
    expect(nameBeforeAccept({ nonSolicitRequired: true, nonSolicitAcceptedAt: null }, 'Jo Doe', 'Example Staffing')).toBe('A consultant at Example Staffing')
    expect(nameBeforeAccept({ nonSolicitRequired: true, nonSolicitAcceptedAt: new Date() }, 'Jo Doe', 'Example Staffing')).toBe('Jo Doe')
  })
})
