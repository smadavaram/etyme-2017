'use client'

import { useEffect, useRef, useState } from 'react'
import { useSession } from '@/components/session-provider'
import { DemoChip } from '@/components/shell/demo-chip'
import { FirmMark, useSeatBrands } from '@/components/shell/firm-mark'
import { HatList, useHats } from '@/components/shell/hat-list'
import { SuperadminLine, SUPERADMIN_HREF } from '@/components/shell/superadmin-line'
import type { HatLine } from '@/lib/nav-table'

/** One entry in the switcher: a workspace, or Etyme's own platform tools. */
export type SwitcherEntry = { label: string; current: boolean; href?: string }

/**
 * What the switcher lists (decision 213): every seat this identity holds,
 * and "You" where the work makes the person a worker, then Superadmin for
 * a staff address. The account menu draws the same list.
 */
export function switcherEntries(hats: readonly HatLine[], superadmin: boolean): SwitcherEntry[] {
  const out: SwitcherEntry[] = hats.map((h) => ({ label: h.label, current: h.current }))
  if (superadmin) out.push({ label: 'Superadmin', current: false, href: SUPERADMIN_HREF })
  return out
}

/** The switcher opens only where there is somewhere else to go. */
export function switcherOpens(entries: readonly SwitcherEntry[]): boolean {
  return entries.some((e) => !e.current)
}

/**
 * The sidebar footer as the workspace switcher (decision 213). The current
 * workspace with its logo and a chevron; a click opens the same list as
 * the account menu. A switch never asks for sign-in again: it is the hat
 * switch the account menu already makes.
 */
export function WorkspaceSwitcher({ pending, demo, companyName, personName, companyLabel, roomy = false }: {
  pending: boolean
  demo: boolean
  companyName?: string
  personName?: string
  companyLabel: string
  roomy?: boolean
}) {
  const { superadmin } = useSession()
  const hats = useHats()
  const { seats } = useSeatBrands()
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    const click = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('keydown', key)
    document.addEventListener('mousedown', click)
    return () => { document.removeEventListener('keydown', key); document.removeEventListener('mousedown', click) }
  }, [open])

  if (pending) {
    return (
      <div className="px-5 py-3 border-t border-etyme-rule">
        <div className="h-3 w-24 rounded bg-etyme-sunk motion-safe:animate-pulse" />
        <div className="h-2.5 w-16 rounded bg-etyme-sunk/70 motion-safe:animate-pulse mt-1.5" />
      </div>
    )
  }

  const name = companyName ?? personName ?? 'Your workspace'
  const current = hats.find((h) => h.current)
  const logoUrl = seats.find((s) => s.contextId === current?.contextId)?.logoUrl ?? null
  const opens = switcherOpens(switcherEntries(hats, Boolean(superadmin)))

  const face = (
    <>
      {companyName && <FirmMark name={name} logoUrl={logoUrl} size={24} />}
      <span className="min-w-0 flex-1 text-left">
        <span className="flex items-center gap-1.5 min-w-0">
          {demo && companyName && <DemoChip />}
          <span className="text-[12px] font-medium text-etyme-ink truncate">{name}</span>
        </span>
        <span className="block text-[11px] text-etyme-muted truncate">{companyLabel}</span>
      </span>
    </>
  )

  if (!opens) {
    return <div className="px-5 py-3 border-t border-etyme-rule flex items-center gap-2 min-w-0">{face}</div>
  }

  return (
    <div ref={box} className="relative border-t border-etyme-rule">
      {open && (
        <div role="menu" aria-label="Switch workspace" data-workspace-switcher-menu=""
          className="absolute bottom-full left-2 right-2 mb-1 z-50 rounded-r-lg border border-etyme-rule bg-etyme-raised shadow-float overflow-hidden">
          <HatList roomy={roomy} onPicked={() => setOpen(false)} />
          <SuperadminLine roomy={roomy} onPicked={() => setOpen(false)} />
        </div>
      )}
      <button
        type="button"
        data-workspace-switcher=""
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Workspace: ${name}. Switch workspace`}
        onClick={() => setOpen((o) => !o)}
        className={`w-full px-5 ${roomy ? 'py-3.5' : 'py-3'} flex items-center gap-2 min-w-0 hover:bg-etyme-sunk/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#5228FF]`}
      >
        {face}
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true" className="shrink-0 text-etyme-muted">
          <path d="M7 15l5 5 5-5M7 9l5-5 5 5" />
        </svg>
      </button>
    </div>
  )
}
