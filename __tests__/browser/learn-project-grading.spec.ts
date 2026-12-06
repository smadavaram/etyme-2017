import { test, expect, type Page } from '@playwright/test'
import { PrismaClient } from '@prisma/client'
import argon2 from 'argon2'
import { mkdirSync } from 'node:fs'

/**
 * Decision 168, pressed in a browser on the local seeded world (CLAUDE.md,
 * "How work is verified" 8): a signed-out learner opening a project is sent
 * to sign in and back; she presses Submit; a staff grader presses Confirm;
 * the track is finished. Each press is proved three ways: the sentence, the
 * record on reload, and the row.
 *
 *   ONE_CARD_URL=http://localhost:3101 ONE_CARD_DB=<the server's database> \
 *     npx playwright test -c __tests__/browser/playwright.config.ts learn-project-grading
 *
 * The server must run with ETYME_STAFF_EMAILS=staff.grader@step3.test and no
 * model key, so the work waits for a person. Local only.
 */
const db = new PrismaClient({ datasourceUrl: process.env.ONE_CARD_DB })
const PASSWORD = 'local-grading-test-4417'
const LEARNER = 'gina.learner@step3.test'
const GRADER = 'staff.grader@step3.test'
const TENANT = 'world-brightmoor'
const TRACK = 'non-it'
const SHOTS = 'docs/screens/learnai-step3'
const ANSWER = 'Every morning I read the walk-in fridge thermometer and write the reading on the list for Milo.'
const s: Record<string, any> = {}

test.beforeAll(async () => {
  const url = process.env.ONE_CARD_URL ?? 'http://localhost:3101'
  if (!/^http:\/\/(localhost|127\.0\.0\.1)/.test(url)) throw new Error('This case runs on a local server only.')
  mkdirSync(SHOTS, { recursive: true })
  const { trackOf, course, COURSE_SLUG } = await import('../../src/lib/training/courses/index')
  const track = trackOf(TRACK)!
  s.track = track
  const firm = await db.company.update({ where: { slug: TENANT }, data: { pluginsOn: ['TRAIN_TO_BENCH'] }, select: { id: true } })
  s.firm = firm.id
  const passwordHash = await argon2.hash(PASSWORD, { type: argon2.argon2id })
  // A rerun starts clean: this case's own two people and their rows only.
  const old = await db.person.findMany({ where: { primaryEmail: { in: [LEARNER, GRADER] } }, select: { id: true } })
  const ids = old.map((p) => p.id)
  await db.projectSubmission.deleteMany({ where: { personId: { in: ids } } })
  await db.learnBadge.deleteMany({ where: { personId: { in: ids } } })
  await db.learnCredential.deleteMany({ where: { enrollment: { personId: { in: ids } } } })
  await db.enrollment.deleteMany({ where: { personId: { in: ids } } })
  await db.context.deleteMany({ where: { personId: { in: ids } } })
  await db.accessLog.deleteMany({ where: { actorPersonId: { in: ids } } }).catch(() => {})
  await db.person.deleteMany({ where: { id: { in: ids } } }).catch(() => {})
  const role = await db.role.findFirst({ where: { companyId: firm.id, name: 'Employee' }, select: { id: true } })
    ?? await db.role.create({ data: { companyId: firm.id, name: 'Employee', isDefault: false, permissions: ['assignments.read', 'timesheets.read'] }, select: { id: true } })
  const learner = await db.person.create({ data: { name: 'Gina Learner', primaryEmail: LEARNER, passwordHash, emailVerifiedAt: new Date() } })
  await db.context.create({ data: { personId: learner.id, companyId: firm.id, type: 'EMPLOYEE', roleId: role.id, grantReason: 'Employee' } })
  s.learner = learner.id
  s.grader = (await db.person.create({ data: { name: 'Sam Grader', primaryEmail: GRADER, passwordHash, emailVerifiedAt: new Date() } })).id
  // Every lesson already done, and the two later levels' projects already confirmed by a person:
  // this case presses the first level's project, the last one standing.
  const slug = `${COURSE_SLUG}:${TRACK}`
  const c = await db.course.findFirst({ where: { companyId: firm.id, slug }, select: { id: true } })
    ?? await db.course.create({ data: { companyId: firm.id, slug, trackKey: TRACK, title: `${course().title} — ${track.title}`, category: 'AI_UPSKILLING', isPublic: false }, select: { id: true } })
  const done = track.levels.flatMap((lv) => lv.chapters.flatMap((ch) => ch.lessons.map((l) => l.key)))
  const e = await db.enrollment.create({ data: { courseId: c!.id, personId: learner.id, companyId: firm.id, trackKey: TRACK, status: 'IN_PROGRESS', progress: { done, ticks: {}, parts: {} } } })
  s.enrollment = e.id
  for (const lv of track.levels.slice(1)) {
    await db.projectSubmission.create({ data: { companyId: firm.id, personId: learner.id, enrollmentId: e.id, trackKey: TRACK, levelKey: lv.key, projectKey: lv.project.key, answers: {}, status: 'CONFIRMED', submittedAt: new Date(), attempts: 1, score: 90, confirmedById: s.grader, confirmedAt: new Date() } })
  }
  s.level = track.levels[0]
})

test.afterAll(async () => { await db.$disconnect() })

async function signIn(page: Page, email: string) {
  await page.getByLabel('Email').fill(email)
  await page.locator('[data-door="continue"]').click()
  await page.getByLabel('Password').fill(PASSWORD)
  await page.locator('[data-door="sign-in"]').click()
  await page.waitForURL((u) => !u.pathname.startsWith('/login'))
}

/** A desktop and a phone picture of the page as it stands, each under 7,900 pixels tall. */
async function pair(page: Page, name: string) {
  for (const [w, h] of [[1440, 900], [390, 844]] as const) {
    await page.setViewportSize({ width: w, height: h })
    await page.waitForTimeout(250)
    const full = await page.evaluate(() => document.documentElement.scrollHeight)
    await page.screenshot({ path: `${SHOTS}/${name}-${w}.png`, clip: { x: 0, y: 0, width: w, height: Math.min(full, 3900) }, fullPage: true })
  }
  await page.setViewportSize({ width: 1440, height: 900 })
}

test('a signed-out learner opening a project is sent to sign in, and lands back on the project', async ({ page }) => {
  const lesson = `/learn/${TENANT}/${TRACK}/${s.level.project.key}`
  await page.goto(lesson)
  await page.waitForURL(/\/login\?/)
  const u = new URL(page.url())
  expect(u.searchParams.get('next')).toBe(lesson)
  await pair(page, '1-sign-in')
  await signIn(page, LEARNER)
  await page.waitForURL((x) => x.pathname === lesson)
  await expect(page.locator('[data-project-form]')).toBeVisible()
})

test('the learner presses Submit, and the sentence, the record on reload and the row agree', async ({ page }) => {
  await page.goto(`/learn/${TENANT}/${TRACK}/${s.level.project.key}`)
  await signIn(page, LEARNER)
  await page.waitForURL((x) => x.pathname.endsWith(s.level.project.key))
  const n = s.level.project.checklist.length
  for (let i = 0; i < n; i++) await page.locator(`[data-answer="${i}"]`).fill(`${ANSWER} Step ${i + 1}.`)
  await pair(page, '2-submit')
  await page.locator('[data-submit-project]').click()
  // 1. The sentence: no model is set up here, so it waits for a person.
  await expect(page.locator('[data-submission-status]')).toHaveText('Submitted. Waiting for a grade.')
  // 2. The record on reload: still waiting, and the boxes are closed.
  await page.reload()
  await expect(page.locator('[data-submission-status]')).toHaveText('Submitted. Waiting for a grade.')
  await expect(page.locator('[data-answer="0"]')).toBeDisabled()
  // 3. The row.
  const row = await db.projectSubmission.findFirstOrThrow({ where: { personId: s.learner, projectKey: s.level.project.key } })
  expect(row).toMatchObject({ status: 'SUBMITTED', attempts: 1, agentScore: null })
  s.sub = row.id
  // The agent's draft, as the gateway writes it when a model is set up; the learner reads it as a draft.
  await db.projectSubmission.update({ where: { id: s.sub }, data: { status: 'AGENT_GRADED', agentScore: 78, agentFeedback: 'Clear steps from her own shift. Step 3 could name the time.', agentModel: 'draft', agentGradedAt: new Date() } })
  await page.reload()
  await expect(page.locator('[data-submission-status]')).toContainText('A draft grade of 78 is waiting for a person to confirm it.')
  await pair(page, '3-agent-draft')
  const e = await db.enrollment.findUniqueOrThrow({ where: { id: s.enrollment } })
  expect(e.status).toBe('IN_PROGRESS')
})

test('a staff grader presses Confirm, and the track is finished on the learner’s record', async ({ browser }) => {
  const grader = await browser.newPage()
  await grader.goto('/login')
  await signIn(grader, GRADER)
  await grader.waitForLoadState('networkidle')
  await grader.goto('/dashboard/superadmin/grading')
  const card = grader.locator(`[data-grade-card="${s.sub}"]`)
  await expect(card).toBeVisible()
  await expect(grader.getByText('Gina')).toHaveCount(0)
  await grader.locator('input[name="score"]').first().fill('88')
  await pair(grader, '4-grading-confirm')
  await grader.locator(`[data-confirm-grade="${s.sub}"]`).click()
  // 1. The sentence: the queue is empty.
  await expect(grader.locator('[data-queue-empty]')).toHaveText('Nothing is waiting for a grade.')
  // 2. On reload, still empty.
  await grader.reload()
  await expect(grader.locator('[data-queue-empty]')).toBeVisible()
  // 3. The rows: confirmed by the grader, and the enrollment finished.
  const row = await db.projectSubmission.findUniqueOrThrow({ where: { id: s.sub } })
  expect(row).toMatchObject({ status: 'CONFIRMED', score: 88, confirmedById: s.grader })
  const e = await db.enrollment.findUniqueOrThrow({ where: { id: s.enrollment } })
  expect(e.status).toBe('COMPLETED')
  expect(await db.learnBadge.count({ where: { enrollmentId: s.enrollment, kind: 'COURSE' } })).toBe(1)
  await grader.close()

  const learner = await browser.newPage()
  await learner.goto(`/learn/${TENANT}/${TRACK}/${s.level.project.key}`)
  await signIn(learner, LEARNER)
  await learner.waitForURL((x) => x.pathname.endsWith(s.level.project.key))
  await expect(learner.locator('[data-submission-status]')).toHaveText('Graded 88 of 100. Passed (pass mark 70).')
  await learner.goto(`/learn/${TENANT}/${TRACK}/complete`)
  await expect(learner.locator('[data-on-record="yes"]')).toBeVisible()
  await pair(learner, '5-certificate')
  await learner.close()
})
