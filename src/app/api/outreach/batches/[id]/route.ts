import { outreachNotYours } from '@/lib/outreach/rules-of-access'
import { NextRequest, NextResponse } from 'next/server'
import { hasPermission } from '@/lib/permissions'
import { queueSeat, refused, logRefusal } from '../../../decision-items/door'
import { mailLeaves } from '@/lib/notify/mail-leaves'
import { batchView, changeBatch } from '@/lib/outreach/batch'
import { OWNER_ROLE } from '@/lib/owner-rules'
import { OUTREACH_SETTINGS_HREF } from '@/lib/agents/tasks'

/**
 * GET /api/outreach/batches/:id  one batch, counted per contact
 *
 * Sent and bounced are counted from the mail sent; interested and
 * unsubscribed from the letters. There is no open rate, because Etyme
 * puts no tracking in a letter. Only this firm's own batches.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { seat, error } = await queueSeat(request)
  if (error) return error
  // The permission the menu link names, read here; then the one rule that also refuses a client.
  if (!hasPermission(seat.caller.permissions, 'vendors.read')) return refused(403, outreachNotYours(seat.caller)!)
  const notYours = outreachNotYours(seat.caller)
  if (notYours) return refused(403, notYours)
  const { id } = await params
  const view = await batchView(seat.companyId, id)
  if (!view) return refused(404, 'That batch is not one of this firm’s.')
  // Only the Owner may turn Outreach on, so only the Owner is shown the way to it.
  const { cardOwnerId, ...shown } = view
  // The controls are drawn only for a seat the POST below will take (D-009).
  const mayChange = seat.roleName === OWNER_ROLE || (cardOwnerId !== null && seat.personId === cardOwnerId)
  return NextResponse.json({ data: { ...shown, mayChange, mail: mailLeaves(), pausedHref: view.paused && seat.roleName === 'Owner' ? OUTREACH_SETTINGS_HREF : null } })
}

/**
 * POST /api/outreach/batches/:id   { act: REMOVE | PAUSE | RESUME | CANCEL, letterId? }
 *
 * D-009. A person changes a released batch: remove one letter, pause,
 * resume, or cancel what is left. None asks a new yes. Resume never sends
 * a letter again; cancel stops what is left and letters already sent stand.
 * A batch nobody has said yes to is refused: "Say Not now on its card."
 * The Owner, or the person the card was put to; anybody else is refused in
 * a sentence, and the refusal is logged before it is sent.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { seat, error } = await queueSeat(request)
  if (error) return error
  if (!hasPermission(seat.caller.permissions, 'vendors.read')) {
    await logRefusal(seat, { companyId: seat.companyId }, 'Refused a change to an outreach batch: the seat does not read Companies.')
    return refused(403, outreachNotYours(seat.caller)!)
  }
  const notYours = outreachNotYours(seat.caller)
  if (notYours) {
    await logRefusal(seat, { companyId: seat.companyId }, 'Refused a change to an outreach batch: outreach is not this seat’s.')
    return refused(403, notYours)
  }
  const { id } = await params
  const body = await request.json().catch(() => ({}))
  const out = await changeBatch({ companyId: seat.companyId, personId: seat.personId, heldAs: seat.heldAs, isOwner: seat.roleName === OWNER_ROLE }, id, body)
  if (!out.ok) {
    if (out.refusedWho) await logRefusal(seat, { companyId: seat.companyId }, `Refused a change to outreach batch ${id}: ${out.says}`)
    return refused(out.status, out.says, out.field)
  }
  return NextResponse.json({ data: { message: out.says } })
}
