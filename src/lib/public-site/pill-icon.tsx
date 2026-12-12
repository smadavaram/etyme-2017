
/**
 * Decision 213 (visual cues): a status never rests on color alone. Each
 * tone of a panel pill carries its own mark: a tick when done, a clock
 * while waiting, a warning when something blocks, a dash when idle.
 */
import type { Pill as PillTone } from './story'
import type { ReactNode } from 'react'

export const PILL_ICON: Record<PillTone, ReactNode> = {
  ok: <path d="M2.5 6.2 5 8.5l4.5-5" />,
  wait: <><circle cx="6" cy="6" r="4.2" /><path d="M6 3.8V6l1.5 1" /></>,
  att: <><path d="M6 1.8 10.6 10H1.4z" /><path d="M6 5v2.2M6 8.6v.1" /></>,
  mute: <path d="M3 6h6" />,
}

export function PillIcon({ tone }: { tone: PillTone }) {
  return (
    <svg aria-hidden="true" data-pill-icon="" viewBox="0 0 12 12" className="h-2.5 w-2.5 flex-none" fill="none"
      stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{PILL_ICON[tone]}</svg>
  )
}
