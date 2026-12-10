// Saved screen walk (decision 187): Lapsed cover blocks a start until a renewal in force today is on file (lane P1).
// Labels and buttons are the screen's own words as the brief names them; a run that cannot find one
// reports a gap, never a shortcut. Never production (walk-lib refuses it).
//   WALK_PROCUREMENT_EMAIL=... WALK_PROCUREMENT_PASSWORD=... WALK_SUPPLIER_ID=... node scripts/verify/walk-insurance.mjs http://localhost:3000
export const ROUTES = ["/dashboard/documents", "/api/me/papers"]
import { startWalk } from './walk-lib.mjs'

// The supplier records its own insurance on Company paperwork ("The supplier records its insurance;
// Procurement checks it here", suppliers page). The certificate is the general liability one.
const w = await startWalk('walk-insurance')
const id = w.target('SUPPLIER_ID')
if (id && await w.signIn('OWNER') && await w.open('/dashboard/documents')) {
  const row = w.p.locator('div.p-4').filter({ hasText: /general liability/i }).first()
  const put = row.getByRole('button', { name: /Put (a newer one )?on file/ })
  const there = await put.count()
  w.r.ok('Company paperwork offers the general liability certificate', there > 0, there ? '' : 'gap: no such row on the screen')
  if (there) {
    await put.first().click()
    const dialog = w.p.getByRole('dialog')
    await w.fill('The file', process.env.WALK_FILE ?? '')
    if (await dialog.getByLabel('Number on it').count()) await w.fill('Number on it', 'GL-WALK-1')
    if (await dialog.getByLabel('Issued by').count()) await w.fill('Issued by', 'Walk Insurance Brokers')
    await w.fill('Starts', process.env.WALK_FROM ?? '')
    await w.fill('Runs out', process.env.WALK_TO ?? '')
    if (await w.save(/^Put on file$/, /on file|received|Arrived/i, dialog)) {
      await w.onReload(/runs out/i)
      await w.row('/api/me/papers?view=own', (b) => /INSURANCE_GL/.test(JSON.stringify(b)) && /runs out|expiresAt|validUntil/i.test(JSON.stringify(b)), 'the certificate is on the firm\'s papers')
    }
  }
}
await w.done()
