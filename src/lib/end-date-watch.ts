/**
 * The end-date watch: when a placement is about to end, ask both sides
 * and line up what comes next.
 *
 * Whole-app item 517. The nightly rolloff scan opened a watch 56 days out
 * for every placement and told only the supplier. Two things were wrong
 * with that.
 *
 * **The window is the contract's, not ours.** A master agreement with 30
 * days' notice and one with 90 are not the same deadline. The client has
 * to decide before notice falls due, so the watch opens two weeks before
 * that: notice plus 14 days ahead of the last day. Where no notice period
 * is on the agreement, the old 56 days still stand.
 *
 * **Both sides are asked, not just told.** The client's hiring manager
 * owns the work (Sharath's staffing mirror, Dec 17): extend, backfill, or
 * let it end is theirs to say, so the named approver is asked first. The
 * person is asked whether to be put forward for what's next, because
 * nobody goes in a shop window without their yes. The supplier gets the
 * rematch: its own open roles that could take them next, read by the
 * same skills rule the bench filter uses, with no model call.
 *
 * A team line on a project the client never sees stays hidden: the client
 * is asked about the line, never told who is on it.
 */

import { skillHits } from '@/lib/bench-filter'

/** Where the agreement names no notice period. */
export const DEFAULT_WATCH_DAYS = 56
/** Time the client gets to decide before notice falls due. */
export const DECIDE_BEFORE_NOTICE_DAYS = 14
/** How many next roles the supplier is shown. */
export const REMATCH_SHOWN = 5

const DAY = 24 * 60 * 60 * 1000

/** Days ahead of the last day the watch opens. */
export function watchDays(noticeDays: number | null | undefined): number {
  if (!noticeDays || noticeDays <= 0) return DEFAULT_WATCH_DAYS
  return noticeDays + DECIDE_BEFORE_NOTICE_DAYS
}

/** True from the day the watch opens until the last day. */
export function watchOpen(endDate: Date, noticeDays: number | null | undefined, now: Date): boolean {
  if (endDate.getTime() < now.getTime()) return false
  return endDate.getTime() - now.getTime() <= watchDays(noticeDays) * DAY
}

/** The day notice falls due, or null where the agreement names none. */
export function noticeDueOn(endDate: Date, noticeDays: number | null | undefined): Date | null {
  if (!noticeDays || noticeDays <= 0) return null
  return new Date(endDate.getTime() - noticeDays * DAY)
}

const day = (d: Date) => d.toISOString().slice(0, 10)

/** What the client's hiring manager is asked. */
export function clientAskSays(f: { personName: string | null; supplierName: string; endDate: Date; noticeDays: number | null }): { title: string; body: string } {
  const who = f.personName ?? `The team ${f.supplierName} runs for you`
  const due = noticeDueOn(f.endDate, f.noticeDays)
  return {
    title: `Ending ${day(f.endDate)}: extend, backfill or let it end?`,
    body:
      `${who} finishes on ${day(f.endDate)}. ` +
      (due ? `Notice is due by ${day(due)}, so please decide before then. ` : '') +
      'You can extend, raise a job request to backfill, or let it end.',
  }
}

/** What the person is asked. Their yes is what lets anyone put them forward. */
export function personAskSays(f: { clientName: string; endDate: Date }): { title: string; body: string } {
  return {
    title: `Your work at ${f.clientName} ends ${day(f.endDate)}`,
    body:
      `Your current placement ends on ${day(f.endDate)}. Would you like to be put forward for your next role ` +
      'before then? Nothing is sent anywhere until you say yes.',
  }
}

export interface OpenRole { id: string; title: string; skills: string[] }

/** The supplier's own open roles that could take this person next, best first. */
export function rematch(theirSkills: string[], roles: OpenRole[], shown = REMATCH_SHOWN): OpenRole[] {
  if (theirSkills.length === 0) return []
  return roles
    .map((r) => ({ r, hits: r.skills.length === 0 ? 0 : skillHits(r.skills, theirSkills) }))
    .filter((x) => x.hits > 0)
    // The share of the role's skills they cover, then the count, then the name.
    .sort((a, b) => b.hits / b.r.skills.length - a.hits / a.r.skills.length || b.hits - a.hits || a.r.title.localeCompare(b.r.title))
    .slice(0, shown)
    .map((x) => x.r)
}

/** The supplier's line, with the rematch in it. */
export function supplierSays(f: { personName: string; clientName: string; daysLeft: number; next: OpenRole[] }): string {
  const base = `${f.personName}'s contract at ${f.clientName} ends in ${f.daysLeft} days. The client and ${f.personName} have both been asked.`
  if (f.next.length === 0) return `${base} None of your open roles fits their skills yet.`
  return `${base} Open roles that could take them next: ${f.next.map((r) => r.title).join(', ')}.`
}
