// Saved screen walk (decision 187): A run is a list that leaves as a file; Etyme never moves money.
// Labels and buttons are the screen's own words as the brief names them; a run that cannot find one
// reports a gap, never a shortcut. Never production (walk-lib refuses it).
//   WALK_AP_EMAIL=... WALK_AP_PASSWORD=... WALK_RUN_DUE_BY=... node scripts/verify/walk-payment-run.mjs http://localhost:3000
export const ROUTES = ["/dashboard/ap", "/api/ap/payment-runs"]
import { startWalk } from './walk-lib.mjs'

const w = await startWalk('walk-payment-run')
const id = w.target('RUN_DUE_BY')
if (id && await w.signIn('AP') && await w.open(`/dashboard/ap?tab=runs`)) {
  await w.fill('Due by', `${id}`)
  if (await w.save(/Create.*run|Make.*run/i, /run (is )?(ready|created)/i)) {
    await w.onReload(/Payment run/i)
    await w.row(`/api/ap/payment-runs`, (b) => Array.isArray(b.runs ?? b) && (b.runs ?? b).length > 0, 'a payment run is listed')
  }
}
await w.done()
