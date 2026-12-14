// Decision 194, Gate 1: one hire walked to pay on SCREENS, as real seats, on the local seeded world.
// Each step is typed and clicked on the screen a person uses; a step that cannot be done on the screen
// is a defect (step, seat, what happened), never written around. Steps after a failed one are "not reached".
// Local only: walk-lib refuses production, and the tie-out refuses any database not on this machine.
//
//   DATABASE_URL=postgresql://...@localhost/etyme_walks node scripts/verify/local-walk-setup.mjs --fresh \
//     --exec='WALK_TIE_DB=$TIE node scripts/verify/walk-hire-to-pay.mjs $WALK_BASE --run=1'
export const ROUTES = ['/dashboard/requirements', '/dashboard/submissions', '/dashboard/timesheets', '/dashboard/invoices/[id]', '/dashboard/ap', '/dashboard/settings/billing']
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { createHmac } from 'node:crypto'
import { join } from 'node:path'
import { startWalk } from './walk-lib.mjs'
import { tieOut } from '../walk-world/tie-out.mjs'

// Each run keeps its own screenshots: --run=N names it, else the first run-N folder not yet taken,
// so a second run never writes over the first.
const RUN = process.argv.find((a) => a.startsWith('--run='))?.split('=')[1]
  ?? String([...Array(1000).keys()].map((i) => i + 1).find((n) => !existsSync(`docs/screens/dec20/walk-hire-to-pay/run-${n}`)))
const DIR = `docs/screens/dec20/walk-hire-to-pay/run-${RUN}`
mkdirSync(DIR, { recursive: true })
const w = await startWalk(`dec20/walk-hire-to-pay/run-${RUN}`)
const p = w.p
const TITLE = `Data engineer, walk ${RUN}`
const BILL = '110', PAY_BAND_LOW = '90', PAY = '70'
const MIN_YEARS = '10'
// The week walked: the latest full week (Sunday to Saturday) that is over and sits inside one month,
// so it is one billing period and bills as one line (lead's ruling, 2026-12-10: picked by date).
const sun = new Date(); sun.setUTCHours(0, 0, 0, 0); sun.setUTCDate(sun.getUTCDate() - sun.getUTCDay() - 7)
while (sun.getUTCMonth() !== new Date(sun.getTime() + 6 * 86400000).getUTCMonth()) sun.setUTCDate(sun.getUTCDate() - 7)
const START = sun.toISOString().slice(0, 10)
const steps = []
let stopped = null

// Every step's screen at desktop (1440) and phone (390) width; the walk goes on at 1440.
async function shot(name) {
  await p.screenshot({ path: join(DIR, `${name}.png`), fullPage: true }).catch(() => {})
  await p.setViewportSize({ width: 390, height: 844 }).catch(() => {})
  await p.waitForTimeout(300)
  await p.screenshot({ path: join(DIR, `${name}-390.png`), fullPage: true }).catch(() => {})
  await p.setViewportSize({ width: 1440, height: 900 }).catch(() => {})
}
async function as(seat) { await p.context().clearCookies(); return w.signIn(seat) }
async function go(path) { await p.goto(`${w.a.base}${path}`, { waitUntil: 'load', timeout: 60000 }).catch(() => {}); await p.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {}) }
const see = (re, t = 20000) => p.getByText(re).first().waitFor({ timeout: t }).then(() => true, () => false)
const click = (role, name, t = 10000) => p.getByRole(role, { name }).first().click({ timeout: t }).then(() => true, () => false)

async function step(name, seat, fn) {
  if (stopped) { steps.push({ name, seat, result: 'not reached', detail: `stopped at ${stopped}` }); return }
  let detail = ''
  let ok = false
  try { const r = await fn(); ok = r === true || r?.ok === true; detail = typeof r === 'object' && r ? r.detail ?? '' : '' } catch (e) { detail = String(e.message ?? e).split('\n')[0] }
  await shot(name)
  w.r.ok(`${name} (${seat})`, ok, detail)
  steps.push({ name, seat, result: ok ? 'done on screen' : 'DEFECT', detail })
  if (!ok) stopped = name
}

const ctx = {}

await step('01-job-request', 'Hiring manager (client)', async () => {
  if (!(await as('HIRING_MANAGER'))) return { detail: 'sign-in failed' }
  await go('/dashboard/requisitions')
  if (!(await click('button', /^Raise one$/))) return { detail: 'no Raise one button' }
  await w.fill('Job', TITLE)
  await w.fill('For how long (months)', '6')
  await w.fill('Rate from ($/hr)', PAY_BAND_LOW)
  await w.fill('Up to ($/hr)', '120')
  await w.fill('Hours a week', '40')
  await w.fill('Skills it needs (comma separated)', 'SQL, Spark, Airflow')
  await w.fill('Needed by', process.env.WALK_START)
  const cc = p.getByLabel('Which cost center pays for it').first()
  if (await cc.count()) await cc.selectOption({ label: 'TBC-5100 · Data Platform' }).catch(() => {})
  const site = p.getByLabel('Site', { exact: true }).first()
  if (await site.count()) { const v = await site.locator('option:not([value=""])').nth(0).getAttribute('value').catch(() => null); if (v) await site.selectOption(v) }
  await p.getByRole('radio', { name: 'Remote' }).first().check().catch(() => p.getByText('Remote', { exact: true }).first().click().catch(() => {}))
  // Step 2 lives on the same form: the job is sent to the supplier by name.
  const box = p.locator('label', { hasText: process.env.WALK_SUPPLIER_NAME }).locator('input[type=checkbox]').first()
  ctx.sentOnForm = Boolean(await box.count())
  if (ctx.sentOnForm) await box.check()
  await w.fill('What the work is, day to day', 'Builds and runs the nightly data pipelines for the finance team.')
  await w.fill('Why it is needed — a new project, a backfill, or extra hands', 'Backfill for the finance data team')
  // Decision 207: the job asks more verified years than are on her record, and a background check side by side
  // with the I-9, so the start gate holds the activation and its own forms are filled on the screen at step 05.
  await w.fill('Minimum years of experience', MIN_YEARS)
  await p.getByLabel('Background check').first().selectOption({ label: 'Side by side with the I-9' })
  await shot('01-job-request-form')
  if (!(await click('button', /^Raise job request$/))) return { detail: 'Raise job request could not be pressed' }
  const ok = await see(TITLE)
  return { ok, detail: ok ? '' : ((await p.locator('.text-etyme-attention').first().textContent().catch(() => '')) || 'the job is not listed after Raise') }
})

await step('02-send-to-supplier', 'Hiring manager (client)', async () => {
  if (!ctx.sentOnForm) return { detail: `${process.env.WALK_SUPPLIER_NAME} was not offered under "Send the job to" on the job request form` }
  await go('/dashboard/requisitions')
  const ok = await see(TITLE)
  return { ok, detail: 'sent from the job request form' }
})

await step('03-submission', 'Supplier owner', async () => {
  if (!(await as('OWNER'))) return { detail: 'sign-in failed' }
  await go('/dashboard/requirements')
  await shot('03-supplier-jobs')
  if (!(await p.getByText(TITLE).first().click({ timeout: 15000 }).then(() => true, () => false))) return { detail: 'the job the client sent is not on the supplier\'s Jobs list' }
  await p.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {})
  ctx.jobId = (p.url().match(/requirements\/([^/?#]+)/) ?? [])[1]
  const who = process.env.WALK_WORKER_NAME
  async function putForward(tag) {
    if (!(await click('link', /^Put forward$/))) return 'no Put forward on the job the client sent'
    const sel = p.getByLabel('Consultant *').first()
    await sel.waitFor({ timeout: 30000 }).catch(() => {})
    const opt = await sel.locator('option', { hasText: who }).first().getAttribute('value').catch(() => null)
    if (!opt) return `${who} is not offered under Consultant`
    await sel.selectOption(opt)
    await w.fill('Rate *', BILL)
    await w.fill('Cover note', 'Five years of pipeline work; available on the start date.')
    await shot(`03-submission-form${tag}`)
    if (!(await click('button', /^Submit (consultant|with this reason)$/))) return 'Submit consultant could not be pressed'
    const reason = await p.getByLabel('Reason to go ahead *').first().isVisible().catch(() => false)
    if (reason) { await w.fill('Reason to go ahead *', 'The client asked for this person by name.'); await click('button', /^Submit with this reason$/) }
    // Proof is the row on the job's own list, never the "Submitted" filter chip, which reads the same whatever happened.
    for (let i = 0; i < 20; i++) {
      const on = await p.request.get(`${w.a.base}/api/submissions?limit=200`).then((r) => r.json()).catch(() => null)
      const rows = on?.data?.submissions ?? on?.data ?? []
      if ((Array.isArray(rows) ? rows : []).some((r) => JSON.stringify(r).includes(who) && JSON.stringify(r).includes(TITLE))) return true
      if (await p.getByText(/asked to approve being sent/).first().isVisible().catch(() => false)) return 'ASKED'
      await p.waitForTimeout(1000)
    }
    const said = (await p.locator('.fixed').first().innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 300)
    return `no submission on the job after Submit; the form says: ${said}`
  }
  let sent = await putForward('')
  if (sent === 'ASKED') {
    // Decision 215 R2b: she is a bench consultant, not the supplier's employee, so the hop to the client goes
    // only on her own yes. She gives it on her page; then the supplier sends her again.
    await shot('03-hop-asked')
    if (!(await as('WORKER'))) return { detail: 'the worker could not sign in to answer the ask' }
    await go('/dashboard/my-page')
    const line = p.locator('[data-hop]', { hasText: TITLE }).first()
    if (!(await line.getByRole('button', { name: /^Approve$/ }).click({ timeout: 15000 }).then(() => true, () => false))) return { detail: `no Approve on ${who}'s page for ${TITLE}` }
    if (!(await p.getByRole('status').first().waitFor({ timeout: 15000 }).then(() => true, () => false))) return { detail: 'no sentence after Approve' }
    await shot('03-hop-approved')
    if (!(await as('OWNER'))) return { detail: 'sign-in failed' }
    await go('/dashboard/requirements')
    if (!(await p.getByText(TITLE).first().click({ timeout: 15000 }).then(() => true, () => false))) return { detail: 'the job is gone from the supplier\'s Jobs list after her yes' }
    await p.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {})
    sent = await putForward('-again')
  }
  return sent === true ? { ok: true, detail: `${who} at $${BILL}/h` } : { detail: sent === 'ASKED' ? `still waiting on ${who}'s yes after she approved` : sent }
})

await step('04-award', 'Hiring manager (client)', async () => {
  if (!(await as('HIRING_MANAGER'))) return { detail: 'sign-in failed' }
  await go('/dashboard/submissions')
  // The list pages at 20; the hiring manager searches for the job as a person would.
  await p.getByPlaceholder(/^Search by consultant/).first().fill(TITLE).catch(() => {})
  // Decision 215: a bench consultant's name shows once the client accepts the non-solicit on the row.
  const held = p.locator('tr', { hasText: TITLE }).filter({ hasText: 'I accept this for my firm' }).first()
  if (await held.count()) {
    await held.getByLabel('I accept this for my firm').check()
    await held.getByRole('button', { name: /^Accept and see details$/ }).click({ timeout: 10000 }).catch(() => {})
    await p.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {})
    await shot('04-terms-accepted')
  }
  const row = p.locator('tr', { hasText: process.env.WALK_WORKER_NAME }).filter({ hasText: TITLE }).first()
  await row.waitFor({ timeout: 20000 }).catch(() => {})
  if (!(await row.count())) return { detail: `the client does not see ${process.env.WALK_WORKER_NAME} on ${TITLE}` }
  if (!(await row.getByRole('button', { name: /^Place$/ }).first().click({ timeout: 10000 }).then(() => true, () => false))) return { detail: 'no Place button on the row' }
  await w.fill('Bill rate ($/hr)', BILL)
  await w.fill('Start date', START)
  const under = p.getByLabel('The work is already under way').first()
  if (await under.count()) { await under.check(); await w.fill('Why it started before the award', 'She started on the client\'s word while the paper was signed.') }
  await shot('04-award-form')
  const dialog = p.locator('h3', { hasText: /^Place / }).locator('xpath=..')
  if (!(await dialog.getByRole('button', { name: /^Place( with this reason)?$/i }).first().click({ timeout: 10000 }).then(() => true, () => false))) return { detail: 'Place could not be pressed' }
  const ok = await see(/is placed|placed/i)
  ctx.contractId = await p.request.get(`${w.a.base}/api/submissions?requirementId=${ctx.jobId}`).then((r) => r.json()).then((b) => JSON.stringify(b).match(/"sellContractId":"([^"]+)"/)?.[1]).catch(() => null)
  return { ok, detail: ok ? '' : ((await dialog.textContent().catch(() => '')) ?? '').slice(0, 200) }
})

await step('05-contract-so-po', 'Owner, HR, then contract manager (supplier)', async () => {
  // The SO came with the award (bill rate, monthly bill plan, net 30 read on the drawer). The buy side of a
  // W2 line is her pay, stated on the terms page by the firm that pays her (a W2 line has no PO).
  if (!(await as('OWNER'))) return { detail: 'sign-in failed' }
  const list = await p.request.get(`${w.a.base}/api/submissions?limit=200`).then((r) => r.json()).catch(() => null)
  ctx.submissionId = (list?.data?.submissions ?? list?.submissions ?? []).find((x) => JSON.stringify(x).includes(process.env.WALK_WORKER_NAME) && JSON.stringify(x).includes(TITLE))?.id
  if (!ctx.submissionId) return { detail: 'the supplier cannot find its own submission on the job' }
  await go(`/dashboard/submissions/${ctx.submissionId}/terms`)
  await see(/State the terms|Change the terms/, 30000)
  await p.getByLabel('Employee of the firm (W2)').first().check().catch(() => {})
  await w.fill('Pay, dollars per hour', PAY)
  await shot('05a-terms-form')
  if (!(await click('button', /^(Set the pay|Send the terms)$/))) return { detail: 'Set the pay could not be pressed' }
  if (!(await see(new RegExp(`\\$${PAY}`)))) return { detail: 'the terms page does not read the pay after Set the pay' }
  await shot('05a-terms-saved')
  if (await see(/has not agreed/, 3000)) {
    if (!(await as('WORKER'))) return { detail: 'worker sign-in failed' }
    await go(`/dashboard/submissions/${ctx.submissionId}/terms`)
    if (!(await click('button', /^Yes, I agree these terms$/, 20000))) { await shot('05b-worker-terms'); return { detail: 'the worker has no Yes, I agree these terms button on her terms page' } }
    if (!(await see(/agreed/i))) return { detail: 'no sentence after the worker agreed' }
    await shot('05b-worker-agreed')
  }
  if (!(await as('CONTRACT_MANAGER'))) return { detail: 'contract manager sign-in failed' }
  await go('/dashboard/contracts')
  const row = p.locator('tr', { hasText: process.env.WALK_WORKER_NAME }).filter({ hasText: `$${BILL}/hr` }).filter({ hasText: 'Draft' }).first()
  await row.waitFor({ timeout: 20000 }).catch(() => {})
  if (!(await row.count())) return { detail: `no draft sell contract for ${process.env.WALK_WORKER_NAME} at $${BILL}/hr` }
  await row.getByText(process.env.WALK_WORKER_NAME).first().click()
  await p.waitForURL(/placements\/[^/?#]+/, { timeout: 20000 }).catch(() => {})
  ctx.contractId = (p.url().match(/placements\/([^/?#]+)/) ?? [])[1]
  await go(`/dashboard/contracts?open=${ctx.contractId}`)
  await see(/Sales order/i, 30000)
  await shot('05c-contract-drawer')
  // Decision 207: the start gate names what it waits on and draws one form for each. The forms are HR's
  // (the route asks for the seat that records the I-9), so HR fills and saves each, then the contract manager activates.
  ctx.startGate = []
  if (await see(/Only a seat that records the I-9|cannot start:/, 5000)) {
    if (!(await as('HR'))) return { detail: 'HR sign-in failed' }
    await go(`/dashboard/contracts?open=${ctx.contractId}`)
    await see(/Sales order/i, 30000)
    await see(/cannot start:/, 20000)
    await shot('05d-hr-start-gate')
    // HR records the start facts on its own drawer (the panel draws them without an Activate button).
    // A missing form is a defect of this step; no other seat stands in for HR.
  for (const [title, fill] of [
    ['Record verified experience', async (f) => { await f.getByLabel('Years verified').fill(MIN_YEARS) }],
    ['HR decides on the background check', async (f) => { await f.getByLabel('HR decision on the result').selectOption({ label: 'Go ahead' }) }],
    ['Record the I-9 sections', async (f) => { await f.getByLabel('Section 1 completed on').fill(process.env.WALK_DATE) }],
  ]) {
    const form = p.getByText(title, { exact: true }).first().locator('xpath=..')
    if (!(await form.waitFor({ timeout: 5000 }).then(() => true, () => false))) continue
    await fill(form)
    if (!(await form.getByRole('button', { name: /^Save$/ }).click({ timeout: 10000 }).then(() => true, () => false))) return { detail: `${title}: Save could not be pressed` }
    await p.waitForTimeout(1500)
    const said = (await form.innerText().catch(() => '')).split('\n').filter((l) => /saved|recorded|verified|decid|not /i.test(l) && l !== title).pop() ?? ''
    ctx.startGate.push(`${title}: ${said || '(no sentence)'}`)
    await shot(`05d-${ctx.startGate.length}-start-fact-saved`)
  }
  if (!ctx.startGate.length) {
    const drawer = p.getByText(/^Key details$/i).first().locator('xpath=ancestor::div[contains(@class,"fixed")][1]')
    return { detail: `no start-gate form on HR's drawer: ${((await drawer.innerText().catch(() => '')).match(/CONTRACT LIFECYCLE([\s\S]{0,500})/i) ?? [])[1]?.replace(/\n+/g, ' ') ?? '(no lifecycle section)'}` }
  }
  if (!(await as('CONTRACT_MANAGER'))) return { detail: 'contract manager sign-in failed' }
  await go(`/dashboard/contracts?open=${ctx.contractId}`)
  await see(/Sales order/i, 30000)
  }
  if (await p.getByLabel('Why start anyway').count()) await w.fill('Why start anyway', 'She started on the client\'s word; the papers are with HR.')
  if (!(await click('button', /^Activate( with a reason)?$/i, 15000))) {
    const drawer = p.getByText(/^Key details$/i).first().locator('xpath=ancestor::div[contains(@class,"fixed")][1]')
    return { detail: `no Activate button: ${((await drawer.innerText().catch(() => '')).match(/CONTRACT LIFECYCLE([\s\S]{0,400})/) ?? [])[1]?.replace(/\n+/g, ' ') ?? ''}` }
  }
  const ok = await see(/Contract activated/i)
  const refused = ok ? '' : ((await p.getByText(/cannot start/i).first().textContent().catch(() => '')) || 'no Contract activated sentence')
  return { ok, detail: ok ? `SO $${BILL}/h monthly net 30; pay $${PAY}/h W2; start gate (HR): ${ctx.startGate.join(' / ') || 'nothing asked'}` : `${refused} [start gate: ${ctx.startGate.join(' / ')}]` }
})

await step('06-worker-files-week', 'Worker', async () => {
  if (!(await as('WORKER'))) return { detail: 'sign-in failed' }
  await go('/dashboard/timesheets')
  if (!(await click('button', /^\+ New$/, 30000))) {
    // The page draws + New only when the route's filing.may is true; say what the route said instead.
    const body = await p.request.get(`${w.a.base}/api/timesheets`).then(async (r) => ({ status: r.status(), json: await r.json().catch(() => null) })).catch(() => null)
    const filing = body?.json?.data?.filing
    const says = filing ? (filing.may ? 'the route says she may file; the page did not draw the button' : filing.says ?? 'the route gave no reason') : `the route answered ${body?.status ?? 'nothing'}: ${body?.json?.error?.message ?? ''}`
    return { detail: `no + New button to file a week. Filing says: ${says}` }
  }
  const sel = p.locator('select').filter({ has: p.locator('option', { hasText: 'Choose a placement' }) }).first()
  await sel.waitFor({ timeout: 15000 }).catch(() => {})
  const labels = await sel.locator('option:not([value=""])').allInnerTexts().catch(() => [])
  const values = await sel.locator('option:not([value=""])').evaluateAll((o) => o.map((x) => x.value)).catch(() => [])
  // A person reads labels, not ids. Two placements that read the same cannot be told apart on the screen.
  const mine = labels[values.indexOf(ctx.contractId)]
  const twins = labels.filter((l) => l === mine).length
  w.r.ok('the worker can tell the new placement from her others on the Placement list', twins === 1, twins > 1 ? `defect: ${twins} choices read "${mine}"` : '')
  if (!mine) return { detail: 'the new placement is not offered to the worker' }
  await sel.selectOption(ctx.contractId)
  const weekSel = p.locator('label', { hasText: 'Week *' }).locator('xpath=following-sibling::select[1]').first()
  await weekSel.waitFor({ timeout: 10000 }).catch(() => {})
  const weeks = await weekSel.locator('option').evaluateAll((o) => o.map((x) => [x.value, x.textContent])).catch(() => [])
  ctx.weekStart = START
  if (!weeks.some(([v]) => v === START)) return { detail: `the week of ${START} is not offered (offered: ${weeks.map((x) => x[1]).join(' / ') || 'none'})` }
  await weekSel.selectOption(START)
  const grid = p.locator('label', { hasText: 'Hours per day' }).locator('xpath=following-sibling::div[1]')
  const boxes = grid.locator('input[type=number]')
  const n = await boxes.count()
  const labelled = (await boxes.evaluateAll((els) => els.map((e) => e.getAttribute('aria-label') || (e.labels && e.labels.length ? 'label' : '')))).filter(Boolean).length
  w.r.ok('each day box on the week form has a label a screen reader can read', n > 0 && labelled === n, labelled === n ? '' : `defect: ${n} day boxes, ${labelled} labelled`)
  for (let i = 1; i <= 5 && i < n; i++) await boxes.nth(i).fill('8')
  await shot('06-week-form')
  if (!(await click('button', /^Save the week$/))) return { detail: 'Save the week could not be pressed' }
  await p.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {})
  // Saved, then sent: the row's own Submit.
  await go('/dashboard/timesheets')
  const row = p.locator('tr', { hasText: process.env.WALK_WORKER_NAME }).filter({ hasText: 'OPEN' }).filter({ hasText: '40.0' }).first()
  if (!(await row.count())) return { detail: 'the saved week of 40 hours is not on the list' }
  if (!(await row.getByRole('button', { name: /Submit/ }).first().click({ timeout: 10000 }).then(() => true, () => false))) return { detail: 'no Submit on the saved week' }
  const ok = await see(/submitted|sent for approval/i)
  return { ok, detail: ok ? `40.0 h, week of ${START}` : 'no submitted sentence' }
})

async function signWeek(seat, act) {
  if (!(await as(seat))) return { detail: 'sign-in failed' }
  await go('/dashboard/timesheets')
  const row = p.locator('tr', { hasText: process.env.WALK_WORKER_NAME }).filter({ hasText: '40.0' }).filter({ has: p.getByRole('button', { name: act }) }).first()
  await row.waitFor({ timeout: 20000 }).catch(() => {})
  await shot(`${seat === 'HIRING_MANAGER' ? '07' : '08'}-timesheets`)
  if (!(await row.count())) {
    const why = await p.locator('tr', { hasText: process.env.WALK_WORKER_NAME }).filter({ hasText: '40.0' }).first().innerText().catch(() => '')
    return { detail: why ? `no ${act} button on the week: ${why.replace(/\s+/g, ' ').slice(0, 200)}` : 'the week of 40.0 hours is not on this seat\'s list' }
  }
  await row.getByRole('button', { name: act }).first().click()
  // A flagged week asks why before the yes.
  const why = p.getByLabel(/why|reason/i).first()
  if (await why.isVisible().catch(() => false)) { await why.fill('Checked against the project log.'); await click('button', act) }
  const ok = await see(/approved|accepted|signed/i)
  return { ok, detail: ok ? '' : 'no sentence after the yes' }
}
await step('07-client-approves', 'Hiring manager (client)', () => signWeek('HIRING_MANAGER', /^Approve/))
await step('08-supplier-accepts', 'AP & Payroll (supplier)', () => signWeek('PAYROLL', /^Accept/))

await step('09-bill-drawn', 'Accounts receivable (supplier)', async () => {
  if (!(await as('AR'))) return { detail: 'sign-in failed' }
  const list = await p.request.get(`${w.a.base}/api/timesheets`).then((r) => r.json()).catch(() => null)
  const rows = list?.data?.timesheets ?? list?.timesheets ?? list?.data ?? []
  const week = (Array.isArray(rows) ? rows : []).find((t) => JSON.stringify(t).includes(process.env.WALK_WORKER_NAME) && String(t.periodStart ?? '').startsWith(START) && Number(t.totalHours ?? t.hours) === 40)
  ctx.weekId = week?.id
  if (!ctx.weekId) return { detail: 'the AR seat cannot find the accepted week on its timesheet list' }
  await go(`/dashboard/weeks/${ctx.weekId}`)
  await see(/Bill/, 20000)
  if (!(await click('button', /^Bill this week$/, 20000))) {
    const says = await p.locator('.card', { hasText: /^Bill/ }).first().innerText().catch(() => '')
    return { detail: `no Bill this week button${says ? `: ${says.replace(/\s+/g, ' ').slice(0, 200)}` : ' and no Bill section on the week'}` }
  }
  const link = p.getByRole('link', { name: 'Open the bill' }).first()
  const ok = await link.waitFor({ timeout: 20000 }).then(() => true, () => false)
  if (!ok) return { detail: (await p.locator('[role=alert], .text-etyme-danger, .text-red-600').first().textContent().catch(() => '')) || 'no bill after Bill this week' }
  ctx.billId = ((await link.getAttribute('href')) ?? '').split('/').pop()
  ctx.billNumber = await p.request.get(`${w.a.base}/api/invoices/${ctx.billId}`).then((r) => r.json()).then((b) => (b.data ?? b).number ?? (b.data ?? b).invoice?.number).catch(() => null)
  return { ok: true, detail: ctx.billId }
})

await step('10-bill-sent', 'Accounts receivable (supplier)', async () => {
  await go(`/dashboard/invoices/${ctx.billId}`)
  await see(/\$/, 20000)
  await shot('10-bill-before-send')
  if (!(await click('button', /^Send/, 20000))) {
    const btns = (await p.getByRole('button').allInnerTexts().catch(() => [])).filter((t) => t.trim()).slice(0, 30).join(' # ')
    return { detail: `no Send button on the bill; buttons: ${btns}` }
  }
  const confirm = p.getByRole('button', { name: /^(Send it|Yes, send|Confirm)/ }).first()
  if (await confirm.isVisible().catch(() => false)) await confirm.click()
  const ok = await see(/sent/i)
  return { ok, detail: ok ? '' : 'no sent sentence' }
})

await step('11-invoice-receipt', 'AP clerk (client)', async () => {
  // The supplier is on Etyme, so its sent bill arrives as the client's invoice receipt by itself;
  // the typed-in form is for suppliers not on Etyme. The clerk opens it from Payables.
  if (!(await as('AP'))) return { detail: 'sign-in failed' }
  await go('/dashboard/ap')
  await click('button', /^AP$/)
  const num = ctx.billNumber
  const row = p.locator('tr', { hasText: num }).first()
  await row.waitFor({ timeout: 20000 }).catch(() => {})
  if (!(await row.count())) return { detail: `the sent bill ${num} is not on the client's Payables` }
  ctx.receiptRow = (await row.innerText()).replace(/\s+/g, ' ')
  await row.getByText(num).first().click()
  await p.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {})
  await see(/\$4,400|\$/, 20000)
  await shot('11-receipt-open')
  ctx.receiptPage = p.url().replace(w.a.base, '')
  ctx.receiptSays = (await p.locator('main').innerText().catch(() => '')).replace(/\s+/g, ' ')
  return { ok: true, detail: `${num} arrived: ${ctx.receiptRow}` }
})

await step('12-three-way-check', 'AP clerk (client)', async () => {
  // The payer checks the supplier's bank once, on the receipt, before any money leaves (decision 86).
  const bankCheck = p.getByRole('button', { name: 'They match: record the check' }).first()
  if (await bankCheck.isVisible().catch(() => false)) {
    await bankCheck.click()
    ctx.bankChecked = await see(/Bank details checked|checked/i, 15000)
    w.r.ok('the AP clerk records the supplier bank check on the invoice receipt', ctx.bankChecked, ctx.bankChecked ? '' : 'no checked sentence')
    await shot('12-bank-checked')
  }
  const says = ctx.receiptSays ?? ''
  const m = says.match(/(match|matched|three-way|checked against|signed hours)[^.]{0,160}\./i)
  await shot('12-three-way-check')
  console.log('RECEIPT_PAGE', ctx.receiptPage, says.slice(0, 1500))
  return { ok: Boolean(m) && !/does not match|held|mismatch/i.test(m?.[0] ?? ''), detail: m ? m[0] : 'the receipt page shows no three-way check result' }
})

await step('13-payment-run-draft', 'AP clerk (client)', async () => {
  await go('/dashboard/ap')
  await click('button', /^Payment runs/)
  await see(/Paying on|Runs|run/i, 15000)
  await shot('13-payment-runs')
  const date = p.getByLabel('Paying on').first()
  if (!(await date.count())) return { detail: `no Paying on field: ${(await p.locator('.panel').first().innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 200)}` }
  // A run pays only receipts due on or before "Paying on" (proposeRun in
  // lib/ap-delay). The receipt from step 12 falls due later than today, so
  // the clerk picks a pay day on or after its due date, read off the
  // screen's own "Looked at and left out" sentence, exactly as a person would.
  if (process.env.WALK_RUN_DUE_BY) await date.fill(process.env.WALK_RUN_DUE_BY)
  const assemble = p.getByRole('button', { name: /^Assemble a draft run$/ }).first()
  await p.waitForTimeout(1500)
  if (await assemble.isDisabled().catch(() => true)) {
    const body = await p.locator('body').innerText().catch(() => '')
    const due = body.match(/falls due (\d{4}-\d{2}-\d{2})/)
    if (due) { await date.fill(due[1]); await p.waitForTimeout(1500) }
  }
  // The route's own answer to the press, not a word on the page: the button's own label says "draft" too.
  const answered = p.waitForResponse((r) => r.url().includes('/api/ap/payment-runs') && r.request().method() === 'POST', { timeout: 20000 }).catch(() => null)
  if (!(await click('button', /^Assemble a draft run$/))) {
    const left = (await p.locator('.panel', { hasText: 'Looked at and left out' }).first().innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 300)
    return { detail: `Assemble a draft run could not be pressed: ${left || 'nothing proposed to pay'}` }
  }
  const r = await answered
  const body = r ? await r.json().catch(() => null) : null
  const ok = !!r && r.ok()
  await shot('13-draft-run')
  return { ok, detail: ok ? `draft run ${body?.data?.run?.id ?? body?.data?.id ?? ''}` : `the run was not assembled: ${body?.error?.message ?? (r ? `answered ${r.status()}` : 'no answer from the route')}` }
})

// A six-digit code from the app's key (RFC 6238: SHA-1, 30 s, six digits), never one already typed.
let appKey = '', lastStep = -1
function b32(t) { const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'; let bits = '', out = []; for (const ch of t.toUpperCase().replace(/[^A-Z2-7]/g, '')) bits += A.indexOf(ch).toString(2).padStart(5, '0'); for (let i = 0; i + 8 <= bits.length; i += 8) out.push(parseInt(bits.slice(i, i + 8), 2)); return Buffer.from(out) }
async function nextCode(key) {
  let st = Math.floor(Date.now() / 30000)
  if (st <= lastStep) { await p.waitForTimeout((lastStep + 1) * 30000 - Date.now() + 500); st = Math.floor(Date.now() / 30000) }
  lastStep = st
  const c = Buffer.alloc(8); c.writeBigUInt64BE(BigInt(st))
  const mac = createHmac('sha1', b32(key)).update(c).digest(); const o = mac[mac.length - 1] & 15
  return String((mac.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, '0')
}
await step('14-payment-run-approved', 'Second person (client)', async () => {
  // Only the AP Clerk and the Owner may approve a client's run (whoApprovesRuns), so the second person is the client's Owner.
  for (const seat of ['CLIENT_OWNER']) {
    if (!(await as(seat))) continue
    // SETUP on screen: the approver adds an authenticator app on Settings > Second check (a fresh sign-in allows the first one).
    await go('/dashboard/settings/second-check')
    if (!(await click('button', /^Add an authenticator app$/, 15000))) return { detail: `${seat} is not offered Add an authenticator app on Second check` }
    const keyText = await p.locator('p.font-mono').first().innerText({ timeout: 15000 }).catch(() => '')
    appKey = keyText.replace(/\s+/g, '')
    if (!appKey) return { detail: 'Second check showed no key for the authenticator app' }
    await p.getByLabel('Code from the app').first().fill(await nextCode(appKey))
    await click('button', /^Add the app$/)
    if (!(await see(/An authenticator app is added/, 15000))) return { detail: 'the authenticator app was not added on Second check' }
    await go('/dashboard/ap')
    await click('button', /^Payment runs/)
    await p.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {})
    if (await click('button', /^Approve it$/, 8000)) {
      // Record 86: approving a run asks the approver for a fresh second check, typed from her authenticator app.
      const box = p.getByLabel('Code from your authenticator app').first()
      if (!(await box.waitFor({ timeout: 15000 }).then(() => true, () => false))) {
        const asked = await p.getByRole('dialog').first().innerText().catch(() => '')
        return { detail: `the approver (${seat}) could not type a second-check code: ${asked.replace(/\s+/g, ' ').slice(0, 200)}` }
      }
      await box.fill(await nextCode(appKey))
      await shot('14-second-check')
      await click('button', /^Check the code$/)
      const ok = await see(/approved/i)
      return { ok, detail: `${seat}, after a fresh second check` }
    }
  }
  return { detail: 'no seat other than the AP clerk is offered Approve it on the draft run' }
})

const TODAY = new Date().toISOString().slice(0, 10)
await step('15-payment-recorded', 'AP clerk (client)', async () => {
  // The bank paid the approved run outside Etyme; the clerk marks it paid with the bank's reference.
  if (!(await as('AP'))) return { detail: 'sign-in failed' }
  await go('/dashboard/ap')
  await click('button', /^Payment runs/)
  await p.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {})
  // The run this walk approved, never a seeded one: the one the client's Owner (Walk Owner) approved and nobody paid yet.
  const run = p.locator('article', { hasText: 'approved by Walk Owner' }).filter({ has: p.getByLabel('Your payment reference') }).first()
  // The run card holds three forms; Mark it paid is the last ("Paid already? Mark it paid"), so its own fields are the last ones.
  const ref = run.getByLabel('Your payment reference').last()
  if (!(await ref.waitFor({ timeout: 15000 }).then(() => true, () => false))) return { detail: 'no Mark it paid form on the approved run' }
  await ref.fill(`BANK-WALK-${RUN}`)
  await run.getByLabel('Paid on').last().fill(TODAY)
  await shot('15-mark-paid-filled')
  if (!(await run.getByRole('button', { name: /^Mark it paid$/ }).first().click({ timeout: 10000 }).then(() => true, () => false))) return { detail: 'Mark it paid could not be pressed' }
  // Paid means the run's own chip reads paid, not the word somewhere on the page.
  const ok = await p.locator('article', { hasText: 'approved by Walk Owner' }).locator('.chip--verified', { hasText: /^paid$/ }).first().waitFor({ timeout: 20000 }).then(() => true, () => false)
  const said = await p.locator('article', { hasText: 'approved by Walk Owner' }).first().innerText().catch(() => '')
  const m = said.replace(/\s+/g, ' ').match(/[^.]{0,80}\bpaid\b[^.]{0,120}/i)
  return { ok: ok && !/refused|cannot|could not/i.test(m?.[0] ?? ''), detail: m ? m[0] : 'no paid sentence' }
})

await step('16-etyme-fee', 'Owner (supplier)', async () => {
  // Decision 210 (supersedes 175's flat 2%): Etyme's fee applies only where Etyme holds the client's MSP
  // seat the day a payment settles. This world seats no MSP at the client, so the settled payment must
  // carry no flow fee on the Owner's Plan & billing.
  if (!(await as('OWNER'))) return { detail: 'sign-in failed' }
  await go('/dashboard/settings/billing')
  await see(/Plan & billing/, 20000)
  const eyes = p.getByRole('button', { name: 'Show statement lines' })
  const n = await eyes.count()
  for (let i = 0; i < n; i++) await eyes.nth(0).click().catch(() => {})
  await shot('16-plan-billing')
  const says = (await p.locator('main').innerText().catch(() => '')).replace(/\s+/g, ' ')
  const fee = (Number(BILL) * 40 * 0.02).toFixed(2)
  const m = says.match(new RegExp(`[^.]{0,120}(flow fee|transaction fee)[^.]{0,120}`, 'i'))
  const charged = !!m && says.includes(`$${fee}`)
  ctx.feeSays = m ? m[0].slice(0, 160) : `no fee line on Plan & billing (${n} statements)`
  ctx.feeOk = !charged
  return { ok: ctx.feeOk, detail: charged ? `a $${fee} fee was charged on a flow no MSP runs: ${m[0].slice(0, 160)}` : `no flow fee on the settled $${(Number(BILL) * 40).toFixed(2)}: no MSP seat at the client (decision 210)` }
})

await step('17-monthly-statement', 'Owner (supplier)', async () => {
  // SETUP (decision 177, settled by the lead): the statement issues the day after the cycle ends, so a
  // Superadmin closes the running cycle early, a staff act on the record (CLOSE_FLOW_CYCLE, ledgered).
  const supplierId = process.env.WALK_SUPPLIER_ID
  if (!supplierId) return { detail: 'WALK_SUPPLIER_ID not set: the walk never picks the first row' }
  if (!(await as('STAFF'))) return { detail: 'SETUP: the Superadmin sign-in failed' }
  const closed = await p.request.post(`${w.a.base}/api/superadmin/platform-books`, { data: { act: 'CLOSE_FLOW_CYCLE', companyId: supplierId } })
  const fee0 = (Number(BILL) * 40 * 0.02).toFixed(2)
  if (!closed.ok()) {
    // Decision 210: no MSP seat at the client means nothing settled carries a fee, so there is no flow-fee
    // statement to issue. That refusal is the rule, and the Owner's Plan & billing must show no such fee.
    const why = (await closed.text()).slice(0, 160)
    if (closed.status() !== 409 || !/no flow fee to state/i.test(why)) return { detail: `SETUP: closing the cycle was refused (${closed.status()}): ${why}` }
    if (!(await as('OWNER'))) return { detail: 'sign-in failed' }
    await go('/dashboard/settings/billing')
    await see(/Plan & billing/, 20000)
    await shot('17-no-flow-fee-statement')
    const says = (await p.locator('main').innerText().catch(() => '')).replace(/\s+/g, ' ')
    const carries = /flow fee/i.test(says) && says.includes(`$${fee0}`)
    return { ok: !carries, detail: carries ? `a $${fee0} flow fee shows on Plan & billing for a flow no MSP runs` : `no flow-fee statement: ${why.replace(/[{}"]/g, '').slice(0, 120)} (decision 210)` }
  }
  if (!(await as('OWNER'))) return { detail: 'sign-in failed' }
  await go('/dashboard/settings/billing')
  await see(/Statements/, 20000)
  const eye = p.getByRole('button', { name: 'Show statement lines' }).first()
  if (!(await eye.count())) return { detail: 'no statement on Plan & billing to open' }
  await eye.click()
  const ok = await p.locator('[data-statement-lines]').first().waitFor({ timeout: 10000 }).then(() => true, () => false)
  await shot('17-statement-open')
  const net = (await p.locator('[data-statement-lines]').first().innerText().catch(() => '')).replace(/\s+/g, ' ')
  const fee = (Number(BILL) * 40 * 0.02).toFixed(2)
  // Decision 210: no MSP seat at the client, so the statement carries no flow fee for this payment.
  const carries = /flow fee/i.test(net) && net.includes(`$${fee}`)
  return { ok: ok && /Net/.test(net) && !carries, detail: (carries ? `a $${fee} flow fee is on the statement of a flow no MSP runs; ` : '') + (net.slice(0, 160) || 'the statement lines did not open') }
})

const table = await tieOut(ctx, { BILL, PAY })
writeFileSync(join(DIR, 'tie-out.md'), [
  `# Hire to pay, run ${RUN}: tie-out from the records`,
  '',
  `Read from the local database after the walk. Step results are in steps.json beside this file.`,
  '',
  '| Step | Seat | Result | Detail |', '|---|---|---|---|',
  ...steps.map((s) => `| ${s.name} | ${s.seat} | ${s.result} | ${String(s.detail).replace(/\|/g, '/').slice(0, 160)} |`),
  '',
  table,
  '',
].join('\n'))
console.log('FIGURES', JSON.stringify(ctx.figures ?? null))
writeFileSync(join(DIR, 'steps.json'), JSON.stringify({ run: RUN, figures: ctx.figures ?? null, steps }, null, 2))
await w.done()
