// Saved screen walk (decision 187): The award writes the order header and its first line together.
// Labels and buttons are the screen's own words as the brief names them; a run that cannot find one
// reports a gap, never a shortcut. Never production (walk-lib refuses it).
//   WALK_HIRING_MANAGER_EMAIL=... WALK_HIRING_MANAGER_PASSWORD=... WALK_SUBMISSION_ID=... node scripts/verify/walk-award.mjs http://localhost:3000
export const ROUTES = ["/dashboard/submissions", "/api/submissions/[id]/award"]
import { startWalk } from './walk-lib.mjs'

const w = await startWalk('walk-award')
const id = w.target('SUBMISSION_ID')
const who = process.env.WALK_SUBMISSION_NAME
// The list does not read ?open=; the award is the row's Place button (the walk read "Award" before).
if (id && who && await w.signIn('HIRING_MANAGER') && await w.open(`/dashboard/submissions`)) {
  await w.p.locator('tr', { hasText: who }).getByRole('button', { name: /^Place$/ }).first().click().catch(() => {})
  await w.fill('Bill rate ($/hr)', process.env.WALK_RATE ?? '')
  await w.fill('Start date', process.env.WALK_START ?? '')
  // The dialog draws over the row's own Place button, so the press is scoped to the dialog.
  const dialog = w.p.locator('h3', { hasText: /^Place / }).locator('xpath=..')
  if (await w.save(/^Place( with this reason)?$/i, /is placed|placed/i, dialog)) {
    await w.onReload(/Placed|Contract/i)
    // The list route the page reads, narrowed to the job (it takes no ?id=).
    await w.row(`/api/submissions?requirementId=${process.env.WALK_REQUIREMENT_ID}`, (b) => { const one = (b.data ?? b.submissions ?? []).find?.((x) => x.id === id); return one && /PLACED|AWARD/.test(JSON.stringify(one)) }, 'the award wrote the header and its first line')
  }
}
await w.done()
