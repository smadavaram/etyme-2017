// The LearnAI learner flow, walked by doing (decisions 168, 158, 172, 173).
// A learner finds the course in the directory, opens the course page, gives her email,
// does the first lessons signed out, signs in and keeps them, finishes a chapter,
// submits a level project, a person grades it, and the completion lands on her record.
//
// Two variants:
//   Production, read only (the default): directory, course page, the email box (never sent),
//   the first lesson signed out (try-it and exercise pressed in the browser, nothing written),
//   and the sign-in page it leads to. No form is sent, no seat or row is made.
//     node scripts/verify/learner-flow.mjs https://www.etyme.com
//   Local, writing, on a throwaway copy of the seeded world only:
//     node scripts/verify/learner-flow.mjs http://localhost:3121 --write \
//       --db=postgresql://postgres:postgres@localhost:5432/<throwaway> --run=1 \
//       --capture=<file the local mail catcher writes> --cron=<the server's CRON_SECRET>
//   The local server runs with ETYME_STAFF_EMAILS=staff.grader@learner-flow.test, no model key,
//   and a mail catcher that answers for the provider so no letter leaves the machine.
//   The flags --write and --db refuse anything but localhost.
// The surfaces this check opens, read by scripts/feature-map.ts.
export const ROUTES = ['/learnai', '/learn/[tenant]/[track]', '/learn/[tenant]/[track]/[lesson]', '/login', '/dashboard/superadmin/grading', '/learn/[tenant]/credential/[id]']
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { args, browser, report, scrollsSideways } from './lib.mjs'

const require = createRequire(import.meta.url)
const a = args()
const WRITE = 'write' in a || process.argv.includes('--write')
const LOCAL = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(a.base)
if (WRITE && !LOCAL) { console.error('The writing walk runs on a local server only.'); process.exit(2) }
if (WRITE && !/@(localhost|127\.0\.0\.1):\d+\//.test(a.db ?? '')) { console.error('--db must be a local throwaway database.'); process.exit(2) }

const TENANT = a.tenant ?? 'tapin'
const TRACK = 'non-it'
const RUN = a.run ?? String(Date.now() % 100000)
const SHOTS = a.shots ?? 'docs/screens/learner-flow'
const PHONE = { width: 390, height: 844 }
const PASSWORD = 'learner-flow-local-7781'
const LEARNER = `lena.flow.${RUN}@visitors-mail.org`
const OTHER = `omar.flow.${RUN}@visitors-mail.org`
const GRADER = 'staff.grader@learner-flow.test'
const OWNER = 'course.owner@learner-flow.test'
// What a learner types into each try-it of chapter 1 (the lesson's starter text, if any, stays in front).
const TYPED = {
  'nonit-1-1-1': 'What should I cook for dinner tonight?',
  'nonit-1-1-2': 'When is the delivery van coming today?',
  'nonit-1-1-3': 'a great deal of written text.',
  'nonit-1-1-4': 'software',
  'nonit-1-1-5': 'morning I check the fridge temperature.',
  'nonit-1-1-6': 'does the steps of the job for me.',
}
const CH1 = Object.keys(TYPED)
const ANSWER = 'Each morning I read the walk-in fridge and write the reading on the list for Milo, then I check the date labels.'
const r = report(WRITE ? `learner-flow (local run ${RUN})` : 'learner-flow (read only)')
if (SHOTS && WRITE) mkdirSync(SHOTS, { recursive: true })
const shot = async (p, name) => { if (WRITE && SHOTS) await p.screenshot({ path: `${SHOTS}/${name}-390.png`, fullPage: false }) }

const db = WRITE ? new (require('@prisma/client').PrismaClient)({ datasourceUrl: a.db }) : null

// ── Setup on the throwaway world (local only) ─────────────────────────
// The course firm, its learning site and postal address; the two learners' accounts
// (sign-up is not walked here); the staff grader; the Owner's yes to the letter pack.
async function setup() {
  const argon2 = require('argon2')
  const hash = await argon2.hash(PASSWORD, { type: argon2.argon2id })
  let firm = await db.company.findFirst({ where: { slug: TENANT }, select: { id: true } })
  // SETUP: the local world gets the tenant slug and the plugin
  if (!firm) firm = await db.company.update({ where: { slug: 'world-brightmoor' }, data: { slug: TENANT, pluginsOn: ['TRAIN_TO_BENCH'] }, select: { id: true } })
  if (!(await db.companyAddress.findFirst({ where: { companyId: firm.id, kind: 'LEGAL' } }))) {
    // SETUP: the firm postal address mail needs
    await db.companyAddress.create({ data: { companyId: firm.id, kind: 'LEGAL', street: '12 Mill Road', city: 'Leeds', postalCode: 'LS1 4AB', country: 'GB' } })
  }
  for (const [name, email] of [['Lena Flow', LEARNER], ['Omar Flow', OTHER], ['Sam Grader', GRADER]]) {
    const had = await db.person.findFirst({ where: { primaryEmail: email }, select: { id: true } })
    if (had) continue
    // SETUP: learner accounts as candidate sign-up makes them (sign-up not walked)
    const person = await db.person.create({ data: { name, primaryEmail: email, passwordHash: hash, emailVerifiedAt: new Date() } })
    // A learner is shaped as candidate sign-up makes her (lib/password-door): her own consultant seat and an empty profile.
    if (email !== GRADER) {
      // SETUP: learner accounts
      await db.context.create({ data: { personId: person.id, type: 'CONSULTANT' } })
      // SETUP: learner accounts
      await db.consultantProfile.create({ data: { personId: person.id, skills: [], visibility: 'INTERNAL' } })
    }
  }
  // A seeded demo Owner never signs in with a password, so the walk seats its own Owner at the course firm.
  if (!(await db.person.findFirst({ where: { primaryEmail: OWNER } }))) {
    const seat = await db.context.findFirst({ where: { companyId: firm.id, revokedAt: null, role: { name: 'Owner' } }, select: { roleId: true, type: true } })
    // SETUP: the Owner seat on the local world
    const o = await db.person.create({ data: { name: 'Course Owner', primaryEmail: OWNER, passwordHash: hash, emailVerifiedAt: new Date() } })
    // SETUP: the Owner seat on the local world
    await db.context.create({ data: { personId: o.id, companyId: firm.id, type: seat.type, roleId: seat.roleId, grantReason: 'Owner seat for the local learner-flow walk' } })
  }
  return { firm: firm.id, owner: OWNER }
}

async function signIn(p, email) {
  await p.getByLabel('Email').fill(email)
  await p.locator('[data-door="continue"]').click()
  await p.getByLabel('Password').fill(PASSWORD)
  await p.locator('[data-door="sign-in"]').click()
  await p.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 120000 })
}

/** A lesson done the way a learner does it: type into the try-it and run it, then pick answers until one is right. */
async function doLesson(p, key, { tryIt = true } = {}) {
  await p.goto(`${a.base}/learn/${TENANT}/${TRACK}/${key}`, { waitUntil: 'networkidle', timeout: 180000 })
  let tried = null
  if (tryIt) {
    const box = p.getByLabel('Your text')
    const starter = await box.inputValue()
    await box.fill(`${starter}${TYPED[key]}`)
    await p.locator('button.learn-run[data-run]').click()
    await p.locator('[data-has-result="yes"]').waitFor({ timeout: 15000 })
    tried = (await p.locator('.learn-out li.learn-no').count()) === 0
  }
  const choices = p.locator('button.learn-choice')
  let right = false
  for (let i = 0; i < (await choices.count()) && !right; i++) {
    await choices.nth(i).click()
    right = (await choices.nth(i).getAttribute('data-state')) === 'right'
  }
  await p.waitForTimeout(400)
  return { tried, right }
}

const lessonPosts = (p) => { const seen = []; p.on('request', (q) => { if (q.method() !== 'GET' && /\/api\/learn\//.test(q.url())) seen.push(q.url()) }); return seen }

const b = await browser()
let failedAt = null
process.on('uncaughtException', () => {})
try {
const ctx = await b.newContext({ viewport: PHONE })
const p = await ctx.newPage()
const posts = lessonPosts(p)
const set = WRITE ? await setup() : null

// ── 1. The directory: search, filter, choose ──────────────────────────
let res = await p.goto(`${a.base}/learnai`, { waitUntil: 'networkidle', timeout: 180000 })
r.ok('1 the directory opens signed out', res?.status() === 200 && !p.url().includes('/login'))
r.ok('1 the directory does not scroll sideways at 390', !(await scrollsSideways(p)))
await p.locator('[data-directory-search]').fill('founder')
await p.locator('[data-course="ai-from-zero"]').waitFor({ state: 'detached', timeout: 10000 }).catch(() => {})
r.ok('1 searching "founder" leaves the founder course', (await p.locator('[data-course="founder"]').count()) === 1 && (await p.locator('[data-course="ai-from-zero"]').count()) === 0)
await p.locator('[data-directory-search]').fill('')
await p.locator('[data-chip="Worker"]').click()
await p.locator('[data-course="ai-from-zero"]').waitFor({ timeout: 10000 }).catch(() => {})
r.ok('1 the Worker chip shows AI from Zero', (await p.locator('[data-course="ai-from-zero"]').count()) === 1)
await shot(p, '01-directory')
const startNonIt = await p.locator('[data-start="non-it"]').getAttribute('href')
r.ok('1 choosing the Non-IT path leads to its course page, through sign-in for a visitor', !!startNonIt && decodeURIComponent(startNonIt).includes(`/learn/${TENANT}/${TRACK}`), startNonIt ?? '')

// ── 2. The course page, signed out ────────────────────────────────────
res = await p.goto(`${a.base}/learn/${TENANT}/${TRACK}`, { waitUntil: 'networkidle', timeout: 180000 })
r.ok('2 the course page opens signed out', res?.status() === 200 && !p.url().includes('/login'), p.url().replace(a.base, ''))
const ask = p.locator('[data-start-track="ask"]')
r.ok('2 the course page asks for an email to start', (await ask.count()) === 1)
const left = Number(await p.locator('[data-places-left]').getAttribute('data-places-left').catch(() => 'NaN'))
r.ok('2 the course page says how many free places are open', Number.isFinite(left), String(left))
await shot(p, '02-course-page')

if (!WRITE) {
  // ── 4 (read only). The first lesson, signed out: pressed in the browser, nothing written ──
  const first = await ask.getAttribute('data-first-lesson')
  const { tried, right } = await doLesson(p, first.split('/').pop())
  r.ok('4 the first lesson opens signed out and its try-it passes on a real answer', tried === true)
  r.ok('4 the exercise marks the right answer', right)
  const bar = p.locator('[data-not-saved]')
  r.ok('4 the lesson says progress is not saved', (await bar.count()) === 1)
  r.ok('4 signed out, the lesson sent nothing to any record', posts.length === 0, posts.join(', '))
  const back = await bar.locator('a').getAttribute('href')
  await p.goto(`${a.base}${back}`, { waitUntil: 'domcontentloaded' })
  r.ok('5 the bar opens sign-in, set to come back to the lesson', p.url().includes('/login') && decodeURIComponent(p.url()).includes(first), p.url().replace(a.base, ''))
  r.ok('5 the sign-in page asks for the email first', await p.getByLabel('Email').waitFor({ timeout: 20000 }).then(() => true, () => false))
  await b.close()
  process.exit(r.done() ? 1 : 0)
}

// ── 3. Email capture: the failure paths first, then her yes ────────────
const email = p.locator('#start-email')
const consent = ask.locator('input[type="checkbox"]').last()
const send = ask.locator('button[type="submit"]')
const leads = (e) => db.marketingLead.count({ where: { email: e } })
await email.fill('lena.flow@nowhere')
await consent.check()
await p.waitForTimeout(3000) // a person types; the door refuses a form sent faster
await send.click()
await p.locator('[data-start-track="ask"] [role="alert"]').waitFor({ timeout: 15000 })
const badSays = await p.locator('[data-start-track="ask"] [role="alert"]').innerText()
r.ok('3 an address that is not an email is refused in a sentence', /not an address/i.test(badSays) && /Nothing was saved/.test(badSays), badSays)
r.ok('3 the refused address wrote no lead', (await leads('lena.flow@nowhere')) === 0)
await shot(p, '03a-invalid-email')
await email.fill(LEARNER)
await consent.uncheck()
await send.click()
await p.waitForFunction(() => /Tick the box/.test(document.querySelector('[data-start-track="ask"] [role="alert"]')?.textContent ?? ''), null, { timeout: 15000 }).catch(() => {})
const tickSays = await p.locator('[data-start-track="ask"] [role="alert"]').innerText()
r.ok('3 the box left unticked is refused in a sentence', /Tick the box/.test(tickSays) && /Nothing was saved/.test(tickSays), tickSays)
r.ok('3 the box left unticked wrote no lead', (await leads(LEARNER)) === 0)
await shot(p, '03b-consent-unticked')

// The Owner's yes to the learner letter pack, so the inbox proof can run (decision 151). There is no screen for it yet: the route, as the Owner.
const owner = await b.newContext({ viewport: PHONE })
const op = await owner.newPage()
await op.goto(`${a.base}/login`, { waitUntil: 'networkidle', timeout: 180000 })
await signIn(op, set.owner)
const approve = await op.request.post(`${a.base}/api/letters/learner-sequence`, { data: { approve: true } })
r.ok('3 the course firm’s Owner approves the learner letter pack', approve.ok(), String(approve.status()))
await owner.close()

await consent.check()
await Promise.all([p.waitForURL(/\/learn\/tapin\/non-it\/nonit-1-1-1/, { timeout: 120000 }), send.click()])
r.ok('3 her yes starts the course on its first lesson', p.url().endsWith('/nonit-1-1-1'))
const lead = await db.marketingLead.findUnique({ where: { email: LEARNER } })
r.ok('3 the lead is on the record with the moment of her yes', !!lead?.consentAt, lead?.source ?? 'none')
const ledger = await db.automationLog.findMany({ where: { action: 'COURSE_DOOR_LEAD' }, select: { payload: true } })
r.ok('3 the ledger says she started the Non-IT track', ledger.some((x) => x.payload?.leadId === lead?.id && x.payload?.startedTrack === TRACK))

// ── Inbox proof (decision 158): the letters, as they would leave ───────
const capture = () => (a.capture && existsSync(a.capture) ? readFileSync(a.capture, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [])
const toHer = (x) => [].concat(x.body?.to ?? []).includes(LEARNER)
const run = await fetch(`${a.base}/api/letters/learner-sequence`, { method: 'POST', headers: { authorization: `Bearer ${a.cron}`, 'content-type': 'application/json' }, body: '{}' })
const runSays = await run.json().catch(() => null)
r.ok('3 the letter run answers', run.ok, JSON.stringify(runSays?.data ?? runSays))
const letters = capture().filter(toHer)
const confirmation = letters.find((x) => !/starting point/i.test(x.body.subject))
const starting = letters.find((x) => /starting point/i.test(x.body.subject))
r.ok('3 one confirmation letter was handed to the mail provider for her', !!confirmation, confirmation?.body?.subject ?? 'none')
r.ok('3 the starting-point letter names the first lesson and links the track', !!starting && starting.body.text.includes('"A chat that only answers"') && starting.body.text.includes(`/${TRACK}`), starting?.body?.subject ?? 'none')
r.ok('3 every letter to her carries a working stop link', letters.length > 0 && letters.every((x) => /\/api\/market\/course-door\/unsubscribe\?email=/.test(x.body.text)))
const legal = await db.companyAddress.findFirst({ where: { companyId: set.firm, kind: 'LEGAL' }, select: { street: true } })
r.ok('3 the starting-point letter carries the firm’s postal address from Settings', !!starting && !!legal && starting.body.text.includes(legal.street), legal?.street)
const mails = await db.mailSend.findMany({ where: { toAddresses: { has: LEARNER } }, select: { template: true, outcome: true } })
r.ok('3 the mail ledger holds both letters as sent', mails.filter((m) => m.outcome === 'SENT').length >= 2, mails.map((m) => `${m.template}:${m.outcome}`).join(', '))
const again = await fetch(`${a.base}/api/letters/learner-sequence`, { method: 'POST', headers: { authorization: `Bearer ${a.cron}` }, body: '{}' })
await again.json().catch(() => null)
r.ok('3 a second run sends her nothing new', capture().filter(toHer).length === letters.length)

// ── 4. The first lessons, signed out ───────────────────────────────────
for (const key of CH1.slice(0, 2)) {
  const { tried, right } = await doLesson(p, key)
  r.ok(`4 ${key}: the try-it passes on a real answer, signed out`, tried === true)
  r.ok(`4 ${key}: the exercise is answered right`, right)
}
const bar = p.locator('[data-not-saved]')
r.ok('4 the lesson says progress is not saved', (await bar.count()) === 1)
await shot(p, '04-first-lesson-signed-out')
const me = await db.person.findFirst({ where: { primaryEmail: LEARNER }, select: { id: true } })
r.ok('4 signed out, nothing was written to her record', posts.length === 0 && (await db.enrollment.count({ where: { personId: me.id } })) === 0, posts.join(', '))

// The course page, back again: Continue opens the next lesson, not the first again.
await p.goto(`${a.base}/learn/${TENANT}/${TRACK}`, { waitUntil: 'networkidle' })
r.ok('4 back on the course page, the same browser is told to continue', (await p.locator('[data-start-track="holder"]').count()) === 1)
await Promise.all([p.waitForURL(/\/nonit-1-1-\d/, { timeout: 60000 }), p.locator('[data-start-track="holder"] button').click()])
r.ok('4 Continue opens the next lesson she has not done', p.url().endsWith('/nonit-1-1-3'), p.url().replace(a.base, ''))

// ── 5. Sign in from the bar, and keep the lessons ─────────────────────
await p.goto(`${a.base}/learn/${TENANT}/${TRACK}/nonit-1-1-2`, { waitUntil: 'networkidle' })
await p.locator('[data-not-saved] a').click()
await p.waitForURL(/\/login/)
await shot(p, '05a-sign-in')
await signIn(p, LEARNER)
await p.waitForURL((u) => u.pathname.endsWith('/nonit-1-1-2'), { timeout: 120000 })
r.ok('5 sign-in brings her back to the lesson', p.url().endsWith('/nonit-1-1-2'))
await p.locator('[data-keep-offer]').waitFor({ timeout: 30000 }).catch(() => {})
const offer = (await p.locator('[data-keep-offer]').count()) ? await p.locator('[data-keep-offer]').innerText() : ''
r.ok('5 she is asked to keep the 2 lessons she did', /Keep the 2 lessons/.test(offer), offer.split('\n')[0])
await shot(p, '05b-keep-offer')
await p.locator('[data-keep-yes]').click()
await p.locator('[data-kept]').waitFor({ timeout: 15000 }).catch(() => {})
r.ok('5 the page says the 2 lessons are on her record now', /We kept 2 lessons/.test(await p.locator('[data-kept]').innerText().catch(() => '')))
await shot(p, '05c-kept')
const kept = await db.enrollment.findFirst({ where: { personId: me.id, trackKey: TRACK }, select: { id: true, progress: true, status: true } })
r.ok('5 the row holds both lessons', CH1.slice(0, 2).every((k) => kept?.progress?.done?.includes(k)), JSON.stringify(kept?.progress?.done ?? []))
await p.reload({ waitUntil: 'networkidle' })
r.ok('5 on reload there is no second offer and no not-saved bar', (await p.locator('[data-keep-offer]').count()) === 0 && (await p.locator('[data-not-saved]').count()) === 0)

// ── 6. The rest of chapter 1, signed in ────────────────────────────────
for (const key of CH1.slice(2)) {
  const { tried, right } = await doLesson(p, key)
  r.ok(`6 ${key}: try-it and exercise done signed in`, tried === true && right)
}
const ch1 = await db.enrollment.findUnique({ where: { id: kept.id }, select: { progress: true } })
r.ok('6 chapter 1 is done on her record', CH1.every((k) => ch1.progress.done.includes(k)), `${ch1.progress.done.length} done`)
await shot(p, '06-chapter-done')
// Not walked: the 50 later lessons and the two later levels' projects. They are written here so the walk
// reaches the level-1 project as the last thing standing (the same shortcut as learn-project-grading.spec).
{
  await p.goto(`${a.base}/learn/${TENANT}/${TRACK}`, { waitUntil: 'networkidle' })
  const lessonKeys = await p.locator('[data-curriculum-lesson]').evaluateAll((xs) => xs.map((x) => x.getAttribute('data-curriculum-lesson')))
  const projects = await p.locator('[data-curriculum-project]').evaluateAll((xs) => xs.map((x) => x.getAttribute('data-curriculum-project')))
  const g = await db.person.findFirst({ where: { primaryEmail: GRADER }, select: { id: true } })
  r.shortcut('later lessons', '50 lessons marked done, not clicked')
  // SHORTCUT: the 50 later lessons are marked done, not clicked
  await db.enrollment.update({ where: { id: kept.id }, data: { progress: { ...ch1.progress, done: [...new Set([...ch1.progress.done, ...lessonKeys])] } } })
  for (const key of projects.slice(1)) {
    const lv = key.replace(/^nonit-|-project$/g, '')
    r.shortcut('later projects', 'written to the record, not submitted on screen')
    // SHORTCUT: the two later levels' projects are written, not submitted on screen
    await db.projectSubmission.create({ data: { companyId: set.firm, personId: me.id, enrollmentId: kept.id, trackKey: TRACK, levelKey: lv, projectKey: key, answers: {}, status: 'CONFIRMED', submittedAt: new Date(), attempts: 1, score: 90, confirmedById: g.id, confirmedAt: new Date() } })
  }
  r.ok('6 (shortcut, written not walked) the later lessons and the two later projects', lessonKeys.length > 50 && projects.length === 3, `${lessonKeys.length} lessons, ${projects.length} projects`)
}

// ── 6. The level project: submit, the agent's draft alone, a score under the pass mark, again, confirmed ──
const PROJECT = 'nonit-simple-project'
await p.goto(`${a.base}/learn/${TENANT}/${TRACK}/${PROJECT}`, { waitUntil: 'networkidle', timeout: 180000 })
const n = await p.locator('[data-answer]').count()
for (let i = 0; i < n; i++) await p.locator(`[data-answer="${i}"]`).fill(`${ANSWER} Step ${i + 1}.`)
await shot(p, '07a-project')
await p.locator('[data-submit-project]').click()
await p.waitForFunction(() => /Submitted\. Waiting for a grade\./.test(document.querySelector('[data-submission-status]')?.textContent ?? ''), null, { timeout: 30000 }).catch(() => {})
r.ok('6 she submits the project and reads that it waits for a grade', (await p.locator('[data-submission-status]').innerText()) === 'Submitted. Waiting for a grade.')
let sub = await db.projectSubmission.findFirst({ where: { personId: me.id, projectKey: PROJECT }, orderBy: { submittedAt: 'desc' } })
r.ok('6 the submission row waits, with no model set up here', sub?.status === 'SUBMITTED' && sub?.agentScore === null, sub?.status)
// The agent's draft, as the gateway writes it where a model is set up.
r.shortcut('agent draft grade', 'no model locally; the draft is written')
// SHORTCUT: no model locally, so the agent draft grade is written
await db.projectSubmission.update({ where: { id: sub.id }, data: { status: 'AGENT_GRADED', agentScore: 92, agentFeedback: 'Clear steps from her own shift.', agentModel: 'draft', agentGradedAt: new Date() } })
await p.reload({ waitUntil: 'networkidle' })
r.ok('6 an agent’s draft reads as a draft waiting for a person', /draft grade of 92 is waiting for a person/.test(await p.locator('[data-submission-status]').innerText()))
r.ok('6 the agent’s draft alone does not complete the course', (await db.enrollment.findUnique({ where: { id: kept.id } })).status !== 'COMPLETED')
await shot(p, '07b-agent-draft')

const grader = await b.newContext({ viewport: PHONE })
const gp = await grader.newPage()
const grade = async (score) => {
  await gp.goto(`${a.base}/dashboard/superadmin/grading`, { waitUntil: 'networkidle', timeout: 180000 })
  const card = gp.locator(`[data-grade-card="${sub.id}"]`)
  await card.waitFor({ timeout: 30000 })
  await gp.locator('input[name="score"]').first().fill(String(score))
  await gp.locator(`[data-confirm-grade="${sub.id}"]`).click()
  await gp.locator('[data-queue-empty]').waitFor({ timeout: 30000 }).catch(() => {})
}
await gp.goto(`${a.base}/login`, { waitUntil: 'networkidle', timeout: 180000 })
await signIn(gp, GRADER)
await grade(55)
await shot(gp, '08a-grader-55')
sub = await db.projectSubmission.findUnique({ where: { id: sub.id } })
r.ok('6 a person confirms 55, under the pass mark', sub.status === 'CONFIRMED' && sub.score === 55)
await p.reload({ waitUntil: 'networkidle' })
const under = await p.locator('[data-submission-status]').innerText()
r.ok('6 she reads that it is below the pass mark and to submit again', /Below the pass mark of 70\. Change your answers and submit again\./.test(under), under)
r.ok('6 a score under the pass mark does not complete the course', (await db.enrollment.findUnique({ where: { id: kept.id } })).status !== 'COMPLETED')
await shot(p, '08b-below-pass-mark')
for (let i = 0; i < n; i++) await p.locator(`[data-answer="${i}"]`).fill(`${ANSWER} Step ${i + 1}, at 6 a.m., before the first delivery.`)
await p.locator('[data-submit-project]').click()
await p.waitForFunction(() => /Waiting for a grade/.test(document.querySelector('[data-submission-status]')?.textContent ?? ''), null, { timeout: 30000 }).catch(() => {})
sub = await db.projectSubmission.findFirst({ where: { personId: me.id, projectKey: PROJECT }, orderBy: { submittedAt: 'desc' } })
r.ok('6 she submits again, and the second attempt waits for a grade', sub.status === 'SUBMITTED' && sub.attempts === 2, `${sub.status} attempt ${sub.attempts}`)
await grade(85)
await grader.close()
sub = await db.projectSubmission.findUnique({ where: { id: sub.id } })
const done = await db.enrollment.findUnique({ where: { id: kept.id } })
r.ok('6 a person confirms 85, and the course is complete on her record', sub.status === 'CONFIRMED' && sub.score === 85 && done.status === 'COMPLETED')
await p.reload({ waitUntil: 'networkidle' })
r.ok('6 she reads the grade that passed', (await p.locator('[data-submission-status]').innerText()) === 'Graded 85 of 100. Passed (pass mark 70).')

// ── The certificate on the record, shown and shared by her ────────────
await p.goto(`${a.base}/learn/${TENANT}/${TRACK}/complete`, { waitUntil: 'networkidle' })
r.ok('6 the completion page says it is on her own record', (await p.locator('[data-on-record="yes"]').count()) === 1)
await p.locator('[data-credential]').waitFor({ timeout: 15000 }).catch(() => {})
await shot(p, '09a-complete')
await p.locator('[data-credential] button', { hasText: 'Yes, show it' }).click()
await p.locator('[data-credential] a', { hasText: 'Open the page' }).waitFor({ timeout: 15000 })
r.ok('6 her yes shows the page and offers a share', (await p.locator('[data-share="post"]').count()) === 1)
const page = await p.locator('[data-credential] a', { hasText: 'Open the page' }).getAttribute('href')
await p.goto(page.startsWith('http') ? page : `${a.base}${page}`, { waitUntil: 'networkidle' })
const cert = await p.locator('body').innerText()
r.ok('6 the completion page reads "Issued by" and her name', /Issued by/.test(cert) && /Lena Flow/.test(cert), page)
const title = await p.locator('[data-completion-title]').innerText().catch(() => '')
r.ok('6 the completion page names the track once', !!title && !/(— [^—]+) \1$/.test(title), title)
await shot(p, '09b-certificate')
const cred = await db.learnCredential.findFirst({ where: { enrollmentId: kept.id } })
r.ok('6 the certificate row is shown by her yes', !!cred?.shownAt && !cred.revokedAt)
// Her own page (/c, decision 170): she turns it on and shows "Courses completed"; every section starts private.
await p.goto(`${a.base}/dashboard/my-page`, { waitUntil: 'networkidle', timeout: 180000 })
await p.getByText(/^Your page is (off|live)$/).first().waitFor({ timeout: 30000 }).catch(() => {})
const claim = p.getByRole('button', { name: 'Claim' })
if (await claim.count()) { await claim.click(); await p.getByRole('button', { name: 'Change' }).waitFor({ timeout: 15000 }).catch(() => {}) }
const turnOn = p.getByRole('button', { name: 'Turn it on' })
if (await turnOn.count()) { await turnOn.click(); await p.getByRole('button', { name: 'Turn it off' }).waitFor({ timeout: 15000 }).catch(() => {}) }
await p.locator('[data-flip="completions"]').waitFor({ timeout: 15000 }).catch(() => {})
if ((await p.locator('[data-flip="completions"]').innerText().catch(() => '')) === 'Show on my page') {
  await p.locator('[data-flip="completions"]').click()
  await p.locator('[data-sections-said]').waitFor({ timeout: 15000 }).catch(() => {})
}
await shot(p, '09c-my-page')
const profile = await db.consultantProfile.findFirst({ where: { personId: me.id }, select: { slug: true } })
let cText = ''
if (profile?.slug) {
  const signedOut = await b.newContext({ viewport: PHONE })
  const cp = await signedOut.newPage()
  const cr = await cp.goto(`${a.base}/c/${profile.slug}`, { waitUntil: 'networkidle', timeout: 180000 })
  cText = cr?.status() === 200 ? await cp.locator('[data-resume-completions]').innerText().catch(() => '') : ''
  await shot(cp, '09d-resume-c')
  await signedOut.close()
}
r.ok('6 her own /c page lists the course once she turns it on', /AI from Zero|Non-IT/.test(cText), profile?.slug ? `/c/${profile.slug}: ${cText.replace(/\s+/g, ' ').slice(0, 80) || 'no course listed'}` : 'no page address after turning it on')

// ── Scenario: "No, thanks" drops the lessons ───────────────────────────
const other = await b.newContext({ viewport: PHONE })
const q = await other.newPage()
const qPosts = lessonPosts(q)
for (const key of CH1.slice(0, 2)) await doLesson(q, key)
r.ok('S another learner’s two lessons signed out send nothing', qPosts.length === 0)
await q.locator('[data-not-saved] a').click()
await q.waitForURL(/\/login/)
await signIn(q, OTHER)
await q.locator('[data-keep-offer]').waitFor({ timeout: 30000 }).catch(() => {})
await q.locator('[data-keep-no]').click()
await q.waitForTimeout(800)
await shot(q, '10-no-thanks')
const omar = await db.person.findFirst({ where: { primaryEmail: OTHER }, select: { id: true } })
const oe = await db.enrollment.findFirst({ where: { personId: omar.id, trackKey: TRACK }, select: { progress: true } })
r.ok('S "No, thanks" writes none of them to his record', !oe || (oe.progress?.done ?? []).length === 0, JSON.stringify(oe?.progress?.done ?? []))
await q.reload({ waitUntil: 'networkidle' })
r.ok('S on reload the offer does not come back', (await q.locator('[data-keep-offer]').count()) === 0)
await other.close()

// ── Scenario: the 101st learner ────────────────────────────────────────
const taken = await db.automationLog.findMany({ where: { action: 'COURSE_DOOR_LEAD' }, select: { payload: true } })
const startedIds = new Set(taken.filter((x) => x.payload?.startedTrack).map((x) => x.payload.leadId))
for (let i = startedIds.size; i < 100; i++) {
  // SETUP: 100 filler leads for the 101st-learner scenario
  const l = await db.marketingLead.create({ data: { email: `filler.${RUN}.${i}@learner-flow.example`, source: 'COURSE_DOOR', asked: 'filler', consentAt: new Date() } })
  // SETUP: filler ledger rows
  await db.automationLog.create({ data: { action: 'COURSE_DOOR_LEAD', summary: 'filler for the 101st-learner scenario', reason: 'local walk only', payload: { leadId: l.id, startedTrack: TRACK, track: 'Non-IT' }, reversible: false } })
}
const late = await b.newContext({ viewport: PHONE })
const lp = await late.newPage()
await lp.goto(`${a.base}/learn/${TENANT}/${TRACK}`, { waitUntil: 'networkidle' })
r.ok('S the course page says 0 of the 100 free places are open', (await lp.locator('[data-places-left]').getAttribute('data-places-left')) === '0')
await lp.locator('#start-email').fill(`late.${RUN}@visitors-mail.org`)
await lp.locator('[data-start-track="ask"] input[type="checkbox"]').last().check()
await lp.waitForTimeout(3000)
await lp.locator('[data-start-track="ask"] button[type="submit"]').click()
await lp.locator('[data-start-track="ask"] [role="alert"]').waitFor({ timeout: 15000 }).catch(() => {})
const full = await lp.locator('[data-start-track="ask"] [role="alert"]').innerText().catch(() => '')
r.ok('S the 101st learner is told the free places are taken, and nothing more starts', /100 free places are taken/.test(full), full)
r.skip('S the 101st learner sees the $7.99 price line', 'not built: the reply says "Paid places are not open yet"')
await shot(lp, '11-101st-learner')
await late.close()
// The fillers leave again, so the walk can be run a second time on the same world.
const fillers = await db.marketingLead.findMany({ where: { email: { startsWith: `filler.${RUN}.` } }, select: { id: true } })
const fillerIds = new Set(fillers.map((x) => x.id))
for (const row of await db.automationLog.findMany({ where: { action: 'COURSE_DOOR_LEAD' }, select: { id: true, payload: true } })) {
  // SETUP: cleanup of the filler rows
  if (fillerIds.has(row.payload?.leadId)) await db.automationLog.delete({ where: { id: row.id } }).catch(() => {})
}
// SETUP: cleanup of the filler leads
await db.marketingLead.deleteMany({ where: { id: { in: [...fillerIds] } } })
} catch (e) {
  failedAt = String(e?.message ?? e).split('\n')[0]
  r.ok('the walk reached its end', false, failedAt)
  if (WRITE) await (await b.contexts()[0]?.pages()[0])?.screenshot({ path: `${SHOTS}/zz-stopped-390.png` }).catch(() => {})
}
await b.close()
await db?.$disconnect()
r.done()
