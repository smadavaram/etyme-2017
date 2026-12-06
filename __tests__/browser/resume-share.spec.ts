import { test, expect, type Page } from '@playwright/test'
import { PrismaClient } from '@prisma/client'
import argon2 from 'argon2'

/**
 * Decision 170, the resume portal, pressed in a browser on the local seeded
 * world: a worker turns one section of her own page on and copies her link.
 * Proved three ways: the sentence, the section on her public page after a
 * reload, and the consent stamp on her row. A section she did not turn on
 * stays off the public page.
 *
 *   ONE_CARD_URL=http://localhost:3113 ONE_CARD_DB=<the server's database> \
 *     npx playwright test -c __tests__/browser/playwright.config.ts resume-share
 *
 * Local only.
 */
const db = new PrismaClient({ datasourceUrl: process.env.ONE_CARD_DB })
const PASSWORD = 'local-resume-test-7713'
const s: Record<string, string> = {}

test.beforeAll(async () => {
  const url = process.env.ONE_CARD_URL ?? 'http://localhost:3113'
  if (!/^http:\/\/(localhost|127\.0\.0\.1)/.test(url)) throw new Error('This case runs on a local server only.')
  const w = await db.person.findFirstOrThrow({
    where: { sellContracts: { some: { state: 'IN_PROGRESS' } }, consultant: { is: null } },
    orderBy: { name: 'desc' }, select: { id: true, primaryEmail: true, name: true },
  })
  // A reserved address cannot get a password, so the local case gives her one that can (this database only).
  s.id = w.id; s.email = `resume-${w.id.slice(-8)}@doors.test`; s.slug = `resume-${w.id.slice(-8)}`
  await db.person.update({ where: { id: w.id }, data: { primaryEmail: s.email, passwordHash: await argon2.hash(PASSWORD, { type: argon2.argon2id }), emailVerifiedAt: new Date() } })
  await db.consultantProfile.create({ data: { personId: w.id, slug: s.slug, pageLiveAt: new Date(), skills: ['SQL', 'Python'] } })
})

test.afterAll(async () => { await db.$disconnect() })

async function signIn(page: Page) {
  await page.goto('/login')
  await page.getByLabel('Email').fill(s.email)
  await page.locator('[data-door="continue"]').click()
  await page.getByLabel('Password').fill(PASSWORD)
  await page.locator('[data-door="sign-in"]').click()
  await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 60_000 })
}

test('a new page is private by section until she turns one on, then she copies her link', async ({ page, context }) => {
  await page.goto(`/c/${s.slug}`)
  await expect(page.locator('[data-resume-skills]')).toHaveCount(0)

  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await signIn(page)
  await page.goto('/dashboard/my-page')
  const row = page.locator('[data-section-row="skills"]')
  await row.waitFor({ timeout: 60_000 })
  await expect(row).toContainText('Private')
  await page.locator('[data-flip="skills"]').click()
  await expect(page.locator('[data-sections-said]')).toHaveText('Skills now shows on your page.')
  await expect(row).toContainText('Shown')

  await page.locator('[data-share]').click()
  await expect(page.locator('[data-sections-said]')).toContainText(`/c/${s.slug}`)

  const stamp = await db.consultantProfile.findUniqueOrThrow({ where: { personId: s.id }, select: { showSkillsAt: true, showPlacementsAt: true } })
  expect(stamp.showSkillsAt).not.toBeNull()
  expect(stamp.showPlacementsAt).toBeNull()

  await page.goto(`/c/${s.slug}`)
  await expect(page.locator('[data-resume-skills]')).toBeVisible()
  await expect(page.locator('[data-resume-work]')).toHaveCount(0)
})
