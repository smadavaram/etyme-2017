'use client'

import { useEffect, useState } from 'react'

/**
 * The right end of the public header (decision 213, header refinement 3):
 * signed out, Sign in and Start free, drawn on the server so the page works
 * with JavaScript off; signed in, the account initials, linking to the
 * dashboard, in their place.
 */
export function HeaderAccount({ children, focus }: { children: React.ReactNode; focus: string }) {
  const [name, setName] = useState<string | null>(null)
  useEffect(() => {
    fetch('/api/auth/session')
      .then((r) => (r.ok ? r.json() : null))
      .then((s) => { const u = s?.user; if (u) setName(u.name || u.email || '?') })
      .catch(() => {})
  }, [])
  if (!name) return <div data-header-account="" className="flex items-center">{children}</div>
  return (
    <div data-header-account="" className="flex items-center">
      <a href="/dashboard" aria-label="Your account: open the dashboard" title={name}
        className={`ml-1 inline-flex h-11 w-11 items-center justify-center rounded-full bg-etyme-ink text-sm font-semibold text-white ${focus}`}>
        {initials(name)}
      </a>
    </div>
  )
}

export function initials(name: string): string {
  const parts = name.split('@')[0].split(/[\s._-]+/).filter(Boolean)
  return ((parts[0]?.[0] ?? '?') + (parts[1]?.[0] ?? '')).toUpperCase()
}
