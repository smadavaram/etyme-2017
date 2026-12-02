import { test, expect, type Page } from '@playwright/test'
import { PrismaClient } from '@prisma/client'
import argon2 from 'argon2'

/**
 * D-008 (owner, photo proof): on Welcome back, "Use another account"
 * signed out and landed on the same Welcome back. Pressed in a browser on
 * the local seeded world, never production: signed in as account A,
 * press Use another account, land on the full sign-in form, sign in as
 * account B, and land in B's seat, not A's.
 *
 *   ONE_CARD_URL=http://localhost:3101 ONE_CARD_DB=<the server's database> \
 *     npx playwright test -c __tests__/browser/playwright.config.ts use-another-account
 *
 * The two seeded people are given a local password here, on the local
 * database only (the seed gives nobody one), on a `.test` copy of their
 * address: the password door refuses the seed's .example addresses,
 * which no email can reach. Both are put back afterwards.
 */
const db = new PrismaClient({ datasourceUrl: process.env.ONE_CARD_DB })
const A = { seeded: 'a.bello@ravenmoor.example', email: 'a.bello@ravenmoor.test', company: 'Ravenmoor Systems' }
const B = { seeded: 'd.whitfield@talvern-medical.example', email: 'd.whitfield@talvern-medical.test', company: 'Talvern Medical' }
const PASSWORD = 'local-switch-test-7731'

test.beforeAll(async () => {
  const url = process.env.ONE_CARD_URL ?? 'http://localhost:3101'
  if (!/^http:\/\/(localhost|127\.0\.0\.1)/.test(url)) throw new Error('This case runs on a local server only.')
  const passwordHash = await argon2.hash(PASSWORD, { type: argon2.argon2id })
  for (const who of [A, B]) {
    await db.person.update({ where: { primaryEmail: who.seeded }, data: { primaryEmail: who.email, passwordHash, emailVerifiedAt: new Date() } })
  }
})
test.afterAll(async () => {
  for (const who of [A, B]) {
    await db.person.updateMany({ where: { primaryEmail: who.email }, data: { primaryEmail: who.seeded, passwordHash: null } })
  }
  await db.$disconnect()
})

async function signInWithPassword(page: Page, email: string) {
  await page.getByLabel('Email').fill(email)
  await page.locator('[data-door="continue"]').click()
  await page.getByLabel('Password').fill(PASSWORD)
  await page.locator('[data-door="sign-in"]').click()
  await page.waitForURL((u) => !u.pathname.startsWith('/login'))
}

async function sessionEmail(page: Page): Promise<string | null> {
  const s = await (await page.request.get('/api/auth/session')).json()
  return s?.user?.email ?? null
}

test('signed in as A, Use another account opens the full sign-in form, and signing in as B lands in B’s seat, not A’s', async ({ page }) => {
  await page.goto('/login')
  await signInWithPassword(page, A.email)
  expect(await sessionEmail(page)).toBe(A.email)

  // Welcome back, as A.
  await page.goto('/login')
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible()
  await expect(page.locator('[data-signed-in]')).toContainText(A.email)

  await page.getByRole('button', { name: 'Use another account' }).click()

  // The full sign-in form, saying pick another account; never Welcome back again.
  await page.waitForURL(/\/login\?another=1/)
  await expect(page.locator('[data-pick-another]')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toHaveCount(0)
  await expect(page.locator('[data-signed-in]')).toHaveCount(0)
  await expect(page.getByLabel('Email')).toBeVisible()
  await expect(page.locator('[data-door="continue"]')).toBeVisible()
  expect(await sessionEmail(page)).toBeNull()
  // No account named on screen, no token anywhere in the page.
  await expect(page.locator('body')).not.toContainText(A.email)
  expect(await page.content()).not.toMatch(/session-token/)

  // Sign in as B, and land in B's seat.
  await signInWithPassword(page, B.email)
  expect(await sessionEmail(page)).toBe(B.email)
  const me = JSON.stringify(await (await page.request.get('/api/me')).json())
  expect(me).toContain(B.company)
  expect(me).not.toContain(A.company)
  expect(me).not.toContain(A.email)
})
