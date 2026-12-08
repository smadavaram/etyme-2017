import { describe, it, expect } from 'vitest'
import { liveWaivers, awaitsSecond, type StoredWaiver } from '@/lib/money/keyed-lines'
import { keyedPayGate } from '@/lib/money/keyed-receipt'
import { receiptDoors } from '@/lib/money/receipt-screen'

const at = new Date('2026-12-08T12:00:00Z')
const w = (code: string, second?: StoredWaiver['second']): StoredWaiver => ({
  code, reason: 'Order being topped up', byName: 'Ana', at, totalCentsAtOverride: 472000, ...(second ? { second } : {}),
})

describe('an over-bill exception needs a second approver', () => {
  it('an exception over the order balance does not count until a second person agrees', () => {
    const r = liveWaivers([w('PO_BALANCE', { byId: 'ana', secondById: null })], 472000, 'USD')
    expect(r.live).toHaveLength(0)
    expect(r.awaitingSecond).toContain('second person, not Ana')
  })

  it('an exception for more hours than were accepted does not count until a second person agrees', () => {
    expect(liveWaivers([w('QUANTITY', { byId: 'ana', secondById: null })], 472000, 'USD').live).toHaveLength(0)
  })

  it('the person who recorded the exception cannot be its second approver', () => {
    expect(awaitsSecond(w('PO_BALANCE', { byId: 'ana', secondById: 'ana' }))).toBe(true)
    expect(liveWaivers([w('PO_BALANCE', { byId: 'ana', secondById: 'ana' })], 472000, 'USD').live).toHaveLength(0)
  })

  it('an over-bill exception counts once a different person agrees to it', () => {
    const r = liveWaivers([w('PO_BALANCE', { byId: 'ana', secondById: 'raj' })], 472000, 'USD')
    expect(r.live.map((x) => x.code)).toEqual(['PO_BALANCE'])
    expect(r.awaitingSecond).toBeNull()
  })

  it('an exception that bills no more than stands behind it needs no second approver', () => {
    expect(liveWaivers([w('PERIOD', { byId: 'ana', secondById: null })], 472000, 'USD').live).toHaveLength(1)
  })

  it('a seconded exception no longer covers the receipt once its total changes', () => {
    const r = liveWaivers([w('PO_BALANCE', { byId: 'ana', secondById: 'raj' })], 500000, 'USD')
    expect(r.live).toHaveLength(0)
    expect(r.voided).not.toBeNull()
  })

  it("a supplier's platform invoice exception, which keeps no second approver yet, is read as before only because the reader says NOT_KEPT (M4 does not hold there yet)", () => {
    expect(liveWaivers([{ ...w('PO_BALANCE'), second: 'NOT_KEPT' as const }], 472000, 'USD').live).toHaveLength(1)
  })
})

describe('the second-approver rule fails closed, and every reader says the same', () => {
  it('an over-bill exception read with nothing known about its second approver waits, rather than counting on one person', () => {
    expect(awaitsSecond(w('PO_BALANCE'))).toBe(true)
    expect(liveWaivers([w('QUANTITY')], 472000, 'USD').live).toHaveLength(0)
  })

  it('only a store that keeps no second approver opts out, by saying so', () => {
    expect(awaitsSecond({ ...w('PO_BALANCE'), second: 'NOT_KEPT' })).toBe(false)
  })

  it('the pay refusal on an unseconded exception names the second approver and warns that recording it again starts over', () => {
    const gate = keyedPayGate(
      { number: 'INV-7', status: 'RECEIVED', totalCents: 472000, paidCents: 0, currency: 'USD' },
      'Brightline',
      {
        hard: null,
        match: { matched: false, checks: [{ code: 'PO_BALANCE', outcome: 'FAIL', reason: 'The order has $4,000.00 left.' }] } as never,
        awaitingSecond: 'The exception Ana recorded bills more than stands behind this receipt. It counts once a second person, not Ana, agrees to it.',
      },
    )
    expect(gate.ok).toBe(false)
    expect((gate as { says: string }).says).toContain('second person, not Ana')
    expect((gate as { says: string }).says).toContain('Recording it again would start over')
    expect((gate as { says: string }).says).not.toContain('Record an exception with a reason')
  })

  it('the Payables screen draws an unseconded exception as waiting for a second person, not as standing', () => {
    const doors = receiptDoors(
      {
        number: 'INV-7', vendorName: 'Brightline', status: 'DISPUTED', currency: 'USD', totalCents: 472000, paidCents: 0,
        paymentCount: 0, inRun: null, hard: null,
        checks: [{ code: 'PO_BALANCE', outcome: 'FAIL', reason: 'The order has $4,000.00 left.' }] as never,
        waivers: [w('PO_BALANCE', { byId: 'ana', secondById: null })],
      },
      { mayWaive: true, waiveSays: null, mayPay: true, paySays: null, mayRecord: true, recordSays: null },
      { ok: false, says: 'refused' },
    )
    expect(doors.waivers[0]).toMatchObject({ live: false, awaitingSecond: true })
    expect(doors.waivers[0].says).toContain('It counts once a second person, not Ana, agrees to it.')
  })
})
