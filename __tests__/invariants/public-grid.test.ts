/**
 * Item 0, step 1 of Sharath's public-pages pass (Pax's rulings, 2026-12-02):
 * one design system and one strict grid for every public page, derived
 * from the locked home hero. "If two sections or two pages would not line
 * up when overlaid, they are not done."
 *
 * These are the unit-level halves; the browser half is
 * `scripts/public-grid-check.mjs`, which measures the drawn edges.
 */
import { describe, it, expect, vi } from 'vitest'
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs'
import { join, dirname, resolve } from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { CONTAINER, GRID, SECTION_Y, SPACE, SM, CTA_PRIMARY, TONES } from '@/lib/public-site/grid'
import { PublicSection } from '@/lib/public-site/public-section'
import { CloseBand } from '@/lib/public-site/close-band'
import { HomeFooter, SiteHeader } from '@/lib/public-site/frame'
import { FOOTER_LINKS } from '@/lib/public-site/skeleton-words'
import { PRICE, START, HERO } from '@/lib/public-site/home-page-words'
import LandingPage from '@/app/page'
import { LEARN_WORDS as LEARN_HEAD } from '@/lib/public-site/learn-tiles'
import * as CHECK from '../../scripts/public-grid-check.mjs'

vi.mock('@/lib/public-site/home-learnai-live', async () => {
  const { HomeLearnAI } = await import('@/lib/public-site/home-learnai')
  const { createElement: h } = await import('react')
  return { LiveHomeLearnAI: () => h(HomeLearnAI, { entry: null }) }
})
vi.mock('@vercel/analytics/react', () => ({ Analytics: () => null }))

const ROOT = process.cwd()
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8')
const PAGE_SRC = read('src/app/page.tsx')
const HTML = renderToStaticMarkup(createElement(LandingPage))

describe('The one public grid is the locked hero’s own', () => {
  it('the container is the hero’s: 1152px wide, 16px gutters on a phone and 24px from 640', () => {
    expect(PAGE_SRC).toContain(`const WRAP = '${CONTAINER}'`)
    expect(GRID.container).toBe(1152)
    expect(GRID.gutter(390)).toBe(16)
    expect(GRID.gutter(1440)).toBe(24)
    expect(GRID.left(1440)).toBe(168)
    expect(GRID.right(390)).toBe(374)
  })

  it('a section pads the same at its top and its bottom, 44px on a phone and 64px from 640, from the one spacing scale', () => {
    expect(SECTION_Y).toBe('py-11 sm:py-16')
    expect(GRID.sectionPad(390)).toBe(SPACE[11])
    expect(GRID.sectionPad(1440)).toBe(SPACE[16])
    expect(Object.values(SPACE).every((v) => v % 4 === 0)).toBe(true)
  })

  it('the section’s filled button is the hero’s own Start free pill', () => {
    const hero = PAGE_SRC.match(/const PRIMARY = '([^']*)'/)![1]
    expect(CTA_PRIMARY).toBe(hero)
  })

  it('the alignment check measures the same figures the grid draws', () => {
    expect(CHECK.CONTAINER_PX).toBe(GRID.container)
    expect(CHECK.GUTTER_PX).toEqual({ phone: GRID.gutter(390), wide: GRID.gutter(1440) })
    expect(CHECK.SECTION_PAD_PX).toEqual({ phone: GRID.sectionPad(390), wide: GRID.sectionPad(1440) })
    expect(CHECK.SM_PX).toBe(SM)
    expect(CHECK.TOLERANCE_PX).toBe(1)
    for (const w of [390, 1440]) expect(CHECK.expected(w)).toEqual({ left: GRID.left(w), right: GRID.right(w), pad: GRID.sectionPad(w) })
  })

  it('the alignment check fails a heading 2px off the line and passes one on it', () => {
    const base = { width: 1440, containers: [], ctas: [], sections: [{ where: 's', top: 64, bottom: 64 }] }
    expect(CHECK.judge({ ...base, headings: [{ where: 's', text: 'On', left: 168 }] }).faults).toEqual([])
    expect(CHECK.judge({ ...base, headings: [{ where: 's', text: 'Off', left: 170 }] }).faults).toHaveLength(1)
  })

  it('the alignment check fails a page with no section on the grid at all', () => {
    expect(CHECK.judge({ width: 390, containers: [], headings: [], ctas: [], sections: [] }).faults).toHaveLength(1)
  })
})

describe('A public section is one block', () => {
  const html = (props: Parameters<typeof PublicSection>[0]) => renderToStaticMarkup(createElement(PublicSection, props))

  it('a section draws at most one filled button, and every other action is a plain link', () => {
    const h = html({ heading: 'H', primary: { t: 'Go', href: '/signup' }, links: [{ t: 'Read', href: '/a' }, { t: 'Ask', href: '/b' }] })
    expect(h.match(/bg-etyme-action /g)?.length).toBe(1)
    expect(h.match(/underline underline-offset-4/g)?.length).toBe(2)
  })

  it('a section’s background is a brand token, and it carries the marks the alignment check measures', () => {
    for (const tone of Object.keys(TONES) as (keyof typeof TONES)[]) {
      const h = html({ tone, heading: 'H', links: [{ t: 'L', href: '/' }] })
      expect(h).toMatch(new RegExp(`bg-etyme-(canvas|surface|ink)`))
      expect(h).toContain('data-public-section')
      expect(h).toContain('data-grid-container')
      expect(h).toContain('data-grid-heading')
      expect(h).toContain('data-grid-cta')
      expect(h).toContain(SECTION_Y)
      expect(h).toContain(CONTAINER)
    }
  })
})

describe('The header, the footer and the close band sit in the grid’s container', () => {
  it('each draws the one container', () => {
    for (const h of [
      renderToStaticMarkup(createElement(SiteHeader)),
      renderToStaticMarkup(createElement(HomeFooter, { links: FOOTER_LINKS })),
      renderToStaticMarkup(createElement(CloseBand)),
    ]) {
      expect(h).toContain('data-grid-container')
      expect(h).toMatch(/mx-auto[^"]*max-w-6xl[^"]*px-4[^"]*sm:px-6/)
    }
  })

  it('the close band pads like every other section', () => {
    expect(renderToStaticMarkup(createElement(CloseBand))).toContain(SECTION_Y)
  })
})

describe('The home page below the hero is drawn on the grid', () => {
  it('every section below the hero is a public section, and their backgrounds alternate brand tokens', () => {
    const tones = [...HTML.matchAll(/data-tone="([a-z]+)"/g)].map((m) => m[1])
    // Decision 162's order: roles, pain, price, Ask Etyme, proof, compliance check, LearnAI, resources, questions, start.
    // Decision 210: the Confidence Flow adds the honesty block after the proof; the tones still alternate.
    expect(tones).toEqual(['surface', 'canvas', 'surface', 'ink', 'canvas', 'surface', 'canvas', 'surface', 'canvas', 'surface'])
    for (let i = 1; i < tones.length; i++) expect(tones[i]).not.toBe(tones[i - 1])
  })

  it('every section heading below the hero, the LearnAI headline included, carries the grid’s heading mark', () => {
    expect(HTML.match(/data-grid-heading/g)?.length).toBe(10)
  })

  it('no section below the hero draws two filled buttons', () => {
    const sections = HTML.split('data-public-section').slice(1)
    for (const s of sections) {
      const body = s.split('</section>')[0]
      expect((body.match(/bg-etyme-action [^"]*text-white/g) ?? []).length).toBeLessThanOrEqual(1)
    }
  })

  it('the price section no longer says "Free for the first five firms", and the start section no longer counts five spots', () => {
    expect(JSON.stringify(PRICE)).not.toMatch(/first five/i) // decision 210: the price paragraph is gone; nothing in the price words says it
    expect(JSON.stringify(START)).not.toMatch(/\b5\b|five|founding/i)
    expect(JSON.stringify(PRICE)).not.toMatch(/founding/i)
    // Decision 210 replaced decision 169's line: the price section opens on the tier tabs, and its note says who is never a seat.
    expect(PRICE.note).toContain('never seats')
  })

  it('the hero is not rebuilt: it still draws in its own container with its own headline', () => {
    expect(PAGE_SRC).toContain('{/* Hero */}')
    expect(HTML).toContain(HERO.offer)
  })
})

describe('On /learnai, one filled button after the placement result and the tile’s lesson', () => {
  it('the tile’s lesson is a plain link whenever the placement form shows its own filled button', () => {
    const form = read('src/app/(site)/learnai/door-form.tsx')
    expect(form).toContain('<a className={startHref ? s.link : s.primary} href={lessonHref(')
    expect(form).not.toMatch(/<a className=\{s\.primary\} href=\{lessonHref/)
  })
})

/**
 * Every public page reaches the shared frame or the shared section,
 * following its imports inside lib/public-site. The pages not migrated yet
 * are named, and the list may only shrink.
 */
const NOT_ON_THE_SHARED_FRAME_YET: string[] = []
/** A page that only sends the reader elsewhere draws nothing, so it has no grid to sit on. */
const onlyRedirects = (f: string) => { const s = readFileSync(f, 'utf8'); return /[Rr]edirect\(/.test(s) && !/<[A-Za-z]/.test(s) }

function pages(dir: string, out: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    const f = join(dir, n)
    if (statSync(f).isDirectory()) pages(f, out)
    else if (n === 'page.tsx') out.push(f)
  }
  return out
}
function resolveImport(from: string, spec: string): string | null {
  const base = spec.startsWith('@/') ? join(ROOT, 'src', spec.slice(2)) : spec.startsWith('.') ? resolve(dirname(from), spec) : null
  if (!base) return null
  for (const ext of ['.tsx', '.ts', '/index.ts', '/index.tsx']) if (existsSync(base + ext)) return base + ext
  return null
}
const SHARED = ['src/lib/public-site/frame.tsx', 'src/lib/public-site/public-section.tsx'].map((p) => join(ROOT, p))
function reachesShared(file: string, seen = new Set<string>()): boolean {
  if (SHARED.includes(file)) return true
  if (seen.has(file)) return false
  seen.add(file)
  const src = readFileSync(file, 'utf8')
  for (const m of src.matchAll(/from '([^']+)'/g)) {
    const r = resolveImport(file, m[1])
    if (!r) continue
    if (!r.includes('/src/lib/public-site/') && !r.includes('/src/app/')) continue
    if (reachesShared(r, seen)) return true
  }
  return false
}

describe('Every public page imports the shared frame or the shared section', () => {
  const all = [join(ROOT, 'src/app/page.tsx'), ...pages(join(ROOT, 'src/app/(site)'))]
  const off = all.filter((f) => !onlyRedirects(f) && !reachesShared(f)).map((f) => f.slice(ROOT.length + 1)).sort()

  it('every public page draws on the shared frame or section, except the named pages not migrated yet', () => {
    expect(off).toEqual(NOT_ON_THE_SHARED_FRAME_YET)
  })

  it('the home page draws its sections with the shared public section', () => {
    expect(PAGE_SRC).toContain("from '@/lib/public-site/public-section'")
  })
})

describe('About, Price, Security and Contact sit on the one grid', () => {
  const SRC = read('src/lib/public-site/company-page.tsx')

  it('a company page draws its title and its blocks as public sections, never a column of its own', () => {
    expect(SRC).toContain("from './public-section'")
    expect(SRC).toContain('level={1}')
    expect(SRC).not.toContain('max-w-3xl')
  })

  it('the title section and the body section alternate surface and canvas, and the close band after them is surface', () => {
    expect(SRC).toMatch(/id="top" tone="surface"/)
    expect(SRC).toMatch(/id="body" tone="canvas"/)
    expect(read('src/lib/public-site/close-band.tsx')).toContain('bg-etyme-surface')
  })

  it('the close band’s heading is on the grid’s one heading scale', () => {
    const close = renderToStaticMarkup(createElement(CloseBand))
    expect(close).toContain('data-grid-heading')
    expect(read('src/lib/public-site/close-band.tsx')).toContain('TYPE.heading')
  })
})

describe('The party doors and segment pages sit on the one grid', () => {
  const VIEW = read('src/lib/public-site/sub-page.tsx')
  it('a door draws its title, its map, its product and its sign-up band as public sections, never a column of its own', () => {
    expect(VIEW).toContain('<PublicSection')
    expect(VIEW).toContain('id="map"')
    expect(VIEW).not.toContain('<main className="mx-auto')
  })
  it('the sign-up band’s one filled button is the grid’s pill, and the security line closes the band', () => {
    const SK = read('src/lib/public-site/skeleton.tsx')
    expect(SK).toContain('export const PRIMARY_BUTTON = `${CTA_PRIMARY}')
    expect(SK).toContain('after={<SecurityLine />}')
  })
})

describe('The four step pages sit on the one grid', () => {
  it('a step page draws its title, its product and its sign-up band as public sections, never a column of its own', () => {
    const SRC = read('src/lib/public-site/module-page.tsx')
    expect(SRC).toContain('<PublicSection')
    expect(SRC).toContain('heading={m.headline}')
    expect(SRC).not.toContain('<main className="mx-auto')
  })
})

describe('/learnai sits on the one grid, with the shared header and footer', () => {
  const SRC = read('src/app/(site)/learnai/page.tsx')
  it('the course door draws the shared header, public sections and the shared footer, and no header or footer of its own', () => {
    expect(SRC).toContain('<SiteHeader />')
    expect(SRC).toContain('<SiteFooter />')
    expect(SRC).toContain('<PublicSection')
    expect(SRC).not.toMatch(/s\.top|s\.foot|s\.hero|s\.brand/)
  })
  it('the course headline keeps its locked words and, on the grid, takes the grid’s one heading scale and pill', () => {
    const LS = read('src/lib/public-site/learn-section.tsx')
    expect(LS).toContain('onGrid ? `${TYPE.heading}')
    expect(LS).toContain('onGrid ? (plainCta ? `${CTA_LINK} text-etyme-action-press` : CTA_PRIMARY) : s.cta')
    expect(`${LEARN_HEAD.headline} ${LEARN_HEAD.free}`).toBe('AI from Zero in 3 Hours. Free.')
  })
  it('the earlier address only sends the reader to /learnai', () => {
    expect(read('src/app/(site)/ai-from-zero/page.tsx')).toContain('redirect(COURSE_DOOR_PATH)')
  })
})
