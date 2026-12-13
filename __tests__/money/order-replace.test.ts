import { describe, it, expect } from 'vitest'
import { readReplaceAsk, lastDayBefore, oldOrderCloses } from '@/lib/money/order-replace'
import { orderLineage } from '@/lib/money/contract-order-lineage'

/**
 * A rate or terms change puts the contract on a new order under the same
 * contract, and the old one reads Closed (decision 213, item 3; Pax
 * 2026-12-13).
 */

const current = { short: 'PO' as const, number: 'PO-1', startDate: new Date('2026-01-01T00:00:00Z') }

describe('the ask to move a contract to a new order', () => {
  it('a rate change names the new rate, the day it starts and why', () => {
    const a = readReplaceAsk({ change: 'rate', rate: 9000, startDate: '2026-07-01', reason: 'Annual raise agreed' }, current)
    expect(a).toMatchObject({ ok: true, change: 'RATE', rateCents: 9000, reason: 'Annual raise agreed' })
  })

  it('a terms change keeps the rate, and is refused if a rate is given', () => {
    expect(readReplaceAsk({ change: 'TERMS', startDate: '2026-07-01', reason: 'Net 45 from July' }, current)).toMatchObject({ ok: true, change: 'TERMS', rateCents: null })
    expect(readReplaceAsk({ change: 'TERMS', rate: 9000, startDate: '2026-07-01', reason: 'Net 45 from July' }, current)).toMatchObject({ ok: false, field: 'rate' })
  })

  it('a rate change with no rate, no reason, or no start day is refused on that field', () => {
    expect(readReplaceAsk({ change: 'RATE', startDate: '2026-07-01', reason: 'Raise' }, current)).toMatchObject({ ok: false, field: 'rate' })
    expect(readReplaceAsk({ change: 'RATE', rate: 9000, startDate: '2026-07-01', reason: '' }, current)).toMatchObject({ ok: false, field: 'reason' })
    expect(readReplaceAsk({ change: 'RATE', rate: 9000, reason: 'Raise' }, current)).toMatchObject({ ok: false, field: 'startDate' })
    expect(readReplaceAsk({ rate: 9000, startDate: '2026-07-01', reason: 'Raise' }, current)).toMatchObject({ ok: false, field: 'change' })
  })

  it('the new order starts after the old one did', () => {
    const a = readReplaceAsk({ change: 'TERMS', startDate: '2026-01-01', reason: 'Net 45' }, current)
    expect(a).toMatchObject({ ok: false, field: 'startDate' })
    if (!a.ok) expect(a.says).toContain('PO PO-1')
  })

  it('the old order runs on this contract until the day before the new one starts', () => {
    expect(lastDayBefore(new Date('2026-07-01T00:00:00Z')).toISOString().slice(0, 10)).toBe('2026-06-30')
  })

  it('the old order closes only when no other contract is still on it (decision 47: one order, many contracts)', () => {
    expect(oldOrderCloses({ othersStillOn: 0, status: 'OPEN' })).toBe(true)
    expect(oldOrderCloses({ othersStillOn: 4, status: 'OPEN' })).toBe(false)
    expect(oldOrderCloses({ othersStillOn: 0, status: 'CANCELLED' })).toBe(false)
  })
})

describe('the contract keeps every order it was moved between', () => {
  const o = (id: string, number: string, status: string, startDate: string) => ({ id, number, status, startDate })

  it('an order replaced on a rate change reads Closed, replaced by the next one, with why', () => {
    const rows = orderLineage({
      side: 'sell',
      currentId: 'so3',
      orders: [o('so1', 'SO-1', 'CLOSED', '2026-01-01'), o('so2', 'SO-2', 'OPEN', '2026-03-01'), o('so3', 'SO-3', 'OPEN', '2026-07-01')],
      links: [
        { workOrderId: 'so1', fromDate: '2026-01-01', toDate: '2026-02-28', endedBy: 'TERMS' },
        { workOrderId: 'so2', fromDate: '2026-03-01', toDate: '2026-06-30', endedBy: 'RATE' },
        { workOrderId: 'so3', fromDate: '2026-07-01', toDate: null, endedBy: null },
      ],
    })
    expect(rows.map((r) => [r.number, r.state, r.replacedBy, r.endedBy])).toEqual([
      ['SO-3', 'Current', null, null],
      ['SO-2', 'Closed', 'SO-3', 'Rate change'],
      ['SO-1', 'Closed', 'SO-2', 'Terms change'],
    ])
  })

  it('the day on each row is the day this contract went on the order, not the order’s own start', () => {
    const rows = orderLineage({
      side: 'buy',
      currentId: 'po2',
      orders: [o('po1', 'PO-1', 'OPEN', '2025-06-01'), o('po2', 'PO-2', 'OPEN', '2026-05-01')],
      links: [{ workOrderId: 'po1', fromDate: '2026-01-15', toDate: '2026-06-30', endedBy: 'RATE' }, { workOrderId: 'po2', fromDate: '2026-07-01', toDate: null, endedBy: null }],
    })
    expect(rows.map((r) => r.startDate)).toEqual(['2026-07-01', '2026-01-15'])
  })
})
