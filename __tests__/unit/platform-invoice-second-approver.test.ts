import { describe, it, expect } from 'vitest'
import { liveWaivers, waiverFromInvoiceOverride } from '@/lib/money/keyed-lines'
import { matchRefusal } from '@/lib/invoice-match'

/** M4 on a bill sent through Etyme: the same second-approver rule as a typed receipt. */
const at = new Date('2026-12-10T12:00:00Z')
const row = (code: string, secondById: string | null) => ({
  code, reason: 'Order being topped up', byId: 'ana', by: { name: 'Ana' }, createdAt: at,
  invoiceTotalCentsAtOverride: 472000, secondById, secondBy: secondById ? { name: 'Raj' } : null,
})

describe('an over-bill exception on a bill sent through Etyme needs a second approver', () => {
  it('an exception over the order balance on a bill sent through Etyme does not count until a second person agrees', () => {
    const r = liveWaivers([waiverFromInvoiceOverride(row('PO_BALANCE', null))], 472000, 'USD', 'invoice')
    expect(r.live).toHaveLength(0)
    expect(r.awaitingSecond).toContain('second person, not Ana')
  })

  it('an exception for more hours than were accepted on a bill sent through Etyme does not count until a second person agrees', () => {
    expect(liveWaivers([waiverFromInvoiceOverride(row('QUANTITY', null))], 472000, 'USD', 'invoice').live).toHaveLength(0)
  })

  it('the person who waived it agreeing to it as well does not count', () => {
    expect(liveWaivers([waiverFromInvoiceOverride(row('QUANTITY', 'ana'))], 472000, 'USD', 'invoice').live).toHaveLength(0)
  })

  it('it counts once a different person agrees to it', () => {
    expect(liveWaivers([waiverFromInvoiceOverride(row('PO_BALANCE', 'raj'))], 472000, 'USD', 'invoice').live.map((x) => x.code)).toEqual(['PO_BALANCE'])
  })

  it('a waiver that bills no more than stands behind the bill needs no second approver', () => {
    expect(liveWaivers([waiverFromInvoiceOverride(row('PERIOD', null))], 472000, 'USD', 'invoice').live).toHaveLength(1)
  })

  it('the pay refusal on an unseconded exception says a second person must agree', () => {
    const r = matchRefusal('INV-9', { matched: false, summary: 'Hours over what was accepted', awaitingSecond: 'The exception Ana recorded bills more than stands behind this invoice. It counts once a second person, not Ana, agrees to it.' })
    expect(r && !r.ok && r.says).toMatch(/second person, not Ana/)
  })
})
