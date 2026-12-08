/**
 * Every field the order route reads off the contract screen's form, in one
 * list, so the screen and the route cannot drift apart (CLAUDE.md, "every
 * question a route asks, its screen has a field for").
 */
export const ORDER_FORM_FIELDS = [
  'workOrderId', 'number', 'sellerNumber', 'amount', 'startDate', 'endDate',
  'billFrequency', 'paymentTerms', 'termsDifferReason',
] as const
