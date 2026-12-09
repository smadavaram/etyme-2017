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
