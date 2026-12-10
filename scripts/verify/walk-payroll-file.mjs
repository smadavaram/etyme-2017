// Saved screen walk (decision 187): Stored pay periods (lane M5): a second file says addition or replacement.
// Labels and buttons are the screen's own words as the brief names them; a run that cannot find one
// reports a gap, never a shortcut. Never production (walk-lib refuses it).
//   WALK_PAYROLL_EMAIL=... WALK_PAYROLL_PASSWORD=... WALK_PERIOD_START=... node scripts/verify/walk-payroll-file.mjs http://localhost:3000
export const ROUTES = ["/dashboard/payroll", "/api/payroll/export"]
import { startWalk } from './walk-lib.mjs'

const w = await startWalk('walk-payroll-file')
const id = w.target('PERIOD_START')
// The page lists pay by period only once the Owner set the Sunday periods count from (Settings > Payroll).
// The Owner sets it on the screen first; the period the walk opens is counted from that Sunday.
if (id && await w.signIn('OWNER') && await w.open('/dashboard/settings?tab=cycles')) {
  await w.fill('The Sunday your pay periods are counted from', id)
  if (await w.save(/^Save payroll$/, /One more press|saved|Saved/i)) {
    const confirm = w.p.getByRole('button', { name: 'Yes, count pay periods from the new Sunday' })
    if (await confirm.count()) await w.save('Yes, count pay periods from the new Sunday', /saved|Saved|counted from/i)
  }
  await w.p.context().clearCookies()
}
if (id && await w.signIn('PAYROLL') && await w.open(`/dashboard/payroll?period=${id}`)) {
  // The page opens on the current period; the payroll seat chooses the walked one in the Pay period box.
  const periodBox = w.p.getByLabel('Pay period').first()
  await periodBox.waitFor({ timeout: 15000 }).catch(() => {})
  const value = await periodBox.locator('option').evaluateAll((os, d) => os.map((o) => o.value).find((v) => v.startsWith(d)) ?? null, id).catch(() => null)
  w.r.ok(`the screen offers the pay period from ${id}`, Boolean(value), value ? '' : 'gap: no such pay period to choose')
  if (value) { await periodBox.selectOption(value); await w.p.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {}) }
  // Pay never goes out before it is worked out. Where the screen says "Press Calculate first", the
  // payroll seat presses Calculate on the screen, as a person would; nothing is written around it.
  await w.p.getByText(/Press Calculate first/).first().waitFor({ timeout: 15000 }).catch(() => {})
  if (await w.p.getByText(/Press Calculate first/).count()) await w.save(/^Calculate \(\d+\)$/, /Worked out pay for/)
  // The pay file is a download link, not a button: pressed, the browser saves the file.
  const link = w.p.getByRole('link', { name: 'Download pay file' }).first()
  const there = await link.count()
  w.r.ok('the screen has a Download pay file link', there > 0, there ? '' : 'gap: no such link on the screen (the period may not be worked out)')
  if (there) {
    const [dl] = await Promise.all([w.p.waitForEvent('download', { timeout: 30000 }).catch(() => null), link.click()])
    w.r.saved()
    await w.shot()
    w.r.ok('the pay file downloads, named for the period', Boolean(dl), dl ? dl.suggestedFilename() : 'no download')
    // Proof one: a sentence on the screen saying the file was made (or, on a second file, addition or replacement).
    const said = await w.p.getByText(/pay file (was )?(made|downloaded)|addition|replaces/i).first().waitFor({ timeout: 10000 }).then(() => true, () => false)
    w.r.ok('after Download pay file, the screen says so', said, said ? '' : 'no sentence: the link downloads and the screen says nothing')
    await w.onReload(/Download pay file|Pay file/i)
    await w.row('/api/payroll/periods', (b) => (b.data ?? []).some((q) => String(q.start ?? q.periodStart ?? '').startsWith(id) && q.fileMadeAt), 'the pay period is written, with its file')
  }
}
await w.done()
