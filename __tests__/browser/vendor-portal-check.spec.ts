import { test, expect, type Page } from '@playwright/test'
import { PrismaClient } from '@prisma/client'
import argon2 from 'argon2'

/**
 * Decision 170, the vendor portal, pressed in a browser on the local seeded
 * world: a client's program manager opens its own portal and presses "Run
 * the compliance check". Proved three ways: the sentence, the rows (one per
 * approved supplier, matching the record), and that a visitor who is not
 * signed in sees no book at all.
 *
 *   ONE_CARD_URL=http://localhost:3113 ONE_CARD_DB=<the server's database> \
 *     npx playwright test -c __tests__/browser/playwright.config.ts vendor-portal-check
 *
 * Local only.
 */
const db = new PrismaClient({ datasourceUrl: process.env.ONE_CARD_DB })
const PASSWORD = 'local-portal-test-6402'
const PM = 'pat.portal@doors.test'
const CLIENT = 'world-harlow-health'
const s: Record<string, string> = {}

test.beforeAll(async () => {
  const url = process.env.ONE_CARD_URL ?? 'http://localhost:3113'
  if (!/^http:\/\/(localhost|127\.0\.0\.1)/.test(url)) throw new Error('This case runs on a local server only.')
  const firm = await db.company.update({ where: { slug: CLIENT }, data: { siteLiveAt: new Date('2026-09-01') }, select: { id: true } })
  s.firm = firm.id
  const old = await db.person.findMany({ where: { primaryEmail: PM }, select: { id: true } })
  await db.context.deleteMany({ where: { personId: { in: old.map((p) => p.id) } } })
  await db.person.deleteMany({ where: { id: { in: old.map((p) => p.id) } } }).catch(() => {})
  const role = await db.role.findFirst({ where: { companyId: firm.id, name: 'Owner' }, select: { id: true } })
  if (!role) throw new Error('The seeded client has no Owner role.')
  const p = await db.person.create({ data: { name: 'Pat Portal', primaryEmail: PM, passwordHash: await argon2.hash(PASSWORD, { type: argon2.argon2id }), emailVerifiedAt: new Date() } })
  await db.context.create({ data: { personId: p.id, companyId: firm.id, type: 'EMPLOYEE', roleId: role.id, grantReason: 'Owner' } })
})

test.afterAll(async () => { await db.$disconnect() })

async function signIn(page: Page) {
  await page.goto('/login')
  await page.getByLabel('Email').fill(PM)
  await page.locator('[data-door="continue"]').click()
  await page.getByLabel('Password').fill(PASSWORD)
  await page.locator('[data-door="sign-in"]').click()
  await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 60_000 })
}

test('a visitor reads the client’s published door and never its book', async ({ page }) => {
  await page.goto(`/portal/${CLIENT}`)
  await expect(page.locator('[data-door="vendor-portal"]')).toBeVisible()
  await expect(page.locator('#become')).toBeVisible()
  await page.waitForTimeout(1500)
  await expect(page.locator('[data-run-check]')).toHaveCount(0)
})

test('the client’s own team presses Run the compliance check and reads one row per approved supplier', async ({ page }) => {
  await signIn(page)
  await page.goto(`/portal/${CLIENT}`)
  await page.locator('[data-run-check]').click()
  const result = page.locator('[data-compliance-result]')
  await expect(result).toBeVisible()
  const register = await db.counterparty.findMany({ where: { companyId: s.firm, relationship: 'SUPPLIER', status: 'ACTIVE' }, select: { otherCompany: { select: { name: true } } } })
  const msas = await db.masterAgreement.findMany({ where: { clientId: s.firm }, select: { vendor: { select: { name: true } } } })
  const names = [...new Set([...register.map((r) => r.otherCompany.name), ...msas.map((m) => m.vendor.name)])].sort()
  await expect(page.locator('[data-supplier]')).toHaveCount(names.length)
  for (const n of names) await expect(page.locator(`[data-supplier="${n}"]`)).toBeVisible()
  await expect(result).toContainText(/supplier/i)
  await expect(page.locator('body')).not.toContainText(/\$\d|per hour|\/hr/)
})
