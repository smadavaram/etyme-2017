// Founder course string test (decision 171, validation gate 1). Read-only, signed out.
// The course page is public and lists the 22 lessons with lengths and no 3-hour split;
// a founder lesson opens signed out with the not-saved bar (free course, 168 amended); the directory lists the course.
//   node scripts/verify/founder-course.mjs https://www.etyme.com --tenant=tapin
// The surfaces this check opens, read by scripts/feature-map.ts.
export const ROUTES = ['/learnai', '/learn/[tenant]/[track]', '/learn/[tenant]/[track]/[lesson]']
import { args, browser, report, scrollsSideways, WIDTHS } from './lib.mjs'

const a = args()
const tenant = a.tenant ?? 'tapin'
const first = 'founder-1-1-1'
const r = report('founder-course')
const b = await browser()
for (const vp of WIDTHS) {
  const p = await b.newPage({ viewport: vp })
  const w = vp.width
  let res = await p.goto(`${a.base}/learnai`, { waitUntil: 'domcontentloaded' })
  let text = await p.locator('body').innerText()
  r.ok(`/learnai lists "Start Your AI Agency Tonight" at ${w}`, res?.status() === 200 && text.includes('Start Your AI Agency Tonight'))

  res = await p.goto(`${a.base}/learn/${tenant}/founder`, { waitUntil: 'domcontentloaded' })
  text = await p.locator('body').innerText()
  r.ok(`the founder course page is public at ${w}`, res?.status() === 200 && !p.url().includes('/login'), p.url().replace(a.base, ''))
  const lessons = await p.locator('[data-curriculum="founder"] [data-curriculum-lesson]').count()
  r.ok(`the course page lists the 22 lessons at ${w}`, lessons === 22, `${lessons} lessons`)
  r.ok(`the course page shows lesson lengths and a total at ${w}`, /about \d+ min/.test(text) && /22 lessons/.test(text))
  r.ok(`the course page shows no 3-hour split at ${w}`, !text.includes('AI from Zero in 3 Hours') && (await p.locator('[data-three-hour-split]').count()) === 0)
  r.ok(`the course page promises no income at ${w}`, !/guarantee|you will earn|passive income/i.test(text))
  r.ok(`the course page does not scroll sideways at ${w}`, !(await scrollsSideways(p)))

  res = await p.goto(`${a.base}/learn/${tenant}/founder/${first}`, { waitUntil: 'domcontentloaded' })
  r.ok(`a founder lesson opens signed out at ${w}`, !p.url().includes('/login') && res?.status() === 200, p.url().replace(a.base, ''))
  // The bar is drawn after the page wakes up in the browser: wait for it, never read too early.
  const bar = await p.getByText(/not signed in, so your progress isn.t saved/i).first().waitFor({ timeout: 15000 }).then(() => true, () => false)
  r.ok(`it says progress is not saved at ${w}`, bar)
  await p.close()
}
await b.close()
r.done()
