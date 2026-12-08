// Saved screen walk (decision 187): Lapsed cover blocks a start until a renewal in force today is on file (lane P1).
// Labels and buttons are the screen's own words as the brief names them; a run that cannot find one
// reports a gap, never a shortcut. Never production (walk-lib refuses it).
//   WALK_PROCUREMENT_EMAIL=... WALK_PROCUREMENT_PASSWORD=... WALK_SUPPLIER_ID=... node scripts/verify/walk-insurance.mjs http://localhost:3000
export const ROUTES = ["/dashboard/suppliers", "/api/documents"]
import { startWalk } from './walk-lib.mjs'

const w = await startWalk('walk-insurance')
const id = w.target('SUPPLIER_ID')
if (id && await w.signIn('PROCUREMENT') && await w.open(`/dashboard/suppliers?company=${id}`)) {
  await w.fill('Certificate', process.env.WALK_FILE ?? '')
  await w.fill('Cover starts', process.env.WALK_FROM ?? '')
  await w.fill('Cover ends', process.env.WALK_TO ?? '')
  if (await w.save(/Save|Upload|Record/i, /received|recorded/i)) {
    await w.onReload(/Insurance|Certificate/i)
    await w.row(`/api/documents?companyId=${id}`, (b) => /INSURANCE|insurance/.test(JSON.stringify(b)), 'the certificate row is on the supplier')
  }
}
await w.done()
