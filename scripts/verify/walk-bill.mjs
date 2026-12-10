// Saved screen walk (decision 187): A drafted bill is sent by the seat holding invoices.issue (maySendBill).
// Labels and buttons are the screen's own words as the brief names them; a run that cannot find one
// reports a gap, never a shortcut. Never production (walk-lib refuses it).
//   WALK_AR_EMAIL=... WALK_AR_PASSWORD=... WALK_BILL_ID=... node scripts/verify/walk-bill.mjs http://localhost:3000
export const ROUTES = ["/dashboard/invoices/[id]", "/api/invoices/[id]"]
import { startWalk } from './walk-lib.mjs'

const w = await startWalk('walk-bill')
const id = w.target('BILL_ID')
if (id && await w.signIn('AR') && await w.open(`/dashboard/invoices/${id}`)) {

  if (await w.save(/^Send/i, /sent/i)) {
    await w.onReload(/Sent/i)
    await w.row(`/api/invoices/${id}`, (b) => { const s = String(b?.data?.invoice?.status ?? ''); return s !== '' && !['DRAFT', 'ISSUED'].includes(s) }, 'the bill reads sent')
  }
}
await w.done()
