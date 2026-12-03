#!/usr/bin/env node
/**
 * Full-page screenshots of public pages with the one grid drawn over
 * them, for Pax's visual pass (Item 0, 2026-12-03). Draws the container's
 * two content edges in solid violet and its twelve columns (18px gaps)
 * as faint violet bands, then photographs the whole page at 390 and
 * 1440 wide into docs/screens/item0/<route>-<width>-grid.png.
 *
 *   node scripts/public-grid-overlay.mjs [baseUrl] [route ...]
 */
import { chromium } from 'playwright'
import { readdirSync, existsSync, mkdirSync } from 'node:fs'
import { CONTAINER_PX, GUTTER_PX, SM_PX, WIDTHS } from './public-grid-check.mjs'

const args = process.argv.slice(2)
const BASE = args[0] && /^https?:/.test(args[0]) ? args.shift() : 'http://localhost:3000'
const ROUTES = args.length ? args : ['/']
const OUT = 'docs/screens/item0'

function chromePath() {
  if (process.env.CHROME) return process.env.CHROME
  const root = process.env.PLAYWRIGHT_BROWSERS_PATH ?? '/opt/pw-browsers'
  if (!existsSync(root)) return undefined
  for (const d of readdirSync(root).filter((x) => /^chromium-\d+$/.test(x))) {
    for (const sub of ['chrome-linux64/chrome', 'chrome-linux/chrome']) if (existsSync(`${root}/${d}/${sub}`)) return `${root}/${d}/${sub}`
  }
  return undefined
}

mkdirSync(OUT, { recursive: true })
const browser = await chromium.launch({ executablePath: chromePath() })
try {
  for (const route of ROUTES) {
    for (const width of WIDTHS) {
      const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce' })
      await page.goto(BASE + route, { waitUntil: 'networkidle' })
      await page.evaluate(({ container, gutter }) => {
        const o = document.createElement('div')
        o.setAttribute('aria-hidden', 'true')
        o.style.cssText = `position:absolute;top:0;left:0;right:0;height:${document.documentElement.scrollHeight}px;pointer-events:none;z-index:2147483647`
        const inner = document.createElement('div')
        inner.style.cssText = `max-width:${container}px;margin:0 auto;padding:0 ${gutter}px;height:100%;box-sizing:border-box`
        const cols = document.createElement('div')
        cols.style.cssText = 'display:grid;grid-template-columns:repeat(12,1fr);column-gap:18px;height:100%;border-left:2px solid rgba(82,40,255,.85);border-right:2px solid rgba(82,40,255,.85)'
        for (let i = 0; i < 12; i++) {
          const c = document.createElement('i')
          c.style.cssText = 'display:block;background:rgba(82,40,255,.07);border-left:1px solid rgba(82,40,255,.3);border-right:1px solid rgba(82,40,255,.3)'
          cols.appendChild(c)
        }
        inner.appendChild(cols); o.appendChild(inner); document.body.appendChild(o)
        document.body.style.position = 'relative'
        // The sticky header would be photographed once at the top and again over the page.
        for (const h of document.querySelectorAll('header')) h.style.position = 'static'
      }, { container: CONTAINER_PX, gutter: width >= SM_PX ? GUTTER_PX.wide : GUTTER_PX.phone })
      const slug = route === '/' ? 'home' : route.replace(/^\//, '').replace(/\//g, '-')
      const file = `${OUT}/${slug}-${width}-grid.png`
      await page.screenshot({ path: file, fullPage: true })
      console.log(`wrote ${file}`)
      await page.close()
    }
  }
} finally {
  await browser.close()
}
