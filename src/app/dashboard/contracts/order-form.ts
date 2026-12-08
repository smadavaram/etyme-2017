import type { TermsSaid } from '@/lib/money/order-terms'

/**
 * The terms the form says, held to the keys the one terms door compares
 * against the agreement (differencesFrom in order-terms): a renamed term
 * there fails the type check here.
 */
const TERMS_FIELDS = ['billFrequency', 'paymentTerms'] as const satisfies readonly (keyof TermsSaid)[]

/**
 * Every field the order route reads off the contract screen's form, in one
 * list, so the screen and the route cannot drift apart (CLAUDE.md, "every
 * question a route asks, its screen has a field for").
 */
export const ORDER_FORM_FIELDS = [
  'workOrderId', 'number', 'sellerNumber', 'amount', 'startDate', 'endDate',
  ...TERMS_FIELDS, 'termsDifferReason',
] as const
