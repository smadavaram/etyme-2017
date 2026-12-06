import { test, expect, type Page } from '@playwright/test'
import { PrismaClient } from '@prisma/client'
import argon2 from 'argon2'

/**
 * Decision 169, pressed in a browser on the local seeded world (CLAUDE.md,
 * "How work is verified" 8). An Owner presses Buy credits on the usage page;
 * with no payment key, the charge is recorded as not live and no link is
 * shown. Then Etyme staff press Approve for credits on the Superadmin screen;
 * the switch is on, with the reason, and still no link goes out without a key.
 * Each proved three ways: the sentence, the screen on reload, the row.
 *
 *   ONE_CARD_URL=http://localhost:3112 ONE_CARD_DB=<the server's database> \
 *     npx playwright test -c __tests__/browser/playwright.config.ts billing-credits-approve
 *
 * The server runs with STAFF below in ETYME_STAFF_EMAILS and no STRIPE_SECRET_KEY. Local only.
 */
const db = new PrismaClient({ datasourceUrl: process.env.ONE_CARD_DB })
const PASSWORD = 'local-billing-test-7731'
const OWNER = 'ola.owner@billing.test'
const STAFF = 'sam.staff@billing.test'
const TENANT = 'world-halcyon'
const s: Record<string, string> = {}

async function person(email: string, name: string) {
  const old = await db.person.findMany({ where: { primaryEmail: email }, select: { id: true } })
  const ids = old.map((p) => p.id)
  await db.context.deleteMany({ where: { personId: { in: ids } } })
  await db.accessLog.deleteMany({ where: { actorPersonId: { in: ids } } }).catch(() => {})
  await db.person.deleteMany({ where: { id: { in: ids } } }).catch(() => {})
  const passwordHash = await argon2.hash(PASSWORD, { type: argon2.argon2id })
  return db.person.create({ data: { name, primaryEmail: email, passwordHash, emailVerifiedAt: new Date() } })
}

test.beforeAll(async () => {
  const url = process.env.ONE_CARD_URL ?? 'http://localhost:3112'
  if (!/^http:\/\/(localhost|127\.0\.0\.1)/.test(url)) throw new Error('This case runs on a local server only.')
  const firm = await db.company.update({ where: { slug: TENANT }, data: { ownerVerifiedAt: new Date() }, select: { id: true } })
  s.firm = firm.id
  await db.billingCharge.deleteMany({ where: { tenantCompanyId: firm.id } })
  await db.chargeTypeSwitch.deleteMany({})
  const role = await db.role.findFirst({ where: { companyId: firm.id, name: 'Owner' }, select: { id: true } })
  if (!role) throw new Error('The seeded firm has no Owner role.')
  const owner = await person(OWNER, 'Ola Owner')
  await db.context.create({ data: { personId: owner.id, companyId: firm.id, type: 'EMPLOYEE', roleId: role.id, grantReason: 'Owner' } })
  const staff = await person(STAFF, 'Sam Staff')
  s.staff = staff.id
})

test.afterAll(async () => { await db.$disconnect() })

async function signIn(page: Page, email: string) {
  await page.goto('/login')
  await page.getByLabel('Email').fill(email)
  await page.locator('[data-door="continue"]').click()
  await page.getByLabel('Password').fill(PASSWORD)
  await page.locator('[data-door="sign-in"]').click()
  await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 60_000 })
}

test('an Owner presses Buy credits: the charge is recorded, not live, and no link to pay is shown', async ({ page }) => {
  await signIn(page, OWNER)
  await page.goto('/dashboard/settings/usage')
  await page.locator('[data-buy-credits]').waitFor({ timeout: 90_000 })
  await page.getByLabel('Buy credits ($)').fill('25')
  await page.locator('[data-buy-credits]').click()
  // 1. The sentence.
  await expect(page.locator('[data-credit-msg]')).toContainText('Recorded. Payment links are not live yet.', { timeout: 30_000 })
  // 2. The screen on reload: one charge, not live, nothing to pay.
  await page.reload()
  await page.locator('[data-charges]').waitFor({ timeout: 60_000 })
  await expect(page.locator('[data-charge="NOT_LIVE"]')).toHaveCount(1)
  await expect(page.locator('[data-charges]').getByRole('link', { name: 'Pay' })).toHaveCount(0)
  // 3. The row.
  const rows = await db.billingCharge.findMany({ where: { tenantCompanyId: s.firm } })
  expect(rows).toHaveLength(1)
  expect(rows[0]).toMatchObject({ kind: 'CREDIT_PACK', amountCents: 2500, currency: 'USD', status: 'NOT_LIVE', linkUrl: null })
  expect(await db.creditLedgerEntry.count({ where: { tenantCompanyId: s.firm } })).toBe(0)
  await page.screenshot({ path: 'docs/screens/pricing-169/usage-1440.png', fullPage: true })
})

test('Etyme staff press Approve for credits: the switch is on with its reason, and with no key no link goes out', async ({ page }) => {
  await signIn(page, STAFF)
  page.on('dialog', (d) => void d.accept('Pilot firms may buy credits'))
  await page.goto('/dashboard/superadmin')
  await page.locator('[data-approve="CREDIT_PACK"]').waitFor({ timeout: 90_000 })
  await page.locator('[data-approve="CREDIT_PACK"]').click()
  // 1. The sentence.
  await expect(page.getByText('On. No payment key is set, so no link is sent yet.')).toBeVisible({ timeout: 30_000 })
  // 2. The screen on reload.
  await page.reload()
  await page.locator('[data-switch="CREDIT_PACK"]').waitFor({ timeout: 60_000 })
  await expect(page.locator('[data-switch="CREDIT_PACK"]')).toContainText('On')
  // 3. The row.
  const sw = await db.chargeTypeSwitch.findUnique({ where: { kind: 'CREDIT_PACK' } })
  expect(sw).toMatchObject({ live: true, setByPersonId: s.staff, reason: 'Pilot firms may buy credits' })
  expect(await db.billingCharge.count({ where: { tenantCompanyId: s.firm, status: 'LINK_ISSUED' } })).toBe(0)
  await page.locator('[data-billing-switches]').screenshot({ path: 'docs/screens/pricing-169/switches-1440.png' })
})
