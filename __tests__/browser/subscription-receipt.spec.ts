import { test, expect, type Page } from '@playwright/test'
import { PrismaClient } from '@prisma/client'
import { mkdirSync } from 'node:fs'

/**
 * Subscriptions (records 126, 127, 138): Etyme staff press "Record the
 * payment" on the Superadmin screen, and the test proves it three ways:
 * the sentence, the paid-through day on reload, and the SubscriptionReceipt
 * row. Then the firm's Owner reads "Your Etyme plan" in Settings, which has
 * no form of its own, and sees the same day, and the statement opens.
 *
 * The server must run with ETYME_STAFF_EMAILS=SUBS_STAFF_EMAIL (a seeded
 * world seat that is not the tenant's). The tenant is put on a paid
 * edition and activated here (a real firm is activated at onboarding): the
 * seed holds every firm on the free User edition, never activated, and the
 * form then refuses with "... has not been activated yet".
 */
const url = process.env.ONE_CARD_DB!
const staffFirm = process.env.SUBS_STAFF_FIRM ?? 'world-corveldt'
const tenantSlug = 'world-harlow-health'
const shots = process.env.SUBS_SHOTS
const db = new PrismaClient({ datasourceUrl: url })
const s: Record<string, string> = {}

async function sitAs(page: Page, as: string) {
  const res = await page.request.post('/api/demo', { data: { as } })
  expect(res.ok(), `the demo seat ${as} opened`).toBe(true)
}
const shot = async (page: Page, name: string) => {
  if (shots) { mkdirSync(shots, { recursive: true }); await page.screenshot({ path: `${shots}/${name}`, fullPage: true }) }
}

test.beforeAll(async () => {
  const t = await db.company.update({ where: { slug: tenantSlug }, data: { edition: 'STARTER', billingExempt: false, activatedAt: new Date('2026-09-01T00:00:00Z') }, select: { id: true, name: true } })
  s.tenant = t.id
  s.firm = t.name
  // The receipt ledger is append-only, so a rerun needs a fresh copy of the seeded world.
  s.receiptsBefore = String(await db.subscriptionReceipt.count({ where: { tenantCompanyId: t.id } }))
})

test.afterAll(async () => { await db.$disconnect() })

test('Etyme staff record a subscription payment, and the sentence, the paid-through day on reload and the row all agree', async ({ page }) => {
  await sitAs(page, staffFirm)
  await page.goto('/dashboard/superadmin')
  const panel = page.locator('section, div').filter({ has: page.getByRole('heading', { name: 'Record a payment' }) }).last()
  const subRow = () => page.getByRole('row').filter({ hasText: s.firm }).filter({ has: page.getByRole('link', { name: 'Open statement' }) })
  await expect(subRow()).toBeVisible({ timeout: 30_000 })
  await expect(subRow()).toContainText('Nothing paid yet')
  await page.getByRole('heading', { name: 'Record a payment' }).scrollIntoViewIfNeeded()
  await shot(page, 's01-superadmin-subscriptions.png')

  // The Firm select carries no label of its own (Field labels only its Input), so it is found by role.
  await panel.getByRole('combobox').selectOption(s.tenant)
  await panel.getByLabel('Period starts').fill('2026-11-01')
  await panel.getByLabel('Period ends (that whole day)').fill('2026-11-30')
  await panel.getByLabel('Day the money arrived').fill('2026-11-27')
  await panel.getByLabel('Per-contractor charges, in dollars').fill('199.00')
  await panel.getByLabel('Platform fee, in dollars (optional)').fill('83.33')
  await panel.getByLabel('Bank reference (optional)').fill('WIRE-BROWSER-1')
  await panel.getByLabel('How you know it was paid').fill('Wire seen on the bank statement')
  await panel.getByRole('button', { name: 'Record the payment' }).click()

  // 1. The sentence.
  await expect(page.getByText(`Recorded. ${s.firm} is paid through 2026-11-30.`)).toBeVisible()
  await shot(page, 's02-after-save.png')
  // 2. The record, on reload.
  await page.reload()
  await expect.soft(subRow(), 'the table names the same last paid day the sentence did').toContainText('Paid through 2026-11-30')
  // 3. The row.
  const rows = await db.subscriptionReceipt.findMany({ where: { tenantCompanyId: s.tenant }, orderBy: { createdAt: 'desc' } })
  expect(rows).toHaveLength(Number(s.receiptsBefore) + 1)
  expect(rows[0]).toMatchObject({ contractorCents: 19_900, platformFeeCents: 8_333, reference: 'WIRE-BROWSER-1' })
  // The ledger keeps the period's end as the instant after its last day.
  expect(rows[0].periodEnd.toISOString().slice(0, 10)).toBe('2026-12-01')
  const company = await db.company.findUniqueOrThrow({ where: { id: s.tenant }, select: { paidThrough: true } })
  expect(company.paidThrough).not.toBeNull()

  // The statement link opens a document.
  const [doc] = await Promise.all([page.waitForEvent('popup'), subRow().getByRole('link', { name: 'Open statement' }).click()])
  await doc.waitForLoadState()
  await expect(doc.locator('body')).toContainText(s.firm)
  await shot(doc, 's03-statement.png')
})

test('the Owner reads Your Etyme plan in Settings with the same paid-through day and her statement', async ({ page }) => {
  await sitAs(page, tenantSlug)
  await page.goto('/dashboard/settings')
  const plan = page.locator('main')
  await expect(plan).toContainText('Your Etyme plan', { timeout: 30_000 })
  await expect.soft(plan, 'the Owner reads the same last paid day the staff sentence said').toContainText('Paid through 2026-11-30')
  await page.getByText('Your Etyme plan', { exact: true }).scrollIntoViewIfNeeded()
  await shot(page, 's04-settings-plan.png')
  const [doc] = await Promise.all([page.waitForEvent('popup'), plan.getByRole('link', { name: 'Open your statement' }).click()])
  await doc.waitForLoadState()
  await expect(doc.locator('body')).toContainText(s.firm)
})
