/**
 * The order a contract hangs on, and the "+ Add" that puts one there.
 *
 * Decision 191 (Sharath, 2026-12-08), read with 188: the sales order on the
 * sell contract holds the customer's agreed rates and bill plan; our
 * purchase order on the buy contract holds the vendor's rates and pay
 * terms. Invoices draw from the sell side, vendor payments from the buy
 * side, and neither side reads the other.
 *
 * So each line has its own slot, on its own side:
 *
 *   - a sell line's order is raised by its customer to this firm, and this
 *     firm reads it as its sales order (SO);
 *   - a buy line's order is raised by this firm to the supplier it pays,
 *     and this firm reads it as its purchase order (PO);
 *   - a buy line that employs the person (W2, 1099) has no order at all:
 *     payroll or her own invoice pays it.
 *
 * The names come from `lib/order-naming`, so the slot reads in the same
 * words as the chip on the row. No database in here.
 */
import { orderNoun, type OrderNoun } from '@/lib/order-naming'
import { canAttachPoToBuyContract } from '@/lib/purchase-order'
import { termsFor, type OrderHeader, type OrderTerms } from '@/lib/money/order-terms'

export interface ContractForOrder {
  side: 'sell' | 'buy'
  /** The firm holding the line: the seller on a sell line, the payer on a buy line. */
  companyId: string
  /** Sell: the customer the line bills. */
  clientCompanyId?: string | null
  /** Buy: the supplier the line pays; null where the firm employs the person. */
  vendorCompanyId?: string | null
  /** Buy: how the person is engaged. */
  contractType?: string | null
  workOrderId: string | null
  personName?: string | null
  counterpartyName?: string | null
}

export type OrderSlot =
  | {
      offered: true
      side: 'sell' | 'buy'
      noun: OrderNoun
      /** The words on the "+ Add" icon, shown on hover. */
      addLabel: string
      /** Who raises the order and who receives it. */
      issuedById: string
      issuedToId: string
    }
  | { offered: false; says: string }

/** What "+ Add" offers on this contract, or the sentence for why nothing is. */
export function orderSlotFor(c: ContractForOrder): OrderSlot {
  if (c.workOrderId) {
    return { offered: false, says: 'This line is already on an order.' }
  }
  if (c.side === 'sell') {
    if (!c.clientCompanyId) {
      return { offered: false, says: 'This line names no customer, so there is nobody to give it a sales order.' }
    }
    const noun = orderNoun('SELLER')
    return {
      offered: true, side: 'sell', noun, addLabel: `Add ${noun.noun}`,
      issuedById: c.clientCompanyId, issuedToId: c.companyId,
    }
  }
  const po = canAttachPoToBuyContract({ vendorCompanyId: c.vendorCompanyId ?? null, contractType: String(c.contractType ?? 'W2') })
  if (!po.allowed || !c.vendorCompanyId) {
    const who = c.personName?.trim() ? `${c.personName.trim()} is` : 'This person is'
    return {
      offered: false,
      says: `${who} paid by payroll or on their own invoice on this line, so it takes no purchase order.`,
    }
  }
  const noun = orderNoun('BUYER')
  return {
    offered: true, side: 'buy', noun, addLabel: `Add ${noun.noun}`,
    issuedById: c.companyId, issuedToId: c.vendorCompanyId,
  }
}

/**
 * The terms a line runs on, read from its own order only.
 *
 * A sell line is billed on its sales order and a buy line is paid on its
 * purchase order. The other side's order is never passed in, so it can
 * never decide: the caller hands this the line with its own header and
 * nothing else.
 */
export function ownSideTerms(
  side: 'sell' | 'buy',
  line: { workOrder: OrderHeader | null } & Record<string, unknown>
): OrderTerms {
  return termsFor(side === 'sell' ? 'SELL' : 'BUY', line as Parameters<typeof termsFor>[1])
}

/**
 * The columns a line's own copy of the terms is corrected to when it joins
 * an order, so the line and its paper read the same. Dates are never
 * touched: an order is not a person.
 */
export function lineCopyOfTerms(side: 'sell' | 'buy', t: OrderTerms): Record<string, string | number> {
  if (side === 'sell') {
    return {
      billFrequency: t.frequency,
      billAnchor: t.anchor,
      billStraddle: t.straddle,
      ...(t.paymentTermsDays !== null ? { paymentTerms: t.paymentTermsDays } : {}),
    }
  }
  return { payFrequency: t.frequency, payAnchor: t.anchor, payStraddle: t.straddle }
}

const RHYTHM_WORDS: Record<string, string> = {
  WEEKLY: 'Weekly', BIWEEKLY: 'Every other week', SEMIMONTHLY: 'Twice a month', MONTHLY: 'Monthly', CUSTOM: 'Custom dates',
}

/** The badges for the plan on a line's order: "Monthly", "Net 30". */
export function planBadges(t: OrderTerms): string[] {
  return [
    RHYTHM_WORDS[t.frequency] ?? t.frequency,
    t.paymentTermsDays !== null ? `Net ${t.paymentTermsDays}` : 'Net days not set',
  ]
}
