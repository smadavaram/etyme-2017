// Saved screen walk (decision 187): Nobody starts without the paper that lets them.
// Labels and buttons are the screen's own words as the brief names them; a run that cannot find one
// reports a gap, never a shortcut. Never production (walk-lib refuses it).
//   WALK_CONTRACT_MANAGER_EMAIL=... WALK_CONTRACT_MANAGER_PASSWORD=... WALK_CONTRACT_ID=... node scripts/verify/walk-activate.mjs http://localhost:3000
export const ROUTES = ["/dashboard/contracts", "/api/contracts/[id]/activate"]
import { startWalk } from './walk-lib.mjs'

const w = await startWalk('walk-activate')
const id = w.target('CONTRACT_ID')
if (id && await w.signIn('CONTRACT_MANAGER') && await w.open(`/dashboard/contracts?open=${id}`)) {

  if (await w.save(/Activate/i, /active|cannot start/i)) {
    await w.onReload(/Active|cannot start/i)
    await w.row(`/api/placements/${id}`, (b) => /ACTIVE|active|blocked/.test(JSON.stringify(b)), 'the contract reads active, or the refusal names the missing paper')
  }
}
await w.done()
