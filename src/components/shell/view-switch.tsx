'use client'

/**
 * Ask Etyme | Dashboard — one switch at the top of the left column, in
 * both views (founder, 2026-11-08, "One app, two tabs"). On a phone it is
 * the first row under the header.
 *
 * It replaces the header's Ask Etyme link: the number this seat owes sits
 * on the Ask Etyme half, from the one read every mark shares
 * (`useOwedCount`), so the switch and the greeting cannot disagree.
 *
 * Each person's last tab is remembered on the device. The first time a
 * browser opens the app for a person (the sign-in and demo doors land in
 * Ask Etyme), a person whose first tab is Dashboard is taken there: their
 * last choice, or, before they have made one, Dashboard for a role that
 * clears a queue all day (`firstTabFor` in lib/nav-table).
 */

import Link from 'next/link'
import { useEffect } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { OwedBadge } from '@/components/shell/ask-etyme-mark'
import { owedLabel } from '@/lib/owed-count'
import { useSession } from '@/components/session-provider'
import { deskOf } from '@/components/shell/sidebar-props'
import { ASK_ETYME_HREF, firstTabFor, landsOnFirstTab, readTab, tabKey, viewOf, type ShellView } from '@/lib/nav-table'

const SEEN_KEY = 'etyme_tab_landed'

/**
 * Set by the first press on any link in the page, before the session has
 * answered. Read by the landing, so it never replaces a route the person
 * already chose (the dead first click, 2026-11-08).
 */
let pressedALink = false
if (typeof document !== 'undefined') {
  document.addEventListener('click', (e) => {
    const t = e.target as Element | null
    if (t && typeof t.closest === 'function' && t.closest('a[href]')) pressedALink = true
  }, { capture: true })
}

function stored(get: () => string | null): string | null {
  try { return get() } catch { return null }
}

const DOOR_MARK = 'etyme_door_landing'

/** Called by the sign-in door (/choose, /setup) as it opens: the next landing in this tab is the door's. */
export function markDoorLanding(): void {
  stored(() => { window.sessionStorage.setItem(DOOR_MARK, '1'); return null })
}

/** Whether the door marked this landing; the mark is cleared as it is read, so it counts once. */
function takeDoorMark(): boolean {
  const marked = stored(() => window.sessionStorage.getItem(DOOR_MARK)) === '1'
  stored(() => { window.sessionStorage.removeItem(DOOR_MARK); return null })
  return marked
}

/**
 * The two tabs. `dashboardHref` is the first link of the seat's own
 * Dashboard menu; `owed` the seat's number.
 */
export function ViewSwitch({
  dashboardHref,
  owed,
  roomy = false,
  className = '',
}: {
  dashboardHref: string
  owed: number | null
  /** A thumb-sized row, on a phone. */
  roomy?: boolean
  className?: string
}) {
  const view = viewOf(usePathname())
  const tab = (here: boolean) =>
    `flex-1 flex items-center justify-center gap-1.5 rounded-nav ${roomy ? 'h-9 text-[14px]' : 'h-8 text-[13px]'}
     transition-colors duration-fast
     ${here ? 'bg-etyme-raised text-etyme-ink font-medium shadow-lift' : 'text-etyme-muted hover:text-etyme-ink'}`
  return (
    <nav aria-label="Ask Etyme or Dashboard" data-view-switch className={`flex gap-1 p-1 rounded-nav bg-etyme-canvas ${className}`}>
      <Link
        href={ASK_ETYME_HREF as any}
        aria-current={view === 'ask' ? 'page' : undefined}
        aria-label={owedLabel(owed)}
        className={tab(view === 'ask')}
      >
        <span>Ask Etyme</span>
        <OwedBadge n={owed} />
      </Link>
      <Link
        href={dashboardHref as any}
        aria-current={view === 'dashboard' ? 'page' : undefined}
        className={tab(view === 'dashboard')}
      >
        Dashboard
      </Link>
    </nav>
  )
}

/**
 * Remembers the tab a person is on, and opens on their first tab once a
 * browser session. Drawn once, by the header, which is on every page.
 */
export function useRememberedTab(dashboardHref: string, enabled: boolean): void {
  const pathname = usePathname()
  const router = useRouter()
  const session = useSession()
  const view: ShellView = viewOf(pathname)
  const personId = session.person?.id ?? null
  const roleName = deskOf(session).roleName
  useEffect(() => {
    if (!enabled || session.loading || typeof window === 'undefined') return
    const key = tabKey(personId)
    const seen = `${SEEN_KEY}:${personId ?? 'anyone'}:${roleName ?? ''}`
    if (!stored(() => window.sessionStorage.getItem(seen))) {
      stored(() => { window.sessionStorage.setItem(seen, '1'); return null })
      const first = firstTabFor(roleName, readTab(stored(() => window.localStorage.getItem(key))))
      // Only where the door landed them and they have not pressed a link
      // yet: a link to a page opens that page, and a press made while the
      // session was loading is never replaced (landsOnFirstTab).
      if (landsOnFirstTab({ first, path: window.location.pathname, search: window.location.search, pressedALink, fromDoor: takeDoorMark() })) {
        router.replace(dashboardHref as any)
        return
      }
    }
    stored(() => { window.localStorage.setItem(key, view); return null })
  }, [enabled, session.loading, personId, roleName, view, pathname, dashboardHref, router])
}
