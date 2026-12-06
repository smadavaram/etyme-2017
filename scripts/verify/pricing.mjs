// Price words (decision 169): the home Price section and /pricing say the complete flow,
// workers are never charged, and the retired copy (155, 163) is gone.
//   node scripts/verify/pricing.mjs https://www.etyme.com
// The surfaces this check opens, read by scripts/feature-map.ts.
export const ROUTES = ['/pricing', '/']
import { args, browser, report } from './lib.mjs'

const MUST = ['Workers: never charged', 'A payment link for every charge', 'Empty credits stop the agent']
const NEVER = [/platform fee/i, /\$12,000/, /\$1,000/, /What a supplier pays after that is not on this page yet/i, /\btokens?\b/i]

const a = args()
const r = report('pricing')
const b = await browser()
const p = await b.newPage({ viewport: { width: 1440, height: 900 } })
const res = await p.goto(`${a.base}/pricing`, { waitUntil: 'domcontentloaded' })
const text = await p.locator('body').innerText()
r.ok('/pricing answers 200', res?.status() === 200)
for (const s of MUST) r.ok(`/pricing says "${s}"`, text.includes(s))
for (const re of NEVER) r.ok(`/pricing never says ${re}`, !re.test(text))
await p.goto(`${a.base}/`, { waitUntil: 'domcontentloaded' })
const home = await p.locator('body').innerText()
for (const re of NEVER) r.ok(`home never says ${re}`, !re.test(home))
await b.close()
r.done()
