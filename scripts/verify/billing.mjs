// Billing surfaces (decisions 175, 177): the Owner's usage page answers and never says "tokens";
// the public price pages never say "tokens" or name the marketplace partner. Read-only, signed out.
//   node scripts/verify/billing.mjs https://www.etyme.com
// The surfaces this check opens, read by scripts/feature-map.ts.
export const ROUTES = ['/dashboard/settings/usage', '/dashboard/settings/billing', '/dashboard/superadmin', '/pricing', '/']
import { args, browser, report } from './lib.mjs'

// The marketplace partner is never named in the repository: its name is held encoded.
const NEVER = [/\btokens?\b/i, new RegExp(Buffer.from('YXBwc3Vtbw==', 'base64').toString(), 'i')]

const a = args()
const r = report('billing')
const b = await browser()
const p = await b.newPage({ viewport: { width: 1440, height: 900 } })

// Signed out, the usage page answers by sending the visitor to sign in: never an error page.
const res = await p.goto(`${a.base}/dashboard/settings/usage`, { waitUntil: 'domcontentloaded' })
const status = res?.status() ?? 0
r.ok('the usage page answers (sign-in, not an error)', status < 500 && (p.url().includes('/login') || status === 200), `${status} ${p.url().replace(a.base, '')}`)
const usage = await p.locator('body').innerText()
for (const [i, re] of NEVER.entries()) r.ok(`the usage page never says ${i ? 'the marketplace partner' : 'tokens'}`, !re.test(usage))

// Decision 177: Plan & billing and the Superadmin pages send a signed-out visitor to sign in,
// and their routes refuse with 401 or 403, never data.
for (const path of ['/dashboard/settings/billing', '/dashboard/superadmin']) {
  const got = await p.goto(`${a.base}${path}`, { waitUntil: 'domcontentloaded' })
  const s = got?.status() ?? 0
  await p.waitForTimeout(1500)
  const shown = await p.locator('[data-books] table, [data-invoices]').count()
  r.ok(`${path} shows a signed-out visitor no books`, s < 400 && shown === 0, `${s} ${p.url().replace(a.base, '')}`)
}
for (const api of ['/api/settings/billing', '/api/superadmin/platform-books', '/api/superadmin/billing']) {
  const got = await p.request.get(`${a.base}${api}`, { maxRedirects: 0 })
  r.ok(`${api} refuses a signed-out caller`, [401, 403, 307, 302].includes(got.status()), String(got.status()))
}

for (const path of ['/pricing', '/']) {
  const got = await p.goto(`${a.base}${path}`, { waitUntil: 'domcontentloaded' })
  r.ok(`${path} answers 200`, got?.status() === 200)
  const text = await p.locator('body').innerText()
  for (const [i, re] of NEVER.entries()) r.ok(`${path} never says ${i ? 'the marketplace partner' : 'tokens'}`, !re.test(text))
}
await b.close()
r.done()
