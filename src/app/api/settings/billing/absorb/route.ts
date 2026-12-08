import { NextRequest, NextResponse } from 'next/server'
import { getCallerContext, realPersonId } from '@/lib/api-context'
import { accessActor, recordRefusal, type AccessAction } from '@/lib/access-log'
import { prisma } from '@/lib/db'
import { OWNER_ROLE } from '@/lib/owner-rules'
import { absorbSavedSays } from '@/lib/money/absorb-setting'
import { absorbClients, changeAbsorb } from '@/lib/money/absorb-setting-db'

/**
 * /api/settings/billing/absorb — who pays each client's 1% flow fee
 * (decision 189, rule 2).
 *   GET                                       the clients this firm bills, with the choice now
 *   POST { clientCompanyId, absorb, reason }  appends one ledgered change
 * The firm's Owner only. Any other seat is refused in a sentence, logged first.
 */
const ABSORB = 'CLIENT_FEE_ABSORB' as string as AccessAction
const NOT_OWNER = 'Who pays a client’s fee is set by the firm’s Owner.'

async function owner(request: NextRequest) {
  const { caller, error } = await getCallerContext(request)
  if (error) return { error }
  const companyId = caller.company?.id ?? null
  const role = caller.context.roleId ? await prisma.role.findUnique({ where: { id: caller.context.roleId }, select: { name: true } }) : null
  const by = realPersonId(caller)
  if (!companyId || role?.name !== OWNER_ROLE || caller.isService || !by) {
    await recordRefusal([companyId ? { companyId } : caller.person.id], { ...accessActor(caller), action: ABSORB, reason: 'Refused the client fee setting: not the firm’s Owner.' })
    return { error: NextResponse.json({ error: { code: 'FORBIDDEN', message: NOT_OWNER } }, { status: 403 }) }
  }
  return { companyId, by, readOnly: caller.readOnly }
}

export async function GET(request: NextRequest) {
  const o = await owner(request)
  if ('error' in o) return o.error
  return NextResponse.json({ data: { clients: await absorbClients(o.companyId) } })
}

export async function POST(request: NextRequest) {
  const o = await owner(request)
  if ('error' in o) return o.error
  if (o.readOnly) return NextResponse.json({ error: { code: 'FORBIDDEN', message: 'This view is read-only, so nothing can be changed here.' } }, { status: 403 })
  const body = await request.json().catch(() => null) as { clientCompanyId?: unknown; absorb?: unknown; reason?: unknown } | null
  if (typeof body?.clientCompanyId !== 'string' || !body.clientCompanyId) return NextResponse.json({ error: { code: 'VALIDATION', message: 'Choose the client.' } }, { status: 422 })
  const got = await changeAbsorb({ supplierCompanyId: o.companyId, clientCompanyId: body.clientCompanyId, byPersonId: o.by, toAbsorb: body.absorb, reason: body.reason })
  if (!got.ok) return NextResponse.json({ error: { code: 'VALIDATION', message: got.says } }, { status: 422 })
  return NextResponse.json({ data: { seq: got.row.seq, absorb: got.row.toAbsorb, says: absorbSavedSays(got.row.toAbsorb) } }, { status: 201 })
}
