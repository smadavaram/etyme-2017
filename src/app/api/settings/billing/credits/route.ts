import { NextRequest, NextResponse } from 'next/server'
import { getCallerContext, realPersonId } from '@/lib/api-context'
import { accessActor, recordRefusal, type AccessAction } from '@/lib/access-log'
import { prisma } from '@/lib/db'
import { OWNER_ROLE } from '@/lib/owner-rules'
import { needsVerifiedOwner } from '@/lib/owner-gate'
import { buyPackage } from '@/lib/money/billing-db'
import { LINK_STATE_SAYS } from '@/lib/money/pricing-flow'

/**
 * POST /api/settings/billing/credits { packageKey, key } — the firm's Owner
 * buys a package of credits (decision 175: Starter, Growth or Agency). One
 * charge, one payment link, no card on file; the credits land when the
 * payment does. Buying is paying, so it waits for a verified Owner. `key`
 * makes a double press one purchase. Any other seat is refused in a
 * sentence, logged first.
 */
const BUY = 'CREDITS_BUY' as string as AccessAction
const NOT_OWNER = 'Credits are bought by the firm’s Owner.'

export async function POST(request: NextRequest) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  const companyId = caller.company?.id ?? null
  const role = caller.context.roleId ? await prisma.role.findUnique({ where: { id: caller.context.roleId }, select: { name: true } }) : null
  const by = realPersonId(caller)
  if (!companyId || role?.name !== OWNER_ROLE || caller.readOnly || caller.isService || !by) {
    await recordRefusal([companyId ? { companyId } : caller.person.id], { ...accessActor(caller), action: BUY, reason: 'Refused buying credits: not the firm’s Owner.' })
    return NextResponse.json({ error: { code: 'FORBIDDEN', message: NOT_OWNER } }, { status: 403 })
  }
  const company = await prisma.company.findUnique({ where: { id: companyId }, select: { name: true, ownerProofRequiredAt: true, ownerVerifiedAt: true } })
  const gate = company ? needsVerifiedOwner(company, 'PAY') : { ok: true as const }
  if (!gate.ok) return NextResponse.json({ error: { code: 'OWNER_NOT_VERIFIED', message: gate.says, href: gate.href } }, { status: 403 })
  const body = await request.json().catch(() => null) as { packageKey?: unknown; key?: unknown } | null
  const key = typeof body?.key === 'string' && /^[A-Za-z0-9_-]{6,64}$/.test(body.key) ? body.key : null
  if (!key) return NextResponse.json({ error: { code: 'VALIDATION', message: 'Press Buy again.' } }, { status: 422 })
  const got = await buyPackage({ companyId, personId: by, packageKey: body?.packageKey, key })
  if (!got.ok) return NextResponse.json({ error: { code: 'VALIDATION', message: got.says } }, { status: 422 })
  const c = got.charge
  return NextResponse.json({
    data: { id: c.id, amountCents: c.amountCents, credits: got.credits, status: c.status, linkUrl: c.status === 'LINK_ISSUED' ? c.linkUrl : null, says: LINK_STATE_SAYS[c.status as keyof typeof LINK_STATE_SAYS] },
  }, { status: 201 })
}
