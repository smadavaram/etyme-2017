// Saved screen walk (decision 187) for a form the Dec 20 plan names and no screen offers yet.
// It fails on purpose until the screen exists: a gap is never a shortcut and never green.
//   WALK_OWNER_EMAIL=... WALK_OWNER_PASSWORD=... node scripts/verify/walk-absorb.mjs http://localhost:3000
export const ROUTES = ["/dashboard/settings/billing"]
import { startWalk } from './walk-lib.mjs'

const w = await startWalk('walk-absorb')
if (await w.signIn('OWNER')) await w.open('/dashboard/settings/billing')
w.gap('the agency absorbs one client fee', 'no absorb setting screen exists yet (L3.4.1.4 NOT BUILT)')
await w.done()
