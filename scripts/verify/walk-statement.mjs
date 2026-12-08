// Saved screen walk (decision 187): The monthly statement line for the flow fee is NOT BUILT (L3.4.1.4); this walk proves the statement opens.
// Labels and buttons are the screen's own words as the brief names them; a run that cannot find one
// reports a gap, never a shortcut. Never production (walk-lib refuses it).
//   WALK_OWNER_EMAIL=... WALK_OWNER_PASSWORD=... WALK_STATEMENT_MONTH=... node scripts/verify/walk-statement.mjs http://localhost:3000
export const ROUTES = ["/dashboard/settings/billing", "/api/payroll/statement"]
import { startWalk } from './walk-lib.mjs'

const w = await startWalk('walk-statement')
const id = w.target('STATEMENT_MONTH')
if (id && await w.signIn('OWNER') && await w.open(`/dashboard/settings/billing`)) {

  if (await w.save(/Statement/i, /Statement/i)) {
    await w.onReload(/Statement/i)
    await w.row(`/api/settings/plan`, (b) => b && typeof b === 'object', 'the plan the statement reads answers')
  }
}
await w.done()
