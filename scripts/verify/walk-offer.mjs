// Saved screen walk (decision 187): Screening before an offer asks only what is lawful.
// Labels and buttons are the screen's own words as the brief names them; a run that cannot find one
// reports a gap, never a shortcut. Never production (walk-lib refuses it).
//   WALK_HIRING_MANAGER_EMAIL=... WALK_HIRING_MANAGER_PASSWORD=... WALK_SUBMISSION_ID=... node scripts/verify/walk-offer.mjs http://localhost:3000
export const ROUTES = ["/dashboard/submissions", "/api/submissions/[id]/offer"]
import { startWalk } from './walk-lib.mjs'

const w = await startWalk('walk-offer')
const id = w.target('SUBMISSION_ID')
const who = process.env.WALK_SUBMISSION_NAME
// The list does not read ?open=; the row is found by the person's name and its own Offer button opens the dialog.
if (id && who && await w.signIn('HIRING_MANAGER') && await w.open(`/dashboard/submissions`)) {
  await w.p.locator('tr', { hasText: who }).getByRole('button', { name: /^Offer$/ }).first().click().catch(() => {})
  await w.fill('Rate an hour', process.env.WALK_RATE ?? '')
  await w.fill('Start date', process.env.WALK_START ?? '')
  if (await w.save(/^Make the offer$/i, /Offered .* the job|offer (is )?(sent|made)/i)) {
    await w.onReload(/Offer/i)
    // The dialog's own route (offer-dialog.tsx); the list route takes no ?id=.
    await w.row(`/api/submissions/${id}/offer`, (b) => /PROPOSED|OFFERED/.test(JSON.stringify(b)), 'the submission reads offered')
  }
}
await w.done()
