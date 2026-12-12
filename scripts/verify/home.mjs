// Home page smoke: the locked hero and LearnAI headline, the badge, no sideways scroll.
//   node scripts/verify/home.mjs https://www.etyme.com
// The surfaces this check opens, read by scripts/feature-map.ts.
export const ROUTES = ['/']
import { args, browser, report, scrollsSideways, WIDTHS } from './lib.mjs'

// Locked words (CLAUDE.md "The home page"; home-page-words.ts line1; decision 150).
// Decision 213 §4: no surviving "Enterprise" on the home page (hero eyebrow removed), so the
// badge phrase is no longer locked; the never-list holds the word out instead.
const LOCKED = ['Every contractor. Every supplier.', 'AI from Zero in 3 Hours. Free.', 'Tier 1', 'What Etyme doesn\'t do yet']
// Decision 210: no internal-state tile, no per-seat price; the tiers are on the page.
const NEVER = [/SOC 2 certified/i, /vendor management system/i, /\bprogram office\b/i, /\bdesk\b/i, /Ready, not yet in use/, /Not live yet/, /per seat a month/i, /\bEnterprise\b/]

const a = args()
const r = report('home')
const b = await browser()
for (const vp of WIDTHS) {
  const p = await b.newPage({ viewport: vp })
  const res = await p.goto(`${a.base}/`, { waitUntil: 'domcontentloaded' })
  const text = await p.locator('body').innerText()
  r.ok(`home answers 200 at ${vp.width}`, res?.status() === 200)
  for (const s of LOCKED) r.ok(`says "${s}" at ${vp.width}`, text.includes(s))
  for (const re of NEVER) r.ok(`never says ${re} at ${vp.width}`, !re.test(text))
  r.ok(`does not scroll sideways at ${vp.width}`, !(await scrollsSideways(p)))
  await p.close()
}
await b.close()
r.done()
