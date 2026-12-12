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

export interface LineageRow {
  id: string
  number: string
  short: 'SO' | 'PO'
  startDate: string
  state: 'Current' | 'Closed'
  /** The current order's number, on an order it replaced. */
  replacedBy: string | null
}

const ENDED = new Set(['CLOSED', 'CANCELLED'])

export function orderLineage(args: {
  side: 'sell' | 'buy'
  currentId: string | null
  orders: readonly LineageOrderIn[]
}): LineageRow[] {
  const short = args.side === 'sell' ? 'SO' : 'PO'
  const seen = new Map<string, LineageOrderIn>()
  for (const o of args.orders) if (!seen.has(o.id)) seen.set(o.id, o)
  const current = args.currentId ? seen.get(args.currentId) ?? null : null
  const others = [...seen.values()]
    .filter((o) => o.id !== args.currentId)
    .sort((a, b) => b.startDate.localeCompare(a.startDate))
  const rows: LineageRow[] = []
  if (current) {
    rows.push({
      id: current.id, number: current.number, short, startDate: current.startDate,
      state: ENDED.has(current.status) ? 'Closed' : 'Current', replacedBy: null,
    })
  }
  for (const o of others) {
    rows.push({ id: o.id, number: o.number, short, startDate: o.startDate, state: 'Closed', replacedBy: current?.number ?? null })
  }
  return rows
}
