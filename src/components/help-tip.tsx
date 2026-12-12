'use client'

/**
 * The one "?" (decision 213): an explainer moved off the surface, not
 * deleted. A button a keyboard reaches; the text opens in a small popover,
 * closed by Escape, a second press or a click elsewhere.
 */
import { useEffect, useId, useRef, useState } from 'react'

export function HelpTip({ label, children }: { label: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const box = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (!open) return
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    const click = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('keydown', key)
    document.addEventListener('mousedown', click)
    return () => { document.removeEventListener('keydown', key); document.removeEventListener('mousedown', click) }
  }, [open])
  return (
    <span ref={box} className="relative inline-flex">
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
        className="flex h-6 w-6 items-center justify-center rounded-full border border-etyme-rule bg-etyme-raised text-[11px] font-semibold text-etyme-muted hover:text-etyme-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#5228FF]"
      >
        ?
      </button>
      {open && (
        <span id={id} role="note" className="absolute left-0 top-7 z-20 w-64 rounded-[10px] border border-etyme-rule bg-etyme-raised p-3 text-[12px] leading-snug text-etyme-ink shadow-md">
          {children}
        </span>
      )}
    </span>
  )
}

/** Gaps a page could not count, as one badge; the list sits behind the "?" (decision 213). */
export function gapBadge(n: number): string {
  return `${n} gap${n === 1 ? '' : 's'} not counted`
}
