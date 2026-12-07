// Signed-out LearnAI retest (decision 168): the door and the course page are public,
// the 3-hour split shows, a free lesson opens signed out with the not-saved bar, nothing says "no sign-in".
// The directory: both real courses, start links to sign-in, the Founder chip filters, no example shelf.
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
  // The directory (Sharath, 2026-12-07): both real courses, start links to sign-in, no example shelf.
  r.ok(`/learnai is a directory with the flagship course at ${w}`, (await p.locator('[data-course="ai-from-zero"]').count()) === 1)
  r.ok(`/learnai lists the founder course at ${w}`, (await p.locator('[data-course="founder"]').count()) === 1)
  r.ok(`/learnai shows the 3-hour split at ${w}`, /Levels 1–2 · about \d/.test(text) && /advanced: after the 3 hours/i.test(text))
  r.ok(`/learnai shows no example trainings, creators or ratings at ${w}`, !/Top creators|Create a training|Maya Okafor|Prompts That Work|★/.test(text))
  const starts = await p.locator('[data-start]').evaluateAll((as) => as.map((x) => x.getAttribute('href') ?? ''))
  r.ok(`every start link goes to sign-in and back to its course at ${w}`, starts.length >= 2 && starts.every((h) => h.startsWith('/login?') && decodeURIComponent(h).includes('next=/learn/')), `${starts.length} links`)
  // The chips filter in the browser: wait for the page to come alive before pressing one.
  await p.waitForLoadState('networkidle').catch(() => {})
  await p.locator('[data-chip="Founder"]').click()
  await p.locator('[data-course="ai-from-zero"]').waitFor({ state: 'detached', timeout: 10000 }).catch(() => {})
  r.ok(`the Founder chip shows only the founder course at ${w}`, (await p.locator('[data-course="ai-from-zero"]').count()) === 0 && (await p.locator('[data-course="founder"]').count()) === 1)

  res = await p.goto(`${a.base}/learn/${tenant}/${track}`, { waitUntil: 'domcontentloaded' })
  text = await p.locator('body').innerText()
  r.ok(`course page is public at ${w}`, res?.status() === 200 && !p.url().includes('/login'), p.url().replace(a.base, ''))
  r.ok(`course page shows "AI from Zero in 3 Hours" at ${w}`, text.includes('AI from Zero in 3 Hours'))
  r.ok(`course page shows "Advanced: after the 3 hours" at ${w}`, text.includes('Advanced: after the 3 hours'))
  r.ok(`course page shows lesson lengths at ${w}`, /about \d+ min/.test(text))
  r.ok(`course page says no "no sign-in" at ${w}`, !/no sign-in/i.test(text))

  // A free lesson opens signed out, with the not-saved bar (Sharath, 2026-12-07, amending 168).
  res = await p.goto(`${a.base}/learn/${tenant}/${track}/${lesson}`, { waitUntil: 'networkidle' })
  r.ok(`a free lesson opens signed out at ${w}`, res?.status() === 200 && !p.url().includes('/login'), p.url().replace(a.base, ''))
  const bar = p.locator('[data-not-saved]')
  await bar.waitFor({ timeout: 15000 }).catch(() => {})
  const barText = (await bar.count()) ? await bar.innerText() : ''
  r.ok(`the lesson shows the not-saved bar at ${w}`, /not signed in, so your progress isn.t saved/i.test(barText))
  const back = (await bar.count()) ? await bar.locator('a').getAttribute('href') : ''
  r.ok(`the bar's sign-in returns to the same lesson at ${w}`, !!back && back.startsWith('/login?') && decodeURIComponent(back).includes(`/${lesson}`), back ?? '')
  await p.close()
}
await b.close()
r.done()
