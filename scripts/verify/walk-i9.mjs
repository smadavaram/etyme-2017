// Saved screen walk (decision 187): Accepted only with the document shown named, on an edition not retired (editionToRecord).
// Labels and buttons are the screen's own words as the brief names them; a run that cannot find one
// reports a gap, never a shortcut. Never production (walk-lib refuses it).
//   WALK_HR_EMAIL=... WALK_HR_PASSWORD=... WALK_PERSON_ID=... node scripts/verify/walk-i9.mjs http://localhost:3000
export const ROUTES = ["/dashboard/compliance", "/api/documents"]
import { startWalk } from './walk-lib.mjs'

const w = await startWalk('walk-i9')
const id = w.target('PERSON_ID')
if (id && await w.signIn('HR') && await w.open(`/dashboard/compliance?person=${id}`)) {
  await w.fill('Document shown', process.env.WALK_DOC ?? '')
  await w.fill('Edition', process.env.WALK_EDITION ?? '')
  if (await w.save(/Accept|Record/i, /I-9 (is )?(accepted|on file|recorded)/i)) {
    await w.onReload(/I-9/)
    await w.row(`/api/documents?personId=${id}`, (b) => JSON.stringify(b).includes('I9') || JSON.stringify(b).includes('I-9'), 'the I-9 row is on the person record')
  }
}
await w.done()
