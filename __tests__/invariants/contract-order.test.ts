import { describe, it, expect } from 'vitest'
import { orderSlotFor, ownSideTerms, lineCopyOfTerms, planBadges } from '@/lib/money/contract-order'
import { mayPinBuyLine, mayPinToOrder } from '@/lib/money/order-first-line'

const US = 'firm-us'
const CUSTOMER = 'firm-customer'
const SUPPLIER = 'firm-supplier'

describe('the order on a contract, sales order on the sell side and purchase order on the buy side (decision 191)', () => {
  it('a sell contract with no order offers + Add sales order, raised by its customer to the firm', () => {
    const slot = orderSlotFor({ side: 'sell', companyId: US, clientCompanyId: CUSTOMER, workOrderId: null })
    expect(slot.offered).toBe(true)
    if (!slot.offered) return
    expect(slot.addLabel).toBe('Add sales order')
    expect(slot.noun.short).toBe('SO')
    expect(slot.issuedById).toBe(CUSTOMER)
    expect(slot.issuedToId).toBe(US)
  })

  it('a buy contract paying a supplier offers + Add purchase order, raised by the firm to that supplier', () => {
    const slot = orderSlotFor({ side: 'buy', companyId: US, vendorCompanyId: SUPPLIER, contractType: 'C2C', workOrderId: null })
    expect(slot.offered).toBe(true)
    if (!slot.offered) return
    expect(slot.addLabel).toBe('Add purchase order')
    expect(slot.noun.short).toBe('PO')
    expect(slot.issuedById).toBe(US)
    expect(slot.issuedToId).toBe(SUPPLIER)
  })

  it('a W2 buy contract offers no order and says payroll pays it', () => {
    const slot = orderSlotFor({ side: 'buy', companyId: US, vendorCompanyId: null, contractType: 'W2', workOrderId: null, personName: 'Priya Raman' })
    expect(slot.offered).toBe(false)
    if (slot.offered) return
    expect(slot.says).toBe('Priya Raman is paid by payroll or on their own invoice on this line, so it takes no purchase order.')
  })

  it('a W2 buy contract with a stale supplier on it still offers no purchase order', () => {
    const slot = orderSlotFor({ side: 'buy', companyId: US, vendorCompanyId: SUPPLIER, contractType: 'W2', workOrderId: null })
    expect(slot.offered).toBe(false)
  })

  it('a contract already on an order offers no second order', () => {
    expect(orderSlotFor({ side: 'sell', companyId: US, clientCompanyId: CUSTOMER, workOrderId: 'wo-1' }).offered).toBe(false)
    expect(orderSlotFor({ side: 'buy', companyId: US, vendorCompanyId: SUPPLIER, contractType: 'C2C', workOrderId: 'wo-2' }).offered).toBe(false)
  })

  it('invoices read the bill plan on the sales order, and the purchase order on the buy line cannot change it', () => {
    const so = { id: 'so', number: 'SO-1', billFrequency: 'WEEKLY', billAnchor: 'CALENDAR', billStraddle: 'SPLIT', paymentTerms: 45 }
    const po = { id: 'po', number: 'PO-1', billFrequency: 'MONTHLY', billAnchor: 'CALENDAR', billStraddle: 'SPLIT', paymentTerms: 15 }
    const sell = ownSideTerms('sell', { workOrder: so, billFrequency: 'MONTHLY', paymentTerms: 30 })
    const buy = ownSideTerms('buy', { workOrder: po, payFrequency: 'WEEKLY' })
    expect(sell.frequency).toBe('WEEKLY')
    expect(sell.paymentTermsDays).toBe(45)
    expect(sell.orderId).toBe('so')
    expect(buy.frequency).toBe('MONTHLY')
    expect(buy.paymentTermsDays).toBe(15)
    expect(buy.orderId).toBe('po')
  })

  it('a line joining an order takes the order’s plan onto its own copy, sell side as bill terms and buy side as pay terms', () => {
    const t = ownSideTerms('sell', { workOrder: { billFrequency: 'BIWEEKLY', billAnchor: 'CALENDAR', billStraddle: 'SPLIT', paymentTerms: 60 } })
    expect(lineCopyOfTerms('sell', t)).toEqual({ billFrequency: 'BIWEEKLY', billAnchor: 'CALENDAR', billStraddle: 'SPLIT', paymentTerms: 60 })
    expect(lineCopyOfTerms('buy', t)).toEqual({ payFrequency: 'BIWEEKLY', payAnchor: 'CALENDAR', payStraddle: 'SPLIT' })
  })

  it('the plan reads as two badges, the rhythm and the net days', () => {
    const t = ownSideTerms('sell', { workOrder: { billFrequency: 'MONTHLY', billAnchor: 'CALENDAR', billStraddle: 'SPLIT', paymentTerms: 30 } })
    expect(planBadges(t)).toEqual(['Monthly', 'Net 30'])
  })

  it('a buy line cannot go on the sales order its customer gave the firm', () => {
    const so = { id: 'so', number: 'SO-1', issuedById: CUSTOMER, issuedToId: US, status: 'OPEN' }
    const v = mayPinBuyLine(so, { buyerId: US, buyerName: 'Our firm', supplierId: SUPPLIER, supplierName: 'The supplier' })
    expect(v.ok).toBe(false)
    if (!v.ok) expect(v.says).toBe('SO-1 is not a purchase order Our firm raised, so a line it pays cannot go on it.')
  })

  it('a sell line cannot go on a purchase order the firm raised to its supplier', () => {
    const po = { id: 'po', number: 'PO-1', issuedById: US, issuedToId: SUPPLIER, status: 'OPEN' }
    const v = mayPinToOrder(po, { sellerId: US, sellerName: 'Our firm', buyerId: CUSTOMER, buyerName: 'The customer' })
    expect(v.ok).toBe(false)
    if (!v.ok) expect(v.says).toBe('PO-1 is not an order Our firm received, so a line of yours cannot go on it.')
  })
})

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { ORDER_FORM_FIELDS } from '@/app/dashboard/contracts/order-form'

describe('every question the order route asks, the contract screen has a field for', () => {
  const route = readFileSync(join(process.cwd(), 'src/app/api/contracts/[id]/order/route.ts'), 'utf8')
  const panel = readFileSync(join(process.cwd(), 'src/app/dashboard/contracts/order-panel.tsx'), 'utf8')
  for (const f of ORDER_FORM_FIELDS) {
    it(`the order route reads ${f} and the contract screen’s order form draws a field for it`, () => {
      expect(route).toContain(`body.${f}`)
      expect(panel).toContain(`set('${f}')`)
    })
  }

  it('the contract screen adds an order with a brand-kit icon whose label shows on hover, never a text button', () => {
    expect(panel).toContain('<IconAction icon="plus" label={read.add.label}')
  })
})
