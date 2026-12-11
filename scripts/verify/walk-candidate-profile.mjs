// Saved screen walk (decision 187) for decision 211: the candidate profile.
// A recruiter adds a consultant whose name and skill hold spaces, opens the record,
// sees the same field set every record carries (title, work authorization, notes,
// phone, résumé), edits the name, and asks to make the profile public.
// Labels are the screen's own words; a field or button the screen lacks is a gap,
// never a shortcut. No database client. Never production (walk-lib refuses it).
//   WALK_OWNER_EMAIL=... WALK_OWNER_PASSWORD=... node scripts/verify/walk-candidate-profile.mjs http://localhost:3100
export const ROUTES = ['/dashboard/consultants', '/api/consultants', '/api/consultants/[id]']
import { randomBytes } from 'node:crypto'
import { startWalk } from './walk-lib.mjs'

const w = await startWalk('walk-candidate-profile')
const { p, r } = w
const tag = randomBytes(3).toString('hex')
const NAME = 'Anudeep Kumar Panchireddy'
const RENAMED = 'Anudeep K. Panchireddy'
const EMAIL = `anudeep.${tag}@walk.localhost`
const SKILL = 'Java Developer'

/** Fills by label; where the label is not tied to its box, the gap is counted and the box is reached by its placeholder so the walk can go on. */
async function fillOr(label, placeholder, value) {
  if (await w.fill(label, value)) return true
  const f = p.getByPlaceholder(placeholder).first()
  if (!(await f.count())) return false
  await f.fill(value)
  return true
}

if (await w.signIn('OWNER') && await w.open('/dashboard/consultants')) {
  await p.getByRole('button', { name: 'Add consultant' }).first().click().catch(() => {})
  await w.shot()
  await fillOr('Full name *', 'First and last name', NAME)
  await fillOr('Email *', '@', EMAIL)
  await w.fill('Skills', `${SKILL},`)
  await w.fill('Phone', '+1 555 0100')
  await w.fill('Work authorization', 'US citizen')
  await w.fill('Notes', 'Walk 211')
  if (await w.save(/Add and ask them|Add employee/, new RegExp(`${NAME}|added|asked`, 'i'))) {
    const nameKept = await p.getByText(NAME).first().waitFor({ timeout: 10000 }).then(() => true, () => false)
    r.ok('the name keeps its spaces on the list', nameKept, nameKept ? '' : `"${NAME}" not on the list`)
    await w.onReload(NAME)
    await w.row('/api/consultants', (b) => { const s = JSON.stringify(b); return s.includes(NAME) && s.includes(SKILL) }, 'the record holds the spaced name and the spaced skill')

    // Open the record.
    await p.getByText(NAME).first().click().catch(() => {})
    await p.waitForTimeout(1500)
    await w.shot()
    const drawer = p.locator('body')
    for (const field of ['Title', 'Work authorization', 'Phone', 'Résumé', 'Notes']) {
      const seen = await drawer.getByText(new RegExp(`^${field}`, 'i')).first().count()
      r.ok(`the record shows ${field}, as every record does`, seen > 0, seen ? '' : 'gap: not on the record')
    }
    const skillSeen = await p.getByText(SKILL, { exact: true }).first().count()
    r.ok('the record shows the skill with its space', skillSeen > 0, skillSeen ? '' : `"${SKILL}" not shown`)
    const internal = await p.getByText(/^Your note:/).count()
    r.ok('the record names notes as Notes, never "Your note"', internal === 0, internal ? '"Your note:" shown' : '')

    // The profile pair for the owner's visual pass.
    await p.screenshot({ path: 'docs/screens/profile-211/profile-1440.png', fullPage: true }).catch(() => {})
    await p.setViewportSize({ width: 390, height: 844 })
    await p.screenshot({ path: 'docs/screens/profile-211/profile-390.png', fullPage: true }).catch(() => {})
    await p.setViewportSize({ width: 1440, height: 900 })

    // Edit the name.
    if (await w.fill('Name', RENAMED)) {
      if (await w.save('Save', /Saved/i)) {
        await w.onReload(RENAMED)
        await w.row('/api/consultants', (b) => JSON.stringify(b).includes(RENAMED), 'the record holds the edited name')
      }
    } else w.gap('the name is editable on the record', 'no Name field on the record')

    // Ask to make the profile public (decision 211 addition 3, her yes per decision 170).
    const ask = p.getByRole('button', { name: /make (it |the profile )?public|ask .*public|public link/i }).first()
    if (await ask.count()) await w.save(/make (it |the profile )?public|ask .*public|public link/i, /asked|waiting on|her yes|public/i)
    else w.gap('the record offers "Make public", asking for her yes', 'no such button on the record')
  }
}
await w.done()
