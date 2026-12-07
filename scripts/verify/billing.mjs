// Billing surfaces (decision 175): the Owner's usage page answers and never says "tokens";
// the public price pages never say "tokens" or name the marketplace partner. Read-only, signed out.
//   node scripts/verify/billing.mjs https://www.etyme.com
// The surfaces this check opens, read by scripts/feature-map.ts.
export const ROUTES = ['/dashboard/settings/usage', '/pricing', '/']
import { args, browser, report } from './lib.mjs'

const NEVER = [/\btokens?\b/i, /appsumo/i]

const a = args()
const r = report('billing')
const b = await browser()
const p = await b.newPage({ viewport: { width: 1440, height: 900 } })

// Signed out, the usage page answers by sending the visitor to sign in: never an error page.
const res = await p.goto(`${a.base}/dashboard/settings/usage`, { waitUntil: 'domcontentloaded' })
const status = res?.status() ?? 0
r.ok('the usage page answers (sign-in, not an error)', status < 500 && (p.url().includes('/login') || status === 200), `${status} ${p.url().replace(a.base, '')}`)
const usage = await p.locator('body').innerText()
for (const re of NEVER) r.ok(`the usage page never says ${re}`, !re.test(usage))

for (const path of ['/pricing', '/']) {
  const got = await p.goto(`${a.base}${path}`, { waitUntil: 'domcontentloaded' })
  r.ok(`${path} answers 200`, got?.status() === 200)
  const text = await p.locator('body').innerText()
  for (const re of NEVER) r.ok(`${path} never says ${re}`, !re.test(text))
}
await b.close()
r.done()
