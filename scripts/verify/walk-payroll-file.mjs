// Saved screen walk (decision 187): Stored pay periods (lane M5): a second file says addition or replacement.
// Labels and buttons are the screen's own words as the brief names them; a run that cannot find one
// reports a gap, never a shortcut. Never production (walk-lib refuses it).
//   WALK_PAYROLL_EMAIL=... WALK_PAYROLL_PASSWORD=... WALK_PERIOD_START=... node scripts/verify/walk-payroll-file.mjs http://localhost:3000
export const ROUTES = ["/dashboard/payroll", "/api/payroll/export"]
import { startWalk } from './walk-lib.mjs'

const w = await startWalk('walk-payroll-file')
const id = w.target('PERIOD_START')
if (id && await w.signIn('PAYROLL') && await w.open(`/dashboard/payroll?period=${id}`)) {

  if (await w.save(/pay file|Export/i, /pay file|downloaded|addition|replaces/i)) {
    await w.onReload(/Pay file/i)
    await w.row(`/api/payroll/periods`, (b) => JSON.stringify(b).includes(id), 'the pay period is written')
  }
}
await w.done()
