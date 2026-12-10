// Shared by the saved screen walks (decision 187, skill etyme-screen-walk).
// A walk types, clicks and presses Save as a seat would, and proves each Save
// three ways: the sentence on the screen, the record after a reload, and the
// row read back through the page's own route (a GET, never a write).
//
// Never production. A walk refuses a production host before it opens a page.
// It opens no database client: the seat and the target records come from the
// environment, prepared by the seeded world before the walk (SETUP lives
// outside these files). A target picked as "the first row" is wrong by
// construction, so each walk names its record by id.
//
//   WALK_<SEAT>_EMAIL / WALK_<SEAT>_PASSWORD   the seat that signs in
//   WALK_<NAME>                                 the record the walk acts on
//
//   node scripts/verify/walk-timesheet.mjs http://localhost:3000
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { args, browser, report } from './lib.mjs'

const PRODUCTION = [/(^|\.)etyme\.com$/i, /etyme2040\.vercel\.app$/i]

export async function startWalk(name) {
  const a = args()
  const host = new URL(a.base).hostname
  if (PRODUCTION.some((re) => re.test(host))) {
    console.error(`RED  ${name} · refused: ${host} is production, and a walk that presses Save never runs there`)
    process.exit(2)
  }
  const r = report(name)
  const b = await browser()
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } })
  const shots = join('docs/screens', name)
  mkdirSync(shots, { recursive: true })
  let step = 0
  const w = {
    a, r, p,
    /** The id of the record this walk acts on, or a failed check saying it was not given. */
    target(key) {
      const v = process.env[`WALK_${key}`]
      if (!v) r.ok(`the walk was told which record to use (WALK_${key})`, false, 'not set: the walk never picks the first row')
      return v
    },
    async signIn(seat) {
      const email = process.env[`WALK_${seat}_EMAIL`]
      const password = process.env[`WALK_${seat}_PASSWORD`]
      if (!email || !password) { r.ok(`the ${seat} seat signs in`, false, `WALK_${seat}_EMAIL / _PASSWORD not set`); return false }
      await p.goto(`${a.base}/login`, { waitUntil: 'domcontentloaded' })
      await p.getByLabel('Email').fill(email)
      await p.locator('[data-door="continue"]').click()
      await p.getByLabel('Password').fill(password)
      await p.locator('[data-door="sign-in"]').click()
      await p.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 60000 }).catch(() => {})
      // The door passes through /choose and /setup on its way to the seat's desk; wait for the desk.
      await p.waitForURL((u) => u.pathname.startsWith('/dashboard'), { timeout: 30000 }).catch(() => {})
      const ok = !p.url().includes('/login')
      r.ok(`the ${seat} seat signs in`, ok, p.url().replace(a.base, ''))
      return ok
    },
    async open(path) {
      // A desk that polls never goes network-idle, so the page counts as open once it loaded;
      // idle is waited for briefly and never required.
      const res = await p.goto(`${a.base}${path}`, { waitUntil: 'load', timeout: 60000 }).catch(() => null)
      await p.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {})
      r.screen()
      await w.shot()
      const s = res?.status() ?? 0
      r.ok(`${path} opens for the seat`, s > 0 && s < 400 && !p.url().includes('/login'), String(s))
      return s > 0 && s < 400
    },
    // Each step is photographed at desktop width (1440) and at phone width (390), per the walk brief.
    async shot() {
      step++
      const n = String(step).padStart(2, '0')
      await p.screenshot({ path: join(shots, `${n}-1440.png`), fullPage: true }).catch(() => {})
      await p.setViewportSize({ width: 390, height: 844 }).catch(() => {})
      await p.screenshot({ path: join(shots, `${n}-390.png`), fullPage: true }).catch(() => {})
      await p.setViewportSize({ width: 1440, height: 900 }).catch(() => {})
    },
    /** Types into the field a person reads by its label. A missing field is a gap, never a shortcut. */
    async fill(label, value) {
      // The exact label first, so "Supplier" is never a search box whose label merely contains the word.
      let f = p.getByLabel(label, { exact: true }).first()
      if (!(await f.count())) f = p.getByLabel(label).first()
      const there = await f.count()
      r.ok(`the screen has a field for ${label}`, there > 0, there ? '' : 'gap: no such field on the screen')
      if (!there) return false
      const tag = await f.evaluate((el) => el.tagName.toLowerCase())
      if (tag === 'select') await f.selectOption({ label: String(value) }).catch(() => f.selectOption(String(value)))
      else if ((await f.getAttribute('type')) === 'file') await f.setInputFiles(String(value))
      else if ((await f.getAttribute('type')) === 'checkbox') await f.check()
      else await f.fill(String(value))
      return true
    },
    /** Presses the button a person would, then waits for the sentence that says it was saved. */
    async save(button, sentence, scope = p) {
      const btn = scope.getByRole('button', { name: button }).first()
      const there = await btn.count()
      r.ok(`the screen has a ${button} button`, there > 0, there ? '' : 'gap: no such button on the screen')
      if (!there) return false
      // A button drawn but not pressable (disabled, covered) is a failed check with a closing line, never a crash.
      const pressed = await btn.click({ timeout: 15000 }).then(() => true, (e) => String(e.message ?? e).split('\n')[0])
      if (pressed !== true) { await w.shot(); r.ok(`the ${button} button can be pressed`, false, (await btn.isDisabled().catch(() => false)) ? 'drawn disabled' : pressed); return false }
      const said = await p.getByText(sentence).first().waitFor({ timeout: 20000 }).then(() => true, () => false)
      await w.shot()
      r.saved()
      r.ok(`after ${button}, the screen says so`, said, said ? '' : `no sentence matching ${sentence}`)
      return said
    },
    /** Proof two: the record is still there after a reload. */
    async onReload(text) {
      await p.reload({ waitUntil: 'load' })
      await p.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {})
      const seen = await p.getByText(text).first().waitFor({ timeout: 15000 }).then(() => true, () => false)
      r.ok('after a reload, the saved record reads the same', seen, seen ? '' : `no ${text} after reload`)
    },
    /** Proof three: the row, read through the page's own route with a GET. */
    async row(api, holds, label) {
      const res = await p.request.get(`${a.base}${api}`)
      let body = null
      try { body = await res.json() } catch {}
      const ok = res.status() === 200 && body !== null && Boolean(holds(body))
      r.ok(`the row: ${label}`, ok, `${res.status()} ${api}`)
    },
    /** A form the plan names that no screen offers yet: a failed check, so the walk is never green over it. */
    gap(label, why) { r.ok(label, false, `gap: ${why}`) },
    async done() { await b.close(); return r.done() },
  }
  return w
}
