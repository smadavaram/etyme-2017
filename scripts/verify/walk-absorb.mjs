// Saved screen walk (decision 187): the firm's Owner chooses who pays one client's 1% flow fee (decision 189, rule 2),
// on Settings → Plan & billing, with a reason kept on the record. The walk changes the choice whichever way it stands,
// so a second run on the same world still saves a change. Never production (walk-lib refuses it).
//   WALK_OWNER_EMAIL=... WALK_OWNER_PASSWORD=... WALK_ABSORB_CLIENT_NAME=... WALK_ABSORB_REASON=... node scripts/verify/walk-absorb.mjs http://localhost:3000
export const ROUTES = ["/dashboard/settings/billing"]
import { startWalk } from './walk-lib.mjs'

const w = await startWalk('walk-absorb')
const client = w.target('ABSORB_CLIENT_NAME')
const reason = w.target('ABSORB_REASON')
const API = '/api/settings/billing/absorb'
if (client && reason && await w.signIn('OWNER') && await w.open('/dashboard/settings/billing')) {
  // Read only: which way the fee goes now, so the walk asks for the other way.
  const before = await w.p.request.get(`${w.a.base}${API}`).then((r) => r.json(), () => null)
  const youPayNow = before?.data?.clients?.find((c) => c.name === client)?.absorb === true
  w.r.ok(`the client ${client} is listed for the Owner`, Boolean(before?.data?.clients?.some((c) => c.name === client)), API)
  const want = !youPayNow

  if (await w.fill('Client', client) && await w.fill('Who pays the fee', want ? 'We pay it' : 'The client pays it') && await w.fill('Reason for the change', reason)) {
    if (await w.save('Save who pays', want ? /You pay this client’s fee/ : /The client pays its own fee/)) {
      await w.onReload(client)
      const chip = await w.p.locator(`[data-absorb-row="${client}"]`).getByText(want ? /^You pay$/ : /^Client pays$/).count()
      w.r.ok('after a reload, the client row reads the new choice', chip > 0, want ? 'You pay' : 'Client pays')
      await w.row(API, (b) => b?.data?.clients?.find((c) => c.name === client)?.absorb === want, `${client} reads ${want ? 'you pay' : 'client pays'}, with the reason kept`)
      await w.row(API, (b) => b?.data?.clients?.find((c) => c.name === client)?.reason === reason, 'the reason is on the record')
    }
  }
}
await w.done()
