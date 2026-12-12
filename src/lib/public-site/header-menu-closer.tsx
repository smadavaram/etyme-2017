'use client'
import { useEffect } from 'react'

/**
 * Decision 213: the phone Menu (a details element, so it opens with
 * JavaScript off) closes on Escape and on a tap outside it.
 */
export function HeaderMenuCloser() {
  useEffect(() => {
    const menus = () => Array.from(document.querySelectorAll<HTMLDetailsElement>('details[data-header-menu][open]'))
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      for (const m of menus()) { m.open = false; m.querySelector('summary')?.focus() }
    }
    const onDown = (e: PointerEvent) => {
      for (const m of menus()) if (!m.contains(e.target as Node)) m.open = false
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onDown)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onDown)
    }
  }, [])
  return null
}
