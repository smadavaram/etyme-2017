#!/usr/bin/env node
/**
 * Do the public pages line up? (Item 0, Pax's ruling of 2026-12-02: "if
 * two sections or two pages would not line up when overlaid, they are
 * not done".)
 *
 * Loads each public route on a running server at 390 and 1440 wide and,
 * for every block drawn on the one grid (`src/lib/public-site/grid.ts`),
 * measures:
 *   - every container's content left and right edges ([data-grid-container]),
 *   - every section heading's left edge ([data-grid-heading]),
 *   - every action row's left edge and its first action's ([data-grid-cta]),
 *   - every section's top and bottom padding ([data-public-section]),
 *   - inside a card ([data-grid-card]), every title (h1, h2) and every
 *     field's left edge against the card's own content edge: the card's
 *     left line is the second allowed line, for what sits inside it only.
 * Any deviation over 1px fails, printed per page and section. A route
 * with no [data-public-section] at all fails too: it is not on the grid yet.
 *
 *   node scripts/public-grid-check.mjs [baseUrl] [route ...]
 *   node scripts/public-grid-check.mjs http://localhost:3000 / /pricing
 *
 * The figures below are the grid's, written again here because a script
 * cannot import TypeScript; `__tests__/invariants/public-grid.test.ts`
 * holds them equal to `grid.ts`.
 */
import { chromium } from 'playwright'
import { readdirSync, existsSync } from 'node:fs'

export const CONTAINER_PX = 1152
export const GUTTER_PX = { phone: 16, wide: 24 }
export const SECTION_PAD_PX = { phone: 44, wide: 64 }
export const SM_PX = 640
export const TOLERANCE_PX = 1
export const WIDTHS = [390, 1440]

const args = process.argv.slice(2)
const BASE = args[0] && /^https?:/.test(args[0]) ? args.shift() : 'http://localhost:3000'
const ROUTES = args.length ? args : ['/']

function chromePath() {
  if (process.env.CHROME) return process.env.CHROME
  const root = process.env.PLAYWRIGHT_BROWSERS_PATH ?? '/opt/pw-browsers'
  if (!existsSync(root)) return undefined
  for (const d of readdirSync(root).filter((x) => /^chromium-\d+$/.test(x))) {
    for (const sub of ['chrome-linux64/chrome', 'chrome-linux/chrome']) {
      const p = `${root}/${d}/${sub}`
      if (existsSync(p)) return p
    }
  }
  return undefined
}

export function expected(width) {
  const wide = width >= SM_PX
  const g = wide ? GUTTER_PX.wide : GUTTER_PX.phone
  const side = Math.max(0, (width - CONTAINER_PX) / 2)
  return { left: side + g, right: width - side - g, pad: wide ? SECTION_PAD_PX.wide : SECTION_PAD_PX.phone }
}

async function measure(page) {
  return page.evaluate(() => {
    const px = (v) => parseFloat(v) || 0
    const name = (el) => {
      const sec = el.closest('[data-public-section]')
      if (sec) return sec.id ? `section#${sec.id}` : `section "${(sec.querySelector('[data-grid-heading]')?.textContent ?? '').trim().slice(0, 24)}…"`
      if (el.closest('header')) return 'header'
      if (el.closest('footer')) return 'footer'
      if (el.closest('[data-close-band]')) return 'close band'
      return el.tagName.toLowerCase()
    }
    const width = document.documentElement.clientWidth
    const containers = [...document.querySelectorAll('[data-grid-container]')].map((el) => {
      const r = el.getBoundingClientRect(); const cs = getComputedStyle(el)
      return { where: name(el), left: r.left + px(cs.paddingLeft), right: r.right - px(cs.paddingRight) }
    })
    const headings = [...document.querySelectorAll('[data-grid-heading]')].map((el) => ({ where: name(el), text: el.textContent.trim().slice(0, 48), left: el.getBoundingClientRect().left }))
    const ctas = [...document.querySelectorAll('[data-grid-cta]')].map((el) => {
      const first = el.querySelector('a,button')
      return { where: name(el), left: el.getBoundingClientRect().left, firstLeft: first ? first.getBoundingClientRect().left : null }
    })
    const sections = [...document.querySelectorAll('[data-public-section]')].map((el) => {
      const cs = getComputedStyle(el)
      return { where: name(el), top: px(cs.paddingTop), bottom: px(cs.paddingBottom) }
    })
    const cards = [...document.querySelectorAll('[data-grid-card]')].map((card) => {
      const r = card.getBoundingClientRect(); const cs = getComputedStyle(card)
      const edge = r.left + px(cs.borderLeftWidth) + px(cs.paddingLeft)
      const items = [...card.querySelectorAll('h1,h2,input:not([type=hidden]):not([type=checkbox]):not([type=radio]),select,textarea')]
        .filter((el) => el.getBoundingClientRect().width > 0)
        .map((el) => ({ kind: /^H/.test(el.tagName) ? 'title' : 'field', text: (el.textContent || el.getAttribute('name') || el.id || '').trim().slice(0, 48), left: el.getBoundingClientRect().left }))
      return { where: name(card), edge, items }
    })
    return { width, containers, headings, ctas, sections, cards }
  })
}

export function judge(m) {
  const e = expected(m.width)
  const off = (a, b) => Math.abs(a - b) > TOLERANCE_PX
  const faults = []
  if (m.sections.length === 0) faults.push('no [data-public-section]: this page is not on the grid yet')
  for (const c of m.containers) {
    if (off(c.left, e.left)) faults.push(`${c.where}: container left ${c.left.toFixed(1)} ≠ ${e.left}`)
    if (off(c.right, e.right)) faults.push(`${c.where}: container right ${c.right.toFixed(1)} ≠ ${e.right}`)
  }
  for (const h of m.headings) if (off(h.left, e.left)) faults.push(`${h.where}: heading "${h.text}" left ${h.left.toFixed(1)} ≠ ${e.left}`)
  for (const c of m.ctas) {
    if (off(c.left, e.left)) faults.push(`${c.where}: CTA row left ${c.left.toFixed(1)} ≠ ${e.left}`)
    if (c.firstLeft !== null && off(c.firstLeft, e.left)) faults.push(`${c.where}: first CTA left ${c.firstLeft.toFixed(1)} ≠ ${e.left}`)
  }
  for (const c of m.cards ?? []) {
    for (const i of c.items) if (off(i.left, c.edge)) faults.push(`${c.where}: card ${i.kind} "${i.text}" left ${i.left.toFixed(1)} ≠ card edge ${c.edge.toFixed(1)}`)
  }
  for (const s of m.sections) {
    if (off(s.top, e.pad)) faults.push(`${s.where}: padding top ${s.top} ≠ ${e.pad}`)
    if (off(s.bottom, e.pad)) faults.push(`${s.where}: padding bottom ${s.bottom} ≠ ${e.pad}`)
  }
  return { e, faults }
}

async function main() {
  const browser = await chromium.launch({ executablePath: chromePath() })
  let failed = 0
  try {
    for (const route of ROUTES) {
      for (const width of WIDTHS) {
        const page = await browser.newPage({ viewport: { width, height: 900 } })
        await page.goto(BASE + route, { waitUntil: 'networkidle' })
        const m = await measure(page)
        const { e, faults } = judge(m)
        const head = `${route} @ ${width}px — expected left ${e.left}, right ${e.right}, section padding ${e.pad}`
        console.log(`${faults.length ? 'FAIL' : 'PASS'} ${head}`)
        console.log(`  measured: ${m.containers.length} containers, ${m.headings.length} headings, ${m.ctas.length} CTA rows, ${m.sections.length} sections`)
        for (const s of m.sections) console.log(`    ${s.where}: padding ${s.top}/${s.bottom}`)
        for (const h of m.headings) console.log(`    ${h.where}: heading left ${h.left.toFixed(1)} "${h.text}"`)
        for (const c of m.cards ?? []) for (const i of c.items) console.log(`    ${c.where}: card ${i.kind} left ${i.left.toFixed(1)} (card edge ${c.edge.toFixed(1)}) "${i.text}"`)
        for (const f of faults) console.log(`  ✗ ${f}`)
        failed += faults.length
        await page.close()
      }
    }
  } finally {
    await browser.close()
  }
  console.log(failed ? `\n${failed} deviation(s) from the grid.` : '\nEvery measured edge is on the grid (±1px).')
  process.exit(failed ? 1 : 0)
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((err) => { console.error(err); process.exit(2) })
