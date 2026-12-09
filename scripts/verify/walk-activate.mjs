// Saved screen walk (decision 187): Nobody starts without the paper that lets them.
// Labels and buttons are the screen's own words as the brief names them; a run that cannot find one
// reports a gap, never a shortcut. Never production (walk-lib refuses it).
//   WALK_CONTRACT_MANAGER_EMAIL=... WALK_CONTRACT_MANAGER_PASSWORD=... WALK_CONTRACT_ID=... node scripts/verify/walk-activate.mjs http://localhost:3000
export const ROUTES = ["/dashboard/contracts", "/api/contracts/[id]/activate"]
import { startWalk } from './walk-lib.mjs'

const w = await startWalk('walk-activate')
const id = w.target('CONTRACT_ID')
if (id && await w.signIn('CONTRACT_MANAGER') && await w.open(`/dashboard/contracts?open=${id}`)) {

  // A start that warns asks "Why start anyway" before "Activate with a reason" can be pressed.
  if (await w.p.getByLabel('Why start anyway').count()) await w.fill('Why start anyway', process.env.WALK_REASON ?? '')
  if (await w.save(/^Activate( with a reason)?$/i, /Contract activated|cannot start/i)) {
    await w.onReload(/Active|cannot start/i)
    // A started contract reads IN_PROGRESS in the record (the walk read ACTIVE before); a refused
    // start leaves the row a DRAFT, and the screen's sentence names the paper.
    const refused = await w.p.getByText(/cannot start/i).first().isVisible().catch(() => false)
    await w.row(`/api/placements/${id}`, (b) => /"state":"(IN_PROGRESS|ACTIVE)"/.test(JSON.stringify(b)) || (refused && /"state":"DRAFT"/.test(JSON.stringify(b))), 'the contract reads active, or the refusal names the missing paper')
  }
}
await w.done()
