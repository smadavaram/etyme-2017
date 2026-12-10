// Saved screen walk (decision 187): Paid only through mayPayInvoiceReceipt; this walk records, it does not pay.
// Labels and buttons are the screen's own words as the brief names them; a run that cannot find one
// reports a gap, never a shortcut. Never production (walk-lib refuses it).
//   WALK_AP_EMAIL=... WALK_AP_PASSWORD=... WALK_SUPPLIER_INVOICE_NO=... node scripts/verify/walk-invoice-receipt.mjs http://localhost:3000
export const ROUTES = ["/dashboard/ap", "/api/ap/receipts"]
import { startWalk } from './walk-lib.mjs'

const w = await startWalk('walk-invoice-receipt')
const id = w.target('SUPPLIER_INVOICE_NO')
const supplier = process.env.WALK_SUPPLIER_NAME
const who = process.env.WALK_CONTRACTOR_NAME
// The screen's own path (ap/page.tsx, receipt-form.tsx): the "Invoice receipts" tab, then
// "Record an invoice receipt"; the supplier and the contractor are chosen by name, never the first option.
if (id && supplier && who && await w.signIn('AP') && await w.open(`/dashboard/ap`)) {
  // The view named Invoice receipts only, never "Invoice receipts that did not match" (the exceptions).
  await w.p.getByRole('button', { name: /^Invoice receipts(\s*\d+)?$/ }).first().click({ timeout: 5000 }).catch(() => {})
  await w.p.getByRole('button', { name: 'Record an invoice receipt' }).first().click().catch(() => {})
  await w.p.getByLabel('Supplier', { exact: true }).first().waitFor({ timeout: 15000 }).catch(() => {})
  await w.fill('Supplier', supplier)
  // A client's AP clerk reads "Contractor" or "Buy line" over the same select, by the route's answer.
  const line = w.p.getByLabel(/^(Contractor|Buy line)$/).first()
  const option = await line.locator('option', { hasText: who }).first().getAttribute('value').catch(() => null)
  w.r.ok(`the screen offers ${who} as the contractor`, Boolean(option), option ? '' : 'gap: no such contractor to choose')
  if (option) await line.selectOption(option)
  await w.fill('The supplier’s invoice number', `${id}`)
  await w.fill('Received', process.env.WALK_DATE ?? '')
  await w.fill('Due', process.env.WALK_DUE ?? '')
  // A supplier with two people on the order is billed line by line ("a total cannot say whose weeks
  // it bills"), so the walk records it with its lines: one accepted week of the contractor's,
  // and the total follows the line.
  await w.p.getByRole('button', { name: 'With its lines' }).first().click({ timeout: 5000 }).catch(() => {})
  await w.p.getByRole('button', { name: 'Add a week' }).first().click({ timeout: 15000 }).catch(() => {})
  const weekSel = w.p.getByLabel('Week', { exact: true }).first()
  await weekSel.waitFor({ timeout: 15000 }).catch(() => {})
  const weekOpt = await weekSel.locator('option:not([disabled])', { hasText: who }).first().getAttribute('value').catch(() => null)
  w.r.ok(`the screen offers an accepted week of ${who}'s`, Boolean(weekOpt), weekOpt ? '' : 'gap: no accepted week to choose')
  if (weekOpt) await weekSel.selectOption(weekOpt)
  await w.p.getByRole('button', { name: 'Check it' }).first().click().catch(() => {})
  await w.p.getByRole('button', { name: /^Record it( as held)?$/ }).first().waitFor({ state: 'visible', timeout: 20000 }).catch(() => {})
  if (await w.save(/^Record it( as held)?$/, /recorded|held|on file/i)) {
    await w.onReload(`${id}`)
    await w.row(`/api/ap/receipts`, (b) => JSON.stringify(b).includes(id), 'the receipt is on the payables list')
  }
}
await w.done()
