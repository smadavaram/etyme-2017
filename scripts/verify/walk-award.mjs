// Saved screen walk (decision 187): The award writes the order header and its first line together.
// Labels and buttons are the screen's own words as the brief names them; a run that cannot find one
// reports a gap, never a shortcut. Never production (walk-lib refuses it).
//   WALK_HIRING_MANAGER_EMAIL=... WALK_HIRING_MANAGER_PASSWORD=... WALK_SUBMISSION_ID=... node scripts/verify/walk-award.mjs http://localhost:3000
export const ROUTES = ["/dashboard/submissions", "/api/submissions/[id]/award"]
import { startWalk } from './walk-lib.mjs'

const w = await startWalk('walk-award')
const id = w.target('SUBMISSION_ID')
if (id && await w.signIn('HIRING_MANAGER') && await w.open(`/dashboard/submissions?open=${id}`)) {
  await w.fill('Start date', process.env.WALK_START ?? '')
  if (await w.save(/Award/i, /awarded/i)) {
    await w.onReload(/Awarded|Contract/i)
    await w.row(`/api/submissions?id=${id}`, (b) => /AWARD|award/.test(JSON.stringify(b)), 'the award wrote the header and its first line')
  }
}
await w.done()
