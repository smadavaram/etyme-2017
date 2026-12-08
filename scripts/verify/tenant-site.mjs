// Tenant site smoke (decisions 164, 167): the firm's page answers, an agency-first skin
// carries none of Etyme's palette, and nothing scrolls sideways at phone width.
//   node scripts/verify/tenant-site.mjs https://www.etyme.com --slug=tapin
// The surfaces this check opens, read by scripts/feature-map.ts.
export const ROUTES = ['/site/[slug]']
import { args, browser, report, scrollsSideways, WIDTHS } from './lib.mjs'

// Etyme's own brand-kit colors (CLAUDE.md "Design system"), as rgb strings the browser reports.
const ETYME = ['#5228FF', '#4421D6', '#F0EEE6', '#FBFAF7', '#00C800']
const rgb = (h) => `rgb(${parseInt(h.slice(1, 3), 16)}, ${parseInt(h.slice(3, 5), 16)}, ${parseInt(h.slice(5, 7), 16)})`

const a = args()
const slug = a.slug ?? 'tapin'
const r = report('tenant-site')
const b = await browser()
for (const vp of WIDTHS) {
  const p = await b.newPage({ viewport: vp })
  const res = await p.goto(`${a.base}/site/${slug}`, { waitUntil: 'domcontentloaded' })
  r.ok(`/site/${slug} answers 200 at ${vp.width}`, res?.status() === 200, `status ${res?.status()}`)
  r.ok(`/site/${slug} does not scroll sideways at ${vp.width}`, !(await scrollsSideways(p)))
  // Decision 179: the rebuilt door. Line one is the reader's problem; each section offers at most one filled action, the hero exactly one.
  const door = await p.locator('.door[data-template][data-skin]').count()
  if (door) {
    const first = await p.evaluate(() => {
      const h = document.querySelector('main [data-door-section]')
      return { slot: h?.getAttribute('data-door-section'), problem: !!h?.querySelector('h1[data-problem]') }
    })
    r.ok(`the door opens on the problem line at ${vp.width}`, first.slot === 'hero' && first.problem, JSON.stringify(first))
    const counts = await p.evaluate(() => [...document.querySelectorAll('[data-door-section]')].map((s) => [s.getAttribute('data-door-section'), s.querySelectorAll('[data-primary]').length]))
    const hero = counts.find(([k]) => k === 'hero')?.[1]
    const over = counts.filter(([, n]) => n > 1).map(([k]) => k)
    r.ok(`exactly one primary action in the hero and at most one per section at ${vp.width}`, hero === 1 && over.length === 0, `hero ${hero}; over: ${over.join(' ')}`)
  } else r.skip(`the door opens on the problem line at ${vp.width}`, 'this deployment draws the earlier layouts')
  const skinned = await p.locator('[data-agency-first], .door').count()
  if (!skinned) { r.skip(`no Etyme palette in the skin at ${vp.width}`, 'this site has no agency-first skin yet'); await p.close(); continue }
  const used = await p.evaluate(() => {
    const seen = new Set()
    for (const el of document.querySelectorAll('[data-agency-first] *, .door *')) {
      const s = getComputedStyle(el)
      seen.add(s.color); seen.add(s.backgroundColor); seen.add(s.borderTopColor)
    }
    return [...seen]
  })
  const hits = ETYME.filter((h) => used.includes(rgb(h)))
  r.ok(`no Etyme palette in the skin at ${vp.width}`, hits.length === 0, hits.join(' '))
  await p.close()
}
await b.close()
r.done()
