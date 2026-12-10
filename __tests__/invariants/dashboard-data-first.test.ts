import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { IconAction } from '@/components/ui/icon-action'
import { KIT_ICONS } from '@/components/ui/kit-icons'
import { domainOf } from '@/lib/domains'
import { scan, longParagraphs, textActionButtons } from './dashboard-data-first.scan'

/**
 * Dashboards let the data speak (Sharath, 2026-12-08; enforces 159; WBS D1,
 * record 191 track 8): no paragraph over 120 characters on a dashboard
 * screen, and no action column drawn as a text-only button.
 *
 * WAITING is the screens that broke the rule on the day the check was
 * written, by owner. Emptied by the D1 sweep (2026-12-10): no screen waits. They are not the architect's to rewrite (CLAUDE.md,
 * "Several agents at once"). The list may only shrink: a count that rises
 * fails, and a count that falls fails until it is lowered here.
 */
const WAITING: Record<string, { owner: string; paragraphs: number; buttons: number }> = {}

const SPRITE = readFileSync(join(process.cwd(), 'brand-kit/icons.svg'), 'utf8')
const key = (file: string) => file.replace(/^src\//, '')

describe('dashboards let the data speak', () => {
  const found = scan()

  it('no dashboard screen outside the waiting list has a paragraph over 120 characters or a text-only action button', () => {
    const fresh = found.filter((r) => !WAITING[key(r.file)])
    expect(fresh.map((r) => `${r.file}: ${[...r.paragraphs, ...r.buttons].join(' | ')}`)).toEqual([])
  })

  it('a screen on the waiting list never gains a long paragraph or a text-only action button', () => {
    const rose = found.flatMap((r) => {
      const w = WAITING[key(r.file)]
      return w && (r.paragraphs.length > w.paragraphs || r.buttons.length > w.buttons) ? [r.file] : []
    })
    expect(rose).toEqual([])
  })

  it('the waiting list only shrinks: a screen that was fixed is taken off it', () => {
    const now = new Map(found.map((r) => [key(r.file), r]))
    const stale = Object.entries(WAITING).flatMap(([f, w]) => {
      const r = now.get(f)
      return !r || r.paragraphs.length < w.paragraphs || r.buttons.length < w.buttons ? [f] : []
    })
    expect(stale).toEqual([])
  })

  it('every screen on the waiting list names the agent that owns it, and none is the architect', () => {
    const wrong = Object.entries(WAITING)
      .filter(([f, w]) => domainOf('src/' + f)?.agent !== w.owner || w.owner === 'etyme-architect')
      .map(([f]) => f)
    expect(wrong).toEqual([])
  })
})

describe('the check reads what a person reads', () => {
  it('a paragraph of 121 readable characters fails and one of 120 passes', () => {
    expect(longParagraphs(`<p className="x">${'a'.repeat(121)}</p>`)).toHaveLength(1)
    expect(longParagraphs(`<p className="x">${'a'.repeat(120)}</p>`)).toHaveLength(0)
  })

  it('a value in braces is not counted as words, and a string literal in braces is', () => {
    expect(longParagraphs(`<p>{${'someValue.'.repeat(20)}x}</p>`)).toHaveLength(0)
    expect(longParagraphs(`<p>{'${'b'.repeat(130)}'}</p>`)).toHaveLength(1)
  })

  it('a text-only button in a table cell fails, even with an arrow function in its attributes', () => {
    expect(textActionButtons('<td><button onClick={() => go()} className="x">Approve</button></td>')).toEqual(['Approve'])
  })

  it('a button holding an icon in a table cell passes, and a text button outside a table passes', () => {
    expect(textActionButtons('<td><button aria-label="Approve"><svg /></button></td>')).toEqual([])
    expect(textActionButtons('<td><IconAction icon="check" label="Approve" /></td>')).toEqual([])
    expect(textActionButtons('<form><button type="submit">Save</button></form>')).toEqual([])
  })
})

describe('the icon action', () => {
  const html = renderToStaticMarkup(createElement(IconAction, { icon: 'check', label: 'Approve timesheet' }))

  it('says its label on hover and to a screen reader', () => {
    expect(html).toContain('title="Approve timesheet"')
    expect(html).toContain('aria-label="Approve timesheet"')
  })

  it('draws the brand kit icon and hides the drawing from a screen reader', () => {
    expect(html).toContain(KIT_ICONS.check)
    expect(html).toContain('aria-hidden="true"')
  })

  it('is a button that submits nothing unless asked, and a link when given an address', () => {
    expect(html).toContain('type="button"')
    const link = renderToStaticMarkup(createElement(IconAction, { icon: 'external', label: 'Open bill', href: '/dashboard/invoices' }))
    expect(link).toMatch(/^<a href="\/dashboard\/invoices" title="Open bill" aria-label="Open bill"/)
  })

  it('holds every icon in the brand kit, path for path, and nothing the kit does not have', () => {
    const kit: Record<string, string> = {}
    for (const m of SPRITE.matchAll(/<symbol id="i-([a-z-]+)"[^>]*>([\s\S]*?)<\/symbol>/g)) kit[m[1]] = m[2]
    expect(KIT_ICONS).toEqual(kit)
  })
})
