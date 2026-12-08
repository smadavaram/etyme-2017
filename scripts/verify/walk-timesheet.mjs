// Saved screen walk (decision 187): Only the worker files hours (CLAUDE.md, Money).
// Labels and buttons are the screen's own words as the brief names them; a run that cannot find one
// reports a gap, never a shortcut. Never production (walk-lib refuses it).
//   WALK_WORKER_EMAIL=... WALK_WORKER_PASSWORD=... WALK_WEEK_ID=... node scripts/verify/walk-timesheet.mjs http://localhost:3000
export const ROUTES = ["/dashboard/timesheets", "/api/timesheets"]
import { startWalk } from './walk-lib.mjs'

const w = await startWalk('walk-timesheet')
const id = w.target('WEEK_ID')
if (id && await w.signIn('WORKER') && await w.open(`/dashboard/timesheets?week=${id}`)) {
  await w.fill('Monday', 8)
  await w.fill('Tuesday', 8)
  await w.fill('Wednesday', 8)
  await w.fill('Thursday', 8)
  await w.fill('Friday', 8)
  if (await w.save(/Submit|File/i, /submitted|sent for approval/i)) {
    await w.onReload(/Submitted|Waiting for approval/i)
    await w.row(`/api/timesheets`, (b) => JSON.stringify(b).includes(id), 'the week is on the timesheet list')
  }
}
await w.done()
