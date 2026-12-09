/**
 * The payroll page's replies, read into the shape its sections draw.
 *
 * Walk D6 (2026-12-09): the payroll page crashed for the AP & Payroll seat
 * with "Cannot read properties of undefined (reading 'length')". Every
 * section read a list straight off its route's reply, so a reply that
 * left a list out (an older stored draft, a refusal shaped as data, a
 * route that answered before it had a period) took the whole page down.
 * A list that is not there is an empty list, and the section says so or
 * draws nothing. No figure is made up here: a missing amount stays
 * missing. Pure: no database, no React.
 */

export interface DraftRowView { person: string; hours: number; overtimeHours: number; grossPay: string; currency: string; held: string[] }
export interface DraftView { id: string; period: string; people: number; totalGross: string; rows: DraftRowView[] }

const list = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : [])

/** GET /api/payroll/drafts, read. Null where the reply carries no data. */
export function draftsFrom(body: any): { label: string; drafts: DraftView[] } | null {
  const d = body?.data
  if (!d) return null
  return {
    label: typeof d.label === 'string' ? d.label : '',
    drafts: list<any>(d.drafts).map((x) => ({
      ...x,
      rows: list<any>(x?.rows).map((r) => ({ ...r, held: list<string>(r?.held) })),
    })),
  }
}

export interface StubRowView { id: string; personId: string; name: string; buyContractId: string; currency: string; hours: number; grossCents: number; issuedAt: string; bonus?: { label: string; reason: string } | null }
export interface StubsView { period: { start: string; end: string; payOn: string } | null; periods: string[]; stubs: StubRowView[]; totals: Record<string, number> }

/** GET /api/payroll/stubs, read. Null where the reply carries no data. */
export function stubsFrom(body: any): StubsView | null {
  const d = body?.data
  if (!d) return null
  return {
    period: d.period ?? null,
    periods: list<string>(d.periods),
    stubs: list<StubRowView>(d.stubs),
    totals: d.totals && typeof d.totals === 'object' ? d.totals : {},
  }
}

/** GET /api/payroll's pay items, each with its weeks as a list. */
export function payItemsFrom<T extends { timesheets?: unknown }>(body: any): T[] {
  return list<any>(body?.data?.payItems).map((p) => ({ ...p, timesheets: list(p?.timesheets) })) as T[]
}
