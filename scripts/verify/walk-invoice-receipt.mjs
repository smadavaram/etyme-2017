// Saved screen walk (decision 187): Paid only through mayPayInvoiceReceipt; this walk records, it does not pay.
// Labels and buttons are the screen's own words as the brief names them; a run that cannot find one
// reports a gap, never a shortcut. Never production (walk-lib refuses it).
//   WALK_AP_EMAIL=... WALK_AP_PASSWORD=... WALK_SUPPLIER_INVOICE_NO=... node scripts/verify/walk-invoice-receipt.mjs http://localhost:3000
export const ROUTES = ["/dashboard/ap", "/api/ap/receipts"]
import { startWalk } from './walk-lib.mjs'

const w = await startWalk('walk-invoice-receipt')
const id = w.target('SUPPLIER_INVOICE_NO')
if (id && await w.signIn('AP') && await w.open(`/dashboard/ap`)) {
  await w.fill('Supplier invoice number', `${id}`)
  await w.fill('Amount', process.env.WALK_AMOUNT ?? '')
  await w.fill('Invoice date', process.env.WALK_DATE ?? '')
  if (await w.save(/Record/i, /recorded/i)) {
    await w.onReload(`${id}`)
    await w.row(`/api/ap/receipts`, (b) => JSON.stringify(b).includes(id), 'the receipt is on the payables list')
  }
}
await w.done()
