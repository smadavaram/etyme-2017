import { test, expect, type Page } from '@playwright/test'
import { PrismaClient } from '@prisma/client'
import argon2 from 'argon2'

/**
 * Record 164, agency-first skins (Pax, 2026-12-06), pressed in a browser on
 * the local seeded world (CLAUDE.md, "How work is verified" 8): an Owner
 * changes the firm's branding by hand and presses Save. The save is proved
 * three ways: the sentence, the values on reload, and the row. With no AI key
 * of the firm's own, the AI box says AI edits are off and the hand form
 * still saves.
 *
 *   ONE_CARD_URL=http://localhost:3110 ONE_CARD_DB=<the server's database> \
 *     npx playwright test -c __tests__/browser/playwright.config.ts site-branding-save
 *
 * Local only.
 */
const db = new PrismaClient({ datasourceUrl: process.env.ONE_CARD_DB })
const PASSWORD = 'local-branding-test-5521'
const OWNER = 'olive.owner@skins.test'
const TENANT = 'world-halcyon'
const s: Record<string, string> = {}

test.beforeAll(async () => {
  const url = process.env.ONE_CARD_URL ?? 'http://localhost:3110'
  if (!/^http:\/\/(localhost|127\.0\.0\.1)/.test(url)) throw new Error('This case runs on a local server only.')
  const firm = await db.company.update({ where: { slug: TENANT }, data: { ownerVerifiedAt: new Date() }, select: { id: true } })
  s.firm = firm.id
  const old = await db.person.findMany({ where: { primaryEmail: OWNER }, select: { id: true } })
  const ids = old.map((p) => p.id)
  await db.context.deleteMany({ where: { personId: { in: ids } } })
  await db.accessLog.deleteMany({ where: { actorPersonId: { in: ids } } }).catch(() => {})
  await db.person.deleteMany({ where: { id: { in: ids } } }).catch(() => {})
  const role = await db.role.findFirst({ where: { companyId: firm.id, name: 'Owner' }, select: { id: true } })
  if (!role) throw new Error('The seeded firm has no Owner role.')
  const passwordHash = await argon2.hash(PASSWORD, { type: argon2.argon2id })
  const p = await db.person.create({ data: { name: 'Olive Owner', primaryEmail: OWNER, passwordHash, emailVerifiedAt: new Date() } })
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

test('an Owner saves the firm’s own branding by hand, and with no AI key of its own the AI box says edits are off', async ({ page }) => {
  await signIn(page)
  await page.goto('/dashboard/settings')
  const form = page.locator('form[aria-label="Branding"]')
  await form.waitFor({ timeout: 60_000 })

  // No key of the firm's own: AI edits are off, plainly, and the box cannot be used.
  await expect(page.locator('[data-ai-edits]')).toHaveAttribute('data-ai-edits', 'off')
  await expect(page.locator('[data-ai-edits-says]')).toContainText('AI edits are off for your site')
  await expect(page.locator('#site-ask')).toBeDisabled()

  const values = {
    'Display name': 'Halcyon Talent Partners',
    Tagline: 'Finance and data people, placed with care.',
    'Logo (https address)': 'https://cdn.example/halcyon-logo.png',
    'Cover image (https address)': 'https://cdn.example/halcyon-cover.jpg',
    'Primary color': '#7C2D12',
    'Accent color': '#0EA5E9',
  }
  for (const [label, v] of Object.entries(values)) await form.getByLabel(label).fill(v)
  await form.getByRole('button', { name: 'Save branding' }).click()

  // 1. The sentence.
  await expect(page.getByText(/Branding saved|approval/i).first()).toBeVisible({ timeout: 30_000 })
  // 2. The values on reload.
  await page.reload()
  await form.waitFor()
  for (const [label, v] of Object.entries(values)) await expect(form.getByLabel(label)).toHaveValue(v)
  // 3. The row.
  const row = await db.company.findUnique({ where: { id: s.firm }, select: { siteDisplayName: true, siteTagline: true, siteLogoRef: true, siteCoverRef: true, sitePrimaryColor: true, siteSecondaryColor: true } })
  expect(row).toEqual({
    siteDisplayName: values['Display name'], siteTagline: values.Tagline, siteLogoRef: values['Logo (https address)'],
    siteCoverRef: values['Cover image (https address)'], sitePrimaryColor: values['Primary color'], siteSecondaryColor: values['Accent color'],
  })
  await page.screenshot({ path: 'docs/screens/agency-skins/settings-branding-saved-1440.png', fullPage: false })
})
