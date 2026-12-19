import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import * as terms from '@/lib/money/order-terms'
import * as form from '@/app/dashboard/contracts/order-form'

/**
 * Review of C1, the order on a contract (WBS C2, 2026-12-10). Each case
 * here failed before its fix.
 */

type NetDays = (raw: unknown) => { ok: true; days: number | null } | { ok: false; field: 'paymentTerms'; says: string }
const netDaysSaid = (terms as unknown as { netDaysSaid: NetDays }).netDaysSaid

describe('the net days on an order are a whole number of days from 0 to 180, as an agreement writes them', () => {
  it('net days left blank are not said, so the agreement answers', () => {
    expect(netDaysSaid(undefined)).toEqual({ ok: true, days: null })
    expect(netDaysSaid('')).toEqual({ ok: true, days: null })
    expect(netDaysSaid(null)).toEqual({ ok: true, days: null })
  })
  it('net 0, net 30 and net 180 are read as typed', () => {
    expect(netDaysSaid(0)).toEqual({ ok: true, days: 0 })
    expect(netDaysSaid('30')).toEqual({ ok: true, days: 30 })
    expect(netDaysSaid(180)).toEqual({ ok: true, days: 180 })
  })
  it('net days below zero are refused in a sentence naming the field, never saved', () => {
    const r = netDaysSaid(-30)
    expect(r.ok).toBe(false)
    expect(r).toMatchObject({ field: 'paymentTerms', says: 'Net days are a whole number of days, from 0 to 180.' })
  })
  it('net days with a fraction are refused, never dropped for the default', () => {
    expect(netDaysSaid(30.5).ok).toBe(false)
    expect(netDaysSaid('30.5').ok).toBe(false)
  })
  it('net days above 180 or not a number are refused', () => {
    expect(netDaysSaid(181).ok).toBe(false)
    expect(netDaysSaid('soon').ok).toBe(false)
  })
  it('the one order door reads net days through this reader', () => {
    const src = readFileSync(join(process.cwd(), 'src/app/api/purchase-orders/route.ts'), 'utf8')
    expect(src).toContain('netDaysSaid(body.paymentTerms)')
  })
})

type Drawn = (f: { side: 'sell' | 'buy'; form: 'order' | 'charge'; hasChoices: boolean; picking: boolean; oneTime: boolean }) => readonly string[]
type OnForm = (field: string | undefined, drawn: readonly string[]) => boolean
const fieldsDrawn = (form as unknown as { fieldsDrawn: Drawn }).fieldsDrawn
const saysOnForm = (form as unknown as { saysOnForm: OnForm }).saysOnForm

describe('every refusal the order route sends is read on the contract screen', () => {
  const newSell = { side: 'sell' as const, form: 'order' as const, hasChoices: false, picking: false, oneTime: false }

  it('a refusal naming no field is shown at the foot of the form', () => {
    expect(saysOnForm(undefined, fieldsDrawn(newSell))).toBe(true)
  })
  it('a refusal naming a field the form draws is shown under that field only', () => {
    expect(saysOnForm('number', fieldsDrawn(newSell))).toBe(false)
    expect(saysOnForm('paymentTerms', fieldsDrawn(newSell))).toBe(false)
  })
  it('a supplier told its customer raises the order reads that sentence, though the form has no customer field', () => {
    // POST /api/purchase-orders answers NOT_YOURS with field issuedById.
    expect(saysOnForm('issuedById', fieldsDrawn(newSell))).toBe(true)
    expect(saysOnForm('issuedToId', fieldsDrawn({ ...newSell, side: 'buy' }))).toBe(true)
  })
  it('a refusal naming the order picker is shown at the foot where no picker is drawn', () => {
    expect(saysOnForm('workOrderId', fieldsDrawn(newSell))).toBe(true)
    expect(saysOnForm('workOrderId', fieldsDrawn({ ...newSell, hasChoices: true, picking: true }))).toBe(false)
  })
  it('a form picking an order draws no number, so a refusal naming the number is shown at the foot', () => {
    expect(saysOnForm('number', fieldsDrawn({ ...newSell, hasChoices: true, picking: true }))).toBe(true)
  })
  it('our SO number is a field on a sell line only', () => {
    expect(fieldsDrawn(newSell)).toContain('sellerNumber')
    expect(fieldsDrawn({ ...newSell, side: 'buy' })).not.toContain('sellerNumber')
  })
  it('the charge fields are drawn on a one-time order and on the charge form, and nowhere else', () => {
    expect(fieldsDrawn(newSell)).not.toContain('chargeAmount')
    expect(fieldsDrawn({ ...newSell, oneTime: true })).toEqual(expect.arrayContaining(['chargeAmount', 'chargeOn', 'chargeDescription']))
    expect([...fieldsDrawn({ ...newSell, form: 'charge' })].sort()).toEqual(['chargeAmount', 'chargeDescription', 'chargeOn'])
  })
  it('every field the form may draw is a field the route reads', () => {
    const all = new Set<string>(form.ORDER_FORM_FIELDS)
    for (const side of ['sell', 'buy'] as const) for (const picking of [true, false]) for (const oneTime of [true, false]) {
      for (const f of fieldsDrawn({ side, form: 'order', hasChoices: true, picking, oneTime })) expect(all.has(f), f).toBe(true)
    }
  })
  it('the contract screen shows a refusal naming a field it does not draw through this one reader, on each of its three forms (order, charge, rate or terms change)', () => {
    const src = readFileSync(join(process.cwd(), 'src/app/dashboard/contracts/order-panel.tsx'), 'utf8')
    expect(src.match(/saysOnForm\(error\.field/g)?.length).toBe(3)
  })
})
