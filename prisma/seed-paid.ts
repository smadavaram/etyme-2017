/**
 * The demo seed's paid figure, read off a bill's final total (decision 216).
 *
 * The seed types each bill's total and paid, then rebuilds the total from
 * the bill's lines. The paid figure must follow the final total, or a bill
 * reads paid above what it asks for. Demo data only: no money rule here.
 */
export function paidAgainstFinalTotal(i: { status: string; typedPaid: number; finalTotal: number }): { paid: number; status: string } {
  if (i.status === 'PAID') return { paid: i.finalTotal, status: 'PAID' }
  if (i.status === 'PARTIALLY_PAID') {
    return i.typedPaid >= i.finalTotal ? { paid: i.finalTotal, status: 'PAID' } : { paid: i.typedPaid, status: 'PARTIALLY_PAID' }
  }
  return { paid: Math.min(i.typedPaid, i.finalTotal), status: i.status }
}
