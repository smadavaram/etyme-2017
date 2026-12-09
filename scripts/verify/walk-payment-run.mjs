// Saved screen walk (decision 187): A run is a list that leaves as a file; Etyme never moves money.
// Labels and buttons are the screen's own words as the brief names them; a run that cannot find one
// reports a gap, never a shortcut. Never production (walk-lib refuses it).
//   WALK_AP_EMAIL=... WALK_AP_PASSWORD=... WALK_RUN_DUE_BY=... node scripts/verify/walk-payment-run.mjs http://localhost:3000
export const ROUTES = ["/dashboard/ap", "/api/ap/payment-runs"]
import { startWalk } from './walk-lib.mjs'

const w = await startWalk('walk-payment-run')
const id = w.target('RUN_DUE_BY')
// The screen's own words (ap/page.tsx): the "Payment runs" tab, a date "Paying on",
// and "Assemble a draft run" (the walk read "Due by" and "Create run" before).
if (id && await w.signIn('AP') && await w.open(`/dashboard/ap`)) {
  await w.p.getByRole('button', { name: /^Payment runs/ }).first().click().catch(() => {})
  await w.fill('Paying on', `${id}`)
  if (await w.save(/Assemble a draft run/i, /draft run|run (is )?(ready|created|assembled)/i)) {
    await w.onReload(/Payment run/i)
    await w.row(`/api/ap/payment-runs`, (b) => Array.isArray(b.runs ?? b.data?.runs ?? b) && (b.runs ?? b.data?.runs ?? b).length > 0, 'a payment run is listed')
  }
}
await w.done()
