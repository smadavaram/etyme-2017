// Saved screen walk (decision 187) for a form the Dec 20 plan names and no screen offers yet.
// It fails on purpose until the screen exists: a gap is never a shortcut and never green.
//   WALK_STAFF_EMAIL=... WALK_STAFF_PASSWORD=... node scripts/verify/walk-refund.mjs http://localhost:3000
export const ROUTES = ["/dashboard/superadmin"]
import { startWalk } from './walk-lib.mjs'

const w = await startWalk('walk-refund')
if (await w.signIn('STAFF')) await w.open('/dashboard/superadmin')
w.gap('staff record a refund naming an Etyme invoice or a client payment', 'no refund route or screen exists yet (L3.4.1.4 NOT BUILT)')
await w.done()
