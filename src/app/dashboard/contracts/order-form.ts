import type { TermsSaid } from '@/lib/money/order-terms'

/**
 * The terms the form says, held to the keys the one terms door compares
 * against the agreement (differencesFrom in order-terms): a renamed term
 * there fails the type check here.
 */
const TERMS_FIELDS = ['billFrequency', 'paymentTerms'] as const satisfies readonly (keyof TermsSaid)[]

/** The one-time charge's own fields: amount, the day it falls on, what it is for. */
export const CHARGE_FORM_FIELDS = ['chargeAmount', 'chargeOn', 'chargeDescription'] as const

/**
 * Every field the order route reads off the contract screen's form, in one
 * list, so the screen and the route cannot drift apart (CLAUDE.md, "every
 * question a route asks, its screen has a field for").
 */
export const ORDER_FORM_FIELDS = [
  'workOrderId', 'number', 'sellerNumber', 'amount', 'startDate', 'endDate',
  ...TERMS_FIELDS, 'termsDifferReason',
  // A one-time sales order's first charge, and a charge added to an order
  // the line is on (lib/money/one-time-charge).
  ...CHARGE_FORM_FIELDS,
] as const

/**
 * What the "rate or terms changed" form adds to an order's own fields
 * (POST /api/contracts/:id/order with replace; lib/money/order-replace).
 */
export const REPLACE_FORM_FIELDS = ['change', 'rate', 'reason'] as const

/** The fields the replace form draws, so a refusal naming one shows under it. */
export function replaceDrawn(side: 'sell' | 'buy', picking = false, hasChoices = false): readonly string[] {
  return [
    ...REPLACE_FORM_FIELDS, ...(hasChoices ? ['workOrderId'] : []), 'startDate',
    ...(picking ? [] : ['number', ...(side === 'sell' ? ['sellerNumber'] : []), 'amount', 'endDate', ...TERMS_FIELDS, 'termsDifferReason']),
  ]
}

/**
 * The fields a form on the order panel draws right now. The order form
 * draws the picker only where there is an order to pick, and the order's
 * own fields only while none is picked; the charge form draws the charge.
 */
export function fieldsDrawn(f: {
  side: 'sell' | 'buy'
  form: 'order' | 'charge'
  hasChoices: boolean
  picking: boolean
  oneTime: boolean
}): readonly (typeof ORDER_FORM_FIELDS)[number][] {
  if (f.form === 'charge') return CHARGE_FORM_FIELDS
  return [
    ...(f.hasChoices ? (['workOrderId'] as const) : []),
    ...(f.picking
      ? []
      : ([
          'number', ...(f.side === 'sell' ? (['sellerNumber'] as const) : []), 'amount', 'startDate', 'endDate',
          ...TERMS_FIELDS, ...(f.oneTime ? CHARGE_FORM_FIELDS : []), 'termsDifferReason',
        ] as const)),
  ]
}

/**
 * Whether a refusal is shown at the foot of the form. A refusal naming a
 * field the form draws is shown under that field. One naming no field, or
 * a field this form does not draw (the order door names the customer or
 * the supplier, which the line already decided), is shown at the foot, so
 * no refusal is ever silent (review of C1, 2026-12-10).
 */
export function saysOnForm(field: string | undefined, drawn: readonly string[]): boolean {
  return !field || !drawn.includes(field)
}
