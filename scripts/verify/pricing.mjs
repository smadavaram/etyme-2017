// Price words (decision 210, superseding 169): the three tiers, workers, clients and viewers
// free, AI as prepaid bundles, and the retired copy (155, 163, the $19 seat, the $499 tier) gone.
//   node scripts/verify/pricing.mjs https://www.etyme.com
// The surfaces this check opens, read by scripts/feature-map.ts.
export const ROUTES = ['/pricing', '/']
import { args, browser, report } from './lib.mjs'

const MUST = ['Workers, clients and viewers: free', 'AI: prepaid bundles', '$49', '$99', '$199']
const NEVER = [/platform fee/i, /\$12,000/, /\$1,000/, /What a supplier pays after that is not on this page yet/i, /\btokens?\b/i, /\$499/, /\$19 a seat/i]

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
