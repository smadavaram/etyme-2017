// Saved screen walk (decision 187): Etyme's staff ask for a refund of part of a paid Etyme invoice (decision 189,
// rule 6), on the Superadmin page. A refund is decided by another person (maker-checker), so the walk also proves the
// one who asked is offered no way to decide it. A second staff member then presses Approve refund, and the approval is a
// credit note against the original invoice (Pax's ruling 2026-12-12, commit e263c8f: a refund is a credit note, never an
// edit; one person asks and a different person approves). Never production (walk-lib refuses it).
//   WALK_STAFF_EMAIL=... WALK_STAFF_PASSWORD=... WALK_STAFF2_EMAIL=... WALK_STAFF2_PASSWORD=... WALK_PAID_INVOICE_ID=... WALK_PAID_INVOICE_NO=... WALK_REFUND_AMOUNT=... WALK_REFUND_REASON=... node scripts/verify/walk-refund.mjs http://localhost:3000
export const ROUTES = ["/dashboard/superadmin"]
import { startWalk } from './walk-lib.mjs'

const w = await startWalk('walk-refund')
const id = w.target('PAID_INVOICE_ID')
const no = w.target('PAID_INVOICE_NO')
const amount = w.target('REFUND_AMOUNT')
const reason = w.target('REFUND_REASON')
const cents = amount ? Math.round(Number(amount) * 100) : NaN
const API = '/api/billing/staff-payments'
const asked = (b) => (b?.data?.refunds ?? []).filter((r) => r.invoice?.id === id && r.status === 'REQUESTED' && r.amountCents === cents && r.reason === reason)
if (id && no && amount && reason && await w.signIn('STAFF') && await w.open('/dashboard/superadmin')) {
  if (await w.fill(`Refund amount for ${no}`, amount) && await w.fill(`Refund reason for ${no}`, reason)) {
    if (await w.save(`Ask for a refund of ${no}`, 'Refund asked for. Another person approves it.')) {
      await w.onReload(reason)
      const row = w.p.locator('[data-refunds] [data-refund-row]').filter({ hasText: reason }).first()
      const waiting = await row.count()
      w.r.ok('after a reload, the refund waits under refunds waiting', waiting > 0, waiting ? '' : 'no waiting refund row')
      const own = waiting ? await row.getByText('You asked').count() : 0
      const refuse = waiting ? await row.getByRole('button', { name: 'Refuse refund' }).count() : 0
      w.r.ok('the person who asked is offered no way to decide it', own > 0 && refuse === 0, `You asked ${own}, Refuse ${refuse}`)
      await w.row(API, (b) => asked(b).length > 0, `a refund of ${amount} on ${no} waits for another person`)
      // The second person: a different staff seat signs in and approves it.
      await w.p.context().clearCookies()
      if (await w.signIn('STAFF2') && await w.open('/dashboard/superadmin')) {
        const theirs = w.p.locator('[data-refunds] [data-refund-row]').filter({ hasText: reason }).first()
        if (await w.save('Approve refund', `Refund approved. A credit note against ${no} is issued.`, theirs)) {
          await w.onReload(reason)
          const done = w.p.locator('[data-refunds-decided] [data-refund-row]').filter({ hasText: reason }).first()
          const approved = await done.getByText('Approved').count()
          await w.shot()
          w.r.ok('after a reload, the refund reads Approved under refunds decided', approved > 0, approved ? '' : 'no Approved row')
          await w.row(API, (b) => (b?.data?.refunds ?? []).some((r) => r.invoice?.id === id && r.reason === reason && r.amountCents === cents && r.status === 'APPROVED' && r.approvedByPersonId && r.approvedByPersonId !== r.requestedByPersonId), `the refund of ${amount} on ${no} is approved by a second person`)
        }
      }
    }
  }
}
await w.done()
