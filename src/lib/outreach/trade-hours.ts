/**
 * Trade hours (matrix L3.2.2.40). Pure.
 *
 * A campaign never sends during the reader's working day. Lead's decision
 * (2026-11-28; Pax may overrule): trade hours are a per-tenant setting
 * (start, end, time zone), UNSET by default. While unset, a campaign may be
 * approved and is marked "waits for trade hours to be set"; nothing sends
 * anyway because the sales gate is shut.
 *
 * No column holds the setting yet, so every firm reads as unset. The
 * architect adds the column; until then this reader is the one door.
 */
import { clockFor } from '@/lib/when'

export interface TradeHours { start: string; end: string; timeZone: string }

export const TRADE_HOURS_UNSET_SAYS = 'Waits for trade hours to be set.'

/** The firm's trade hours. Null for every firm until the setting has a column. */
export const tradeHoursOf = (_companyId: string): TradeHours | null => null

const minutes = (hhmm: string): number | null => {
  const m = /^(\d{2}):(\d{2})$/.exec(hhmm)
  if (!m) return null
  const h = Number(m[1]); const mm = Number(m[2])
  return h < 24 && mm < 60 ? h * 60 + mm : null
}

/** The clock time in a zone, in minutes after midnight, read through the one clock (lib/when). */
function clockIn(timeZone: string, now: Date): number | null {
  const m = clockFor(now, timeZone)?.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i)
  if (!m) return null
  const h = (Number(m[1]) % 12) + (m[3].toUpperCase() === 'PM' ? 12 : 0)
  return h * 60 + Number(m[2])
}

/** Whether a campaign may send now: never while unset, never inside trade hours, never on a setting that does not read. */
export function outsideTradeHours(th: TradeHours | null, now: Date): boolean {
  if (!th) return false
  const s = minutes(th.start); const e = minutes(th.end); const c = clockIn(th.timeZone, now)
  if (s === null || e === null || c === null || s === e) return false
  const inside = s < e ? c >= s && c < e : c >= s || c < e
  return !inside
}
