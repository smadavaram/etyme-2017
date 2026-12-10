// Saved screen walk (decision 187): a company that pays twice a month.
// The Owner chooses "Twice a month" in Settings > Payroll and presses Save; the AP & Payroll seat
// then reads Payroll by the twice-a-month period. It runs last: it changes the company's pay period.
// Labels and buttons are the screen's own words; a run that cannot find one reports a gap,
// never a shortcut. Never production (walk-lib refuses it).
//   WALK_OWNER_EMAIL=... WALK_OWNER_PASSWORD=... WALK_PAYROLL_EMAIL=... WALK_PAYROLL_PASSWORD=... \
//     node scripts/verify/walk-payroll-semimonthly.mjs http://localhost:3000
export const ROUTES = ['/dashboard/settings?tab=cycles', '/api/settings/payroll', '/dashboard/payroll', '/api/payroll']
import { startWalk } from './walk-lib.mjs'

const w = await startWalk('walk-payroll-semimonthly')
if (await w.signIn('OWNER') && await w.open('/dashboard/settings?tab=cycles')) {
  const group = w.p.getByRole('group', { name: 'Pay period' })
  const choice = group.getByRole('button', { name: 'Twice a month' })
  const there = await choice.count()
  w.r.ok('the screen offers Twice a month as a pay period', there > 0, there ? '' : 'gap: no such choice on the screen')
  if (there) {
    if ((await choice.getAttribute('aria-pressed')) !== 'true') await choice.click()
    if (await w.save(/^Save payroll$/, /saved|Twice a month|twice a month/i)) {
      await w.p.reload({ waitUntil: 'load' })
      await w.p.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {})
      const pressed = await w.p.getByRole('group', { name: 'Pay period' }).getByRole('button', { name: 'Twice a month' }).getAttribute('aria-pressed').catch(() => null)
      w.r.ok('after a reload, Twice a month is still the chosen pay period', pressed === 'true', String(pressed))
      await w.row('/api/settings/payroll', (b) => JSON.stringify(b).includes('"payPeriod":"SEMIMONTHLY"'), 'the company pays twice a month')
    }
  }
}
// The payroll seat reads the twice-a-month period on Payroll: a period ends on the 15th or at month end.
const ctx = await w.p.context()
await ctx.clearCookies()
if (await w.signIn('PAYROLL') && await w.open('/dashboard/payroll')) {
  const says = await w.p.getByText(/twice a month/i).first().waitFor({ timeout: 15000 }).then(() => true, () => false)
  w.r.ok('Payroll says the company pays twice a month', says, says ? '' : 'no "twice a month" on Payroll')
  await w.row('/api/payroll', (b) => {
    const periods = b?.data?.payPeriods?.periods ?? b?.payPeriods?.periods ?? []
    // Each twice-a-month period ends on the 15th or on the last day of its month.
    return periods.length > 0 && periods.every((q) => {
      const end = String(q.end ?? '').slice(0, 10)
      if (!end) return false
      const [y, m, d] = end.split('-').map(Number)
      const last = new Date(Date.UTC(y, m, 0)).getUTCDate()
      return d === 15 || d === last
    })
  }, 'every pay period ends on the 15th or at month end')
}
await w.done()
