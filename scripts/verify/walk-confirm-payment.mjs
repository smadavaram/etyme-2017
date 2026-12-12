// Saved screen walk (decision 187): Etyme's staff confirm a payment a firm reported on an Etyme invoice, against the
// bank's proof (decision 189, rule 6), on the Superadmin page. The firm's Owner reported it in SETUP; staff never
// confirm a payment they reported themselves. Never production (walk-lib refuses it).
//   WALK_STAFF_EMAIL=... WALK_STAFF_PASSWORD=... WALK_REPORTED_INVOICE_ID=... WALK_REPORTED_INVOICE_NO=... WALK_BANK_PROOF=... node scripts/verify/walk-confirm-payment.mjs http://localhost:3000
export const ROUTES = ["/dashboard/superadmin"]
import { startWalk } from './walk-lib.mjs'

const w = await startWalk('walk-confirm-payment')
const id = w.target('REPORTED_INVOICE_ID')
const no = w.target('REPORTED_INVOICE_NO')
const proof = w.target('BANK_PROOF')
const API = '/api/billing/staff-payments'
if (id && no && proof && await w.signIn('STAFF') && await w.open('/dashboard/superadmin')) {
  if (await w.fill(`Bank proof for ${no}`, proof)) {
    if (await w.save(`Confirm ${no} against the bank’s proof`, `${no} is paid.`)) {
      await w.onReload(no)
      const paid = await w.p.locator(`[data-paid-row="${no}"]`).count()
      const stillReported = await w.p.locator(`[data-reported-row="${no}"]`).count()
      w.r.ok('after a reload, the invoice is under paid invoices and no longer waits', paid > 0 && stillReported === 0, `paid ${paid}, reported ${stillReported}`)
      await w.row(API, (b) => b?.data?.paid?.some((x) => x.id === id) && !b?.data?.reported?.some((x) => x.id === id), `${no} reads paid, confirmed by staff`)
    }
  }
}
await w.done()
