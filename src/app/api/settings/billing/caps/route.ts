import { NextRequest, NextResponse } from 'next/server'
import { getCallerContext, realPersonId } from '@/lib/api-context'
import { accessActor, recordRefusal, type AccessAction } from '@/lib/access-log'
import { prisma } from '@/lib/db'
import { OWNER_ROLE } from '@/lib/owner-rules'
import { liftToday, setCap } from '@/lib/money/ai-caps-db'

/**
 * POST /api/settings/billing/caps — the firm's Owner sets AI usage caps
 * (decision 175, §13).
 *   { act: 'LIFT', personId }                         lifts one person's cap for today, one tap, ledgered
 *   { act: 'SET', personId | roleKey, daily, weekly } sets a person's or a role's caps in credits, ledgered
 * Any other seat is refused in a sentence, logged first. The tenant's own
 * 500-credit safety cap is not the Owner's to lift.
 */
const CAPS = 'AI_CAPS_SET' as string as AccessAction
const NOT_OWNER = 'AI caps are set by the firm’s Owner.'

export async function POST(request: NextRequest) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  const companyId = caller.company?.id ?? null
  const role = caller.context.roleId ? await prisma.role.findUnique({ where: { id: caller.context.roleId }, select: { name: true } }) : null
  const by = realPersonId(caller)
  if (!companyId || role?.name !== OWNER_ROLE || caller.readOnly || caller.isService || !by) {
    await recordRefusal([companyId ? { companyId } : caller.person.id], { ...accessActor(caller), action: CAPS, reason: 'Refused setting AI caps: not the firm’s Owner.' })
    return NextResponse.json({ error: { code: 'FORBIDDEN', message: NOT_OWNER } }, { status: 403 })
  }
  const body = await request.json().catch(() => null) as { act?: unknown; personId?: unknown; roleKey?: unknown; daily?: unknown; weekly?: unknown } | null
  const personId = typeof body?.personId === 'string' ? body.personId : null
  if (personId) {
    const seated = await prisma.context.findFirst({ where: { companyId, personId, revokedAt: null }, select: { id: true } })
    if (!seated) return NextResponse.json({ error: { code: 'VALIDATION', message: 'That person holds no seat here.' } }, { status: 422 })
  }
  if (body?.act === 'LIFT') {
    if (!personId) return NextResponse.json({ error: { code: 'VALIDATION', message: 'Choose whose cap to lift for today.' } }, { status: 422 })
    const got = await liftToday({ companyId, personId, byPersonId: by })
    return NextResponse.json({ data: { day: got.day, already: got.already, says: got.already ? 'Already lifted for today.' : 'Lifted for today. It resets at midnight.' } }, { status: got.already ? 200 : 201 })
  }
  if (body?.act === 'SET') {
    const got = await setCap({ companyId, byPersonId: by, personId, roleKey: typeof body.roleKey === 'string' ? body.roleKey : null, daily: body.daily, weekly: body.weekly })
    if (!got.ok) return NextResponse.json({ error: { code: 'VALIDATION', message: got.says } }, { status: 422 })
    return NextResponse.json({ data: { id: got.row.id, says: 'Cap saved.' } }, { status: 201 })
  }
  return NextResponse.json({ error: { code: 'VALIDATION', message: 'Say whether to set a cap or lift one for today.' } }, { status: 422 })
}
