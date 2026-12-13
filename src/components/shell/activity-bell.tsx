'use client'

import Link from 'next/link'
import { owedBadge } from '@/lib/owed-count'
import { ASK_ETYME_HREF } from '@/lib/nav-table'

/** The one Activity surface (decisions 159 and 213): the log, rows that need the person first. */
export const ACTIVITY_HREF = '/dashboard/automation'

/**
 * Where the bell opens for this seat: the Activity log where the seat may
 * read it, else Ask Etyme, which holds the same rows that need the person.
 * A link the route would refuse is a link that lies.
 */
export function bellHref(_permissions?: readonly string[] | null): string {
  // Decision 213 fix pack: one destination for every seat. Until the one
  // Activity surface holds the owed rows first, the bell opens the decision
  // queue, where the counted things that need the person are.
  return ASK_ETYME_HREF
}

/**
 * What a screen reader hears on the bell. The lead's ruling (213 round 4,
 * from record 130: "the number on Ask Etyme is the decisions this seat
 * owes"): the bell opens Ask Etyme's decision queue, so it says that, not
 * "Activity". The past-events log stays under Settings.
 */
export function bellLabel(n: number | null): string {
  if (n == null || n <= 0) return 'Decisions, nothing needs you'
  return `Decisions, ${n} ${n === 1 ? 'needs' : 'need'} you`
}

/**
 * The bell in the top bar (decision 213): the count of rows that need the
 * person, opening the one Activity surface. Notices that sat inline above
 * a page's table live behind it. The Notifications page stays deleted.
 */
export function ActivityBell({ owed, permissions }: { owed: number | null; permissions: readonly string[] | null | undefined }) {
  const badge = owedBadge(owed)
  return (
    <Link
      href={bellHref(permissions) as any}
      data-activity-bell=""
      aria-label={bellLabel(owed)}
      title="Decisions that need you"
      className="relative flex h-9 w-9 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-nav text-etyme-muted hover:bg-etyme-sunk/70 hover:text-etyme-ink"
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
        <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
      </svg>
      {badge && (
        <span aria-hidden="true" className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-pill bg-etyme-action text-white text-[11px] font-semibold leading-4 text-center tabular-nums">
          {badge}
        </span>
      )}
    </Link>
  )
}
