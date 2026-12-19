/**
 * The orders one contract has run on, newest first (decision 213, item
 * "Contracts structure"; 188 and 210 on SO and PO versions).
 *
 * A sell contract is the parent of its sales orders, a buy contract of
 * its purchase orders. The current order is the one the line points at;
 * every other order the line billed or paid against is shown closed,
 * replaced by the current one, so the lineage reads on the contract page.
 *
 * A view only: it decides no money and writes nothing. Pure.
 */

export interface LineageOrderIn {
  id: string
  number: string
  status: string
  startDate: string
}

/** A ContractOrderLink row: when this contract was on the order, and what ended it. */
export interface LineageLinkIn {
  workOrderId: string
  fromDate: string
  toDate: string | null
  endedBy: string | null
}

export interface LineageRow {
  id: string
  number: string
  short: 'SO' | 'PO'
  startDate: string
  state: 'Current' | 'Closed'
  /** The number of the order that took over from this one on this contract. */
  replacedBy: string | null
  /** Why it was replaced, where the contract was moved on purpose. */
  endedBy: 'Rate change' | 'Terms change' | null
}

const ENDED_BY: Record<string, LineageRow['endedBy']> = { RATE: 'Rate change', TERMS: 'Terms change' }

const ENDED = new Set(['CLOSED', 'CANCELLED'])

export function orderLineage(args: {
  side: 'sell' | 'buy'
  currentId: string | null
  orders: readonly LineageOrderIn[]
  /** The contract's own record of its orders, where it was moved from one to the next. */
  links?: readonly LineageLinkIn[]
}): LineageRow[] {
  const short = args.side === 'sell' ? 'SO' : 'PO'
  const seen = new Map<string, LineageOrderIn>()
  for (const o of args.orders) if (!seen.has(o.id)) seen.set(o.id, o)
  const link = new Map<string, LineageLinkIn>()
  for (const l of args.links ?? []) link.set(l.workOrderId, l)
  // The day this contract started on the order: its own record where it has
  // one, the order's start otherwise.
  const from = (o: LineageOrderIn) => link.get(o.id)?.fromDate ?? o.startDate
  const current = args.currentId ? seen.get(args.currentId) ?? null : null
  const others = [...seen.values()]
    .filter((o) => o.id !== args.currentId)
    .sort((a, b) => from(b).localeCompare(from(a)))
  // In time order, oldest first: each order was replaced by the one after it.
  const inTime = [...others].reverse()
  if (current) inTime.push(current)
  const rows: LineageRow[] = []
  if (current) {
    rows.push({
      id: current.id, number: current.number, short, startDate: from(current),
      state: ENDED.has(current.status) ? 'Closed' : 'Current', replacedBy: null, endedBy: null,
    })
  }
  for (const o of others) {
    const next = inTime[inTime.indexOf(o) + 1] ?? current
    const ended = link.get(o.id)?.endedBy ?? null
    rows.push({
      id: o.id, number: o.number, short, startDate: from(o), state: 'Closed',
      replacedBy: next?.number ?? null, endedBy: ended ? ENDED_BY[ended] ?? null : null,
    })
  }
  return rows
}
