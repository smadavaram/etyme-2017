// Signed-out LearnAI retest (decision 168): the door and the course page are public,
// the 3-hour split shows, a lesson asks for sign-in, nothing says "no sign-in".
//   node scripts/verify/learnai.mjs https://www.etyme.com --track=non-it --lesson=nonit-1-1-2 --tenant=tapin
// The surfaces this check opens, read by scripts/feature-map.ts.
export const ROUTES = ['/learnai', '/learn/[tenant]/[track]', '/learn/[tenant]/[track]/[lesson]']
import { args, browser, report, scrollsSideways, WIDTHS } from './lib.mjs'

const a = args()
const track = a.track ?? 'non-it'
const lesson = a.lesson ?? 'nonit-1-1-2'
const tenant = a.tenant ?? 'tapin'
const r = report('learnai')
const b = await browser()
for (const vp of WIDTHS) {
  const p = await b.newPage({ viewport: vp })
  const w = vp.width
  let res = await p.goto(`${a.base}/learnai`, { waitUntil: 'domcontentloaded' })
  let text = await p.locator('body').innerText()
  r.ok(`/learnai is public at ${w}`, res?.status() === 200 && !p.url().includes('/login'), `status ${res?.status()}`)
  r.ok(`/learnai says no "no sign-in" at ${w}`, !/no sign-in/i.test(text))
  r.ok(`/learnai does not scroll sideways at ${w}`, !(await scrollsSideways(p)))

  res = await p.goto(`${a.base}/learn/${tenant}/${track}`, { waitUntil: 'domcontentloaded' })
  text = await p.locator('body').innerText()
  r.ok(`course page is public at ${w}`, res?.status() === 200 && !p.url().includes('/login'), p.url().replace(a.base, ''))
  r.ok(`course page shows "AI from Zero in 3 Hours" at ${w}`, text.includes('AI from Zero in 3 Hours'))
  r.ok(`course page shows "Advanced: after the 3 hours" at ${w}`, text.includes('Advanced: after the 3 hours'))
  r.ok(`course page shows lesson lengths at ${w}`, /about \d+ min/.test(text))
  r.ok(`course page says no "no sign-in" at ${w}`, !/no sign-in/i.test(text))

  await p.goto(`${a.base}/learn/${tenant}/${track}/${lesson}`, { waitUntil: 'domcontentloaded' })
  const url = new URL(p.url())
  r.ok(`a lesson asks for sign-in at ${w}`, url.pathname === '/login' && (url.searchParams.get('next') ?? '').includes(lesson), url.pathname + url.search)
  await p.close()
}
await b.close()
r.done()
