// Saved screen walk (decision 187): The monthly statement line for the flow fee is NOT BUILT (L3.4.1.4); this walk proves the statement opens.
// Labels and buttons are the screen's own words as the brief names them; a run that cannot find one
// reports a gap, never a shortcut. Never production (walk-lib refuses it).
//   WALK_OWNER_EMAIL=... WALK_OWNER_PASSWORD=... WALK_STATEMENT_MONTH=... node scripts/verify/walk-statement.mjs http://localhost:3000
export const ROUTES = ["/dashboard/settings/billing", "/api/payroll/statement"]
import { startWalk } from './walk-lib.mjs'

const w = await startWalk('walk-statement')
const id = w.target('STATEMENT_MONTH')
// The statement opens from a link, "Open your statement" (the walk looked for a button before).
// Opening it is a read: no Save is counted.
if (id && await w.signIn('OWNER') && await w.open(`/dashboard/settings/billing`)) {
  const link = w.p.getByRole('link', { name: /Open your statement/i }).first()
  const there = await link.count()
  w.r.ok('the screen has an Open your statement link', there > 0, there ? '' : 'gap: no such link on the screen')
  if (there) {
    await link.click()
    await w.p.waitForLoadState('load').catch(() => {})
    const said = await w.p.getByText(/Statement/i).first().waitFor({ timeout: 20000 }).then(() => true, () => false)
    w.r.screen(); await w.shot()
    w.r.ok('the statement opens and says so', said, said ? w.p.url().replace(w.a.base, '') : 'no Statement heading')
    await w.onReload(/Statement/i)
    await w.row(`/api/settings/plan`, (b) => b && typeof b === 'object', 'the plan the statement reads answers')
  }
}
await w.done()
