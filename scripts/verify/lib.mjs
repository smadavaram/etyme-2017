// Shared by the read-only surface checks (decision 172, item E).
// Every check reads a base URL and never writes: no sign-in, no seat, no form post.
import { createRequire } from 'node:module'
import { existsSync } from 'node:fs'

const require = createRequire(import.meta.url)

export function args() {
  const out = { base: 'http://localhost:3000' }
  for (const a of process.argv.slice(2)) {
    const m = a.match(/^--([^=]+)=(.*)$/)
    if (m) out[m[1]] = m[2]
    else if (!a.startsWith('--')) out.base = a
  }
  out.base = out.base.replace(/\/$/, '')
  return out
}

export async function browser() {
  const { chromium } = require('playwright')
  const path = '/opt/pw-browsers/chromium'
  try { return await chromium.launch() } catch (e) {
    if (existsSync(path)) return chromium.launch({ executablePath: path })
    throw e
  }
}

/** A list of named results; the check exits 1 when any fails. */
export function report(name) {
  const rows = []
  return {
    ok(label, pass, detail = '') { rows.push({ label, pass: Boolean(pass), detail }) },
    skip(label, why) { rows.push({ label, pass: null, detail: why }) },
    done() {
      for (const r of rows) console.log(`${r.pass === null ? 'SKIP' : r.pass ? 'PASS' : 'FAIL'}  ${name} · ${r.label}${r.detail ? `  (${r.detail})` : ''}`)
      const failed = rows.filter((r) => r.pass === false).length
      if (failed) process.exitCode = 1
      return failed
    },
  }
}

/** True when the page scrolls sideways at its current width. */
export const scrollsSideways = (page) => page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)

export const WIDTHS = [{ width: 1440, height: 900 }, { width: 390, height: 844 }]
