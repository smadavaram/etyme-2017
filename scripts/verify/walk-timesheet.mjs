// Saved screen walk (decision 187): Only the worker files hours (CLAUDE.md, Money).
// Labels and buttons are the screen's own words as the brief names them; a run that cannot find one
// reports a gap, never a shortcut. Never production (walk-lib refuses it).
//   WALK_WORKER_EMAIL=... WALK_WORKER_PASSWORD=... WALK_WEEK_ID=... node scripts/verify/walk-timesheet.mjs http://localhost:3000
export const ROUTES = ["/dashboard/timesheets", "/api/timesheets"]
import { startWalk } from './walk-lib.mjs'

const w = await startWalk('walk-timesheet')
const id = w.target('WEEK_ID')
if (id && await w.signIn('WORKER') && await w.open(`/dashboard/timesheets?id=${id}`)) {
  // ?id= opens the week read-only; an OPEN week is changed by clicking its row, which opens it to its days.
  await w.p.getByRole('dialog').getByRole('button', { name: 'Close' }).first().click({ timeout: 5000 }).catch(() => {})
  // The client's cell: the name and the period are links of their own, and the row's last cell holds "→ Submit".
  await w.p.getByRole('row').filter({ hasText: process.env.WALK_WORKER_NAME ?? '' }).first().getByRole('cell').nth(2).click({ timeout: 10000 }).catch(() => {})
  await w.p.getByText('Hours per day').first().waitFor({ timeout: 15000 }).catch(() => {})
  await w.shot()
  await w.fill('Monday', 8)
  await w.fill('Tuesday', 8)
  await w.fill('Wednesday', 8)
  await w.fill('Thursday', 8)
  await w.fill('Friday', 8)
  if (await w.save(/^(Save the week|File it again)$/, /Saved [\d.]+ hours|filed|sent for approval/i)) {
    // ?id= reopens the week read-only after the Save, over the row; the worker closes it, as at the start.
    await w.p.getByRole('dialog').getByRole('button', { name: 'Close' }).first().click({ timeout: 5000 }).catch(() => {})
    // Then the worker submits it from the row ("→ Submit").
    if (await w.save(/^\W*Submit$/i, /submitted|sent for approval/i)) {
      await w.onReload(/Submitted|Waiting for approval/i)
      await w.row(`/api/timesheets`, (b) => JSON.stringify(b).includes(id), 'the week is on the timesheet list')
    }
  }
}
await w.done()
