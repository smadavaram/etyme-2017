// Saved screen walk (decision 187) for a form the Dec 20 plan names and no screen offers yet.
// It fails on purpose until the screen exists: a gap is never a shortcut and never green.
//   WALK_STAFF_EMAIL=... WALK_STAFF_PASSWORD=... node scripts/verify/walk-confirm-payment.mjs http://localhost:3000
export const ROUTES = ["/dashboard/superadmin"]
import { startWalk } from './walk-lib.mjs'

const w = await startWalk('walk-confirm-payment')
if (await w.signIn('STAFF')) await w.open('/dashboard/superadmin')
w.gap('staff confirm a reported payment against bank proof', 'no staff confirmation route or screen exists yet (L3.4.1.4 NOT BUILT)')
await w.done()
