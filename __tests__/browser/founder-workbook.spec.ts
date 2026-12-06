import { test, expect, type Page } from '@playwright/test'
import { PrismaClient } from '@prisma/client'
import argon2 from 'argon2'

/**
 * Decision 171, the doing-test: a founder fills the workbook in a browser on
 * the local seeded world, and her answers visibly configure her portal —
 * the lanes, the freedom-number target and the founder checklist change on
 * the screen, and applying it writes her firm's tagline and page.
 *
 *   ONE_CARD_URL=http://localhost:3115 ONE_CARD_DB=<the server's database> \
 *     npx playwright test -c __tests__/browser/playwright.config.ts founder-workbook
 *
 * Local only.
 */
const db = new PrismaClient({ datasourceUrl: process.env.ONE_CARD_DB })
const PASSWORD = 'local-founder-test-7741'
const OWNER = 'fran.founder@founder.test'
const TENANT = 'world-tecwyn'
const s: Record<string, string> = {}

test.beforeAll(async () => {
  const url = process.env.ONE_CARD_URL ?? 'http://localhost:3115'
  if (!/^http:\/\/(localhost|127\.0\.0\.1)/.test(url)) throw new Error('This case runs on a local server only.')
  const firm = await db.company.findUniqueOrThrow({ where: { slug: TENANT }, select: { id: true } })
  s.firm = firm.id
  const old = await db.person.findMany({ where: { primaryEmail: OWNER }, select: { id: true } })
  const ids = old.map((p) => p.id)
  await db.founderWorkbook.deleteMany({ where: { personId: { in: ids } } })
  await db.context.deleteMany({ where: { personId: { in: ids } } })
  await db.accessLog.deleteMany({ where: { actorPersonId: { in: ids } } }).catch(() => {})
  await db.person.deleteMany({ where: { id: { in: ids } } }).catch(() => {})
  const role = await db.role.findFirst({ where: { companyId: firm.id, name: 'Owner' }, select: { id: true } })
  if (!role) throw new Error('The seeded firm has no Owner role.')
  const passwordHash = await argon2.hash(PASSWORD, { type: argon2.argon2id })
  const p = await db.person.create({ data: { name: 'Fran Founder', primaryEmail: OWNER, passwordHash, emailVerifiedAt: new Date() } })
  s.person = p.id
  await db.context.create({ data: { personId: p.id, companyId: firm.id, type: 'EMPLOYEE', roleId: role.id, grantReason: 'Owner' } })
})

test.afterAll(async () => { await db.$disconnect() })

async function signIn(page: Page) {
  await page.goto('/login')
  await page.getByLabel('Email').fill(OWNER)
  await page.locator('[data-door="continue"]').click()
  await page.getByLabel('Password').fill(PASSWORD)
  await page.locator('[data-door="sign-in"]').click()
  await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 60_000 })
}

test('a founder’s workbook answers visibly set up her portal: lanes, freedom target and checklist, then her firm’s page', async ({ page }) => {
  await signIn(page)
  await page.goto('/dashboard/founder')
  const portal = page.locator('[data-portal]')
  await portal.waitFor({ timeout: 90_000 })
  await expect(page.locator('[data-target]')).toHaveText('Not set')
  await expect(page.locator('[data-lanes]')).toContainText('Not chosen yet')

  // 1. Strengths → the portal's lanes.
  const strengths = page.locator('form[aria-label="Strengths"]')
  await strengths.getByLabel('Your strengths').fill('SQL, Tableau, Python')
  await strengths.getByRole('button', { name: 'Find my niche' }).click()
  await expect(page.locator('[data-lanes]')).toContainText('Data and analytics', { timeout: 30_000 })
  await expect(page.locator('[data-checklist] li[data-done="yes"]')).toHaveCount(1)

  // 3. Freedom number → the portal's target.
  const freedom = page.locator('form[aria-label="Freedom number"]')
  await freedom.getByLabel('Base salary a year ($)').fill('96000')
  await freedom.getByLabel('Savings ($)').fill('24000')
  await freedom.getByLabel('Months to first revenue').fill('4')
  await freedom.getByRole('button', { name: 'Work out my freedom number' }).click()
  await expect(page.locator('[data-target]')).toHaveText('$8,000/mo', { timeout: 30_000 })
  await expect(page.locator('[data-result="freedom"]')).toContainText('Your savings cover 3 months.')
  await expect(page.locator('[data-checklist] li[data-done="yes"]')).toHaveCount(2)

  // 5. How you profit, with the platform's own cost lines.
  const profit = page.locator('form[aria-label="Profit"]')
  for (const [label, v] of [['Bill rate ($/hr)', '100'], ['Pay rate ($/hr)', '70'], ['Hours a month', '160'], ['Contractors', '2'], ['Team seats', '1'], ['Credits a month ($)', '20']] as const) {
    await profit.getByLabel(label).fill(v)
  }
  await profit.getByRole('button', { name: 'Show how I profit' }).click()
  await expect(page.locator('[data-result="profit"]')).toContainText('Etyme 2% on money paid through Etyme', { timeout: 30_000 })
  await expect(page.locator('[data-checklist] li[data-done="yes"]')).toHaveCount(3)

  // Apply: the firm's page gains her positioning.
  await portal.getByRole('button', { name: 'Set up my portal' }).click()
  await expect(page.getByText('Your portal now shows your niche and what you supply.')).toBeVisible({ timeout: 30_000 })
  await expect(page.locator('[data-checklist] li[data-done="yes"]')).toHaveCount(4)

  // The sentence, the reload, the row.
  await page.reload()
  await expect(page.locator('[data-target]')).toHaveText('$8,000/mo', { timeout: 60_000 })
  const firm = await db.company.findUniqueOrThrow({ where: { id: s.firm }, select: { siteTagline: true, sitePages: true } })
  expect(firm.siteTagline).toContain('Data and analytics')
  expect(JSON.stringify(firm.sitePages)).toContain('What we supply')
  const row = await db.founderWorkbook.findFirstOrThrow({ where: { personId: s.person } })
  expect(row.appliedAt).not.toBeNull()
})
