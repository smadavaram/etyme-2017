// Saved screen walk (decision 187): Accepted only with the document shown named, on an edition not retired (editionToRecord).
// Labels and buttons are the screen's own words as the brief names them; a run that cannot find one
// reports a gap, never a shortcut. Never production (walk-lib refuses it).
//   WALK_HR_EMAIL=... WALK_HR_PASSWORD=... WALK_PERSON_ID=... node scripts/verify/walk-i9.mjs http://localhost:3000
export const ROUTES = ["/dashboard/compliance", "/api/documents"]
import { startWalk } from './walk-lib.mjs'

const w = await startWalk('walk-i9')
const id = w.target('PERSON_ID')
if (id && await w.signIn('HR') && await w.open(`/dashboard/compliance?record=I9&person=${id}`)) {
  // The screen's own words (record-check.tsx); the walk read "Document shown" and "Edition" before.
  await w.fill('Edition printed at the foot of the form', process.env.WALK_EDITION ?? '')
  await w.fill('The document shown', process.env.WALK_DOC ?? '')
  await w.fill('Its number', process.env.WALK_DOC_NUMBER ?? '')
  await w.fill('The day it runs out, as printed', process.env.WALK_DOC_EXPIRES ?? '')
  if (await w.save(/Put it on file/i, /completed the I-9|I-9 for .* is on file|I-9 (is )?(accepted|on file|recorded)/i)) {
    await w.onReload(/I-9/)
    // The I-9 is a verification read by the page's own route, not a document row.
    await w.row(`/api/compliance`, (b) => { const s = JSON.stringify(b); return s.includes(id) && /I9|I-9/.test(s) }, 'the I-9 row is on the person record')
  }
}
await w.done()
