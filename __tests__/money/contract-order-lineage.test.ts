import { describe, it, expect } from 'vitest'
import { orderLineage } from '@/lib/money/contract-order-lineage'
import { ordersStance, ordersWords } from '@/lib/money/po-words'

const o = (id: string, number: string, status: string, startDate: string) => ({ id, number, status, startDate })

describe('a contract opens to its own orders, with the lineage visible (decision 213)', () => {
  it('a sell contract lists its sales orders, the current one first', () => {
    const rows = orderLineage({
      side: 'sell',
      currentId: 'so2',
      orders: [o('so1', 'SO-1', 'OPEN', '2026-01-01'), o('so2', 'SO-2', 'OPEN', '2026-06-01')],
    })
    expect(rows.map((r) => r.number)).toEqual(['SO-2', 'SO-1'])
    expect(rows[0].state).toBe('Current')
    expect(rows.every((r) => r.short === 'SO')).toBe(true)
  })

  it('an order the contract no longer runs on is shown closed, replaced by the current one', () => {
    const rows = orderLineage({
      side: 'buy',
      currentId: 'po2',
      orders: [o('po1', 'PO-1', 'OPEN', '2026-01-01'), o('po2', 'PO-2', 'OPEN', '2026-06-01')],
    })
    expect(rows[1]).toMatchObject({ number: 'PO-1', state: 'Closed', replacedBy: 'PO-2', short: 'PO' })
  })

  it('a current order its issuer closed reads closed, never current', () => {
    const rows = orderLineage({ side: 'sell', currentId: 'so1', orders: [o('so1', 'SO-1', 'CLOSED', '2026-01-01')] })
    expect(rows[0].state).toBe('Closed')
    expect(rows[0].replacedBy).toBeNull()
  })

  it('an order counted twice is listed once', () => {
    const rows = orderLineage({ side: 'sell', currentId: 'so1', orders: [o('so1', 'SO-1', 'OPEN', '2026-01-01'), o('so1', 'SO-1', 'OPEN', '2026-01-01')] })
    expect(rows).toHaveLength(1)
  })

  it('a contract with no order lists nothing', () => {
    expect(orderLineage({ side: 'buy', currentId: null, orders: [] })).toEqual([])
  })
})

describe('the orders page is a heading and a count, never a paragraph (decision 213)', () => {
  it('a firm that both buys and sells reads "All orders" and a count, and the two-kinds paragraph is gone', () => {
    const w = ordersWords(ordersStance({ kind: 'VENDOR', sides: ['BUYER', 'SELLER'] }), 2)
    expect(w.title).toBe('All orders')
    expect(w.subtitle).toBe('2 orders across your contracts')
    expect(`${w.title} ${w.subtitle}`).not.toMatch(/Two kinds on one list/)
  })

  it('every stance says its count in one line of at most twelve words', () => {
    for (const s of ['BUYER', 'SELLER', 'SOLO', 'BOTH'] as const) {
      const w = ordersWords(s, 1)
      expect(w.subtitle.split(/\s+/).length).toBeLessThanOrEqual(12)
      expect(w.subtitle).toMatch(/^1 /)
    }
  })
})

describe('the All orders list is a secondary filter and every order names its contract (decision 213)', () => {
  const { readFileSync } = require('fs') as typeof import('fs')
  const { join } = require('path') as typeof import('path')
  const page = readFileSync(join(__dirname, '..', '..', 'src/app/dashboard/purchase-orders/page.tsx'), 'utf8')
  const panel = readFileSync(join(__dirname, '..', '..', 'src/app/dashboard/contracts/order-panel.tsx'), 'utf8')
  const route = readFileSync(join(__dirname, '..', '..', 'src/app/api/contracts/[id]/order/route.ts'), 'utf8')

  it('every order on the list links to its parent contract', () => {
    expect(page).toContain("key: 'contract', label: 'Contract'")
    expect(page).toContain('/dashboard/contracts?side=')
  })

  it('the list filters by sales orders, purchase orders and closed, and starts on all', () => {
    expect(page).toContain("['SO', 'Sales orders'], ['PO', 'Purchase orders'], ['CLOSED', 'Closed']")
    expect(page).toContain("useState<OrderFilter>('ALL')")
  })

  it('the contract page lists the orders the contract has run on, through the one lineage reader', () => {
    expect(route).toContain('orderLineage(')
    expect(panel).toContain('on this contract')
  })
})
