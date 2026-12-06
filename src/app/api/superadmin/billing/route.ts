import { NextRequest, NextResponse } from 'next/server'
import { getCallerContext, realPersonId } from '@/lib/api-context'
import { accessActor, recordAccess, recordRefusal, type AccessAction } from '@/lib/access-log'
import { prisma } from '@/lib/db'
import { issueLink, setChargeTypeLive } from '@/lib/money/billing-db'
import { hasPaymentKey } from '@/lib/money/pay-link'
import { KIND_SAYS, type ChargeKind } from '@/lib/money/pricing-flow'

/**
 * GET  /api/superadmin/billing — each charge type's live switch, and the
 *      charges waiting for one: firm name, kind, amount. Nothing else (138).
 * POST /api/superadmin/billing { kind, live, reason } — a person's yes, per
 *      charge type (decision 169). Off by default: no money moves until a
 *      person turns a type on. Turning one on issues the links its waiting
 *      charges hold, where a payment key is set.
 * Staff only; a refusal is written before it is sent.
 */
const READ = 'SUPERADMIN_BILLING_READ' as string as AccessAction
const SWITCH = 'SUPERADMIN_BILLING_SWITCH' as string as AccessAction
const REFUSED = "This is for Etyme's Superadmin only."
const KINDS = Object.keys(KIND_SAYS) as ChargeKind[]

async function staff(request: NextRequest, action: AccessAction) {
  const { caller, error } = await getCallerContext(request)
  if (error) return { error }
  if (!caller.staff || caller.isService || !realPersonId(caller)) {
    await recordRefusal([caller.company ? { companyId: caller.company.id } : caller.person.id], { ...accessActor(caller), action, reason: 'Refused the billing switches: not on Etyme’s staff list.' })
    return { error: NextResponse.json({ error: { code: 'FORBIDDEN', message: REFUSED } }, { status: 403 }) }
  }
  return { caller, by: realPersonId(caller) as string }
}

export async function GET(request: NextRequest) {
  const s = await staff(request, READ)
  if ('error' in s && s.error) return s.error
  const { caller } = s as Exclude<typeof s, { error: unknown }>
  const switches = await prisma.chargeTypeSwitch.findMany()
  const waiting = await prisma.billingCharge.findMany({ where: { status: { in: ['AWAITING_APPROVAL', 'NOT_LIVE'] } }, orderBy: { createdAt: 'desc' }, take: 200, select: { id: true, tenantCompanyId: true, kind: true, amountCents: true, currency: true, status: true, createdAt: true } })
  const names = new Map((await prisma.company.findMany({ where: { id: { in: [...new Set(waiting.map((w) => w.tenantCompanyId))] } }, select: { id: true, name: true } })).map((c) => [c.id, c.name]))
  await recordAccess([caller.person.id], { ...accessActor(caller), action: READ, reason: `Read the billing switches and ${waiting.length} waiting charges: firm name, kind and amount.` })
  return NextResponse.json({
    data: {
      paymentKeySet: hasPaymentKey(),
      switches: KINDS.map((k) => ({ kind: k, label: KIND_SAYS[k], live: switches.find((x) => x.kind === k)?.live === true, setAt: switches.find((x) => x.kind === k)?.setAt ?? null })),
      waiting: waiting.map((w) => ({ id: w.id, firm: names.get(w.tenantCompanyId) ?? 'Firm not found', kind: w.kind, amountCents: w.amountCents, currency: w.currency, status: w.status, createdAt: w.createdAt })),
    },
  }, { headers: { 'Cache-Control': 'no-store' } })
}

export async function POST(request: NextRequest) {
  const s = await staff(request, SWITCH)
  if ('error' in s && s.error) return s.error
  const { caller, by } = s as Exclude<typeof s, { error: unknown }>
  const body = await request.json().catch(() => null) as { kind?: unknown; live?: unknown; reason?: unknown } | null
  if (!body || typeof body.kind !== 'string' || !KINDS.includes(body.kind as ChargeKind) || typeof body.live !== 'boolean') {
    return NextResponse.json({ error: { code: 'VALIDATION', message: 'Say which charge type, and whether it is on.' } }, { status: 422 })
  }
  if (typeof body.reason !== 'string' || body.reason.trim().length < 3) {
    return NextResponse.json({ error: { code: 'VALIDATION', message: 'Say why, in a few words. The reason is kept on the ledger.' } }, { status: 422 })
  }
  const kind = body.kind as ChargeKind
  await setChargeTypeLive(kind, body.live, by, body.reason.trim())
  await recordAccess([caller.person.id], { ...accessActor(caller), action: SWITCH, reason: `${KIND_SAYS[kind]} switched ${body.live ? 'on' : 'off'}: ${body.reason.trim()}` })
  let issued = 0
  if (body.live && hasPaymentKey()) {
    const waiting = await prisma.billingCharge.findMany({ where: { kind, status: { in: ['AWAITING_APPROVAL', 'NOT_LIVE'] } }, select: { id: true }, take: 200 })
    for (const w of waiting) if ((await issueLink(w.id)).status === 'LINK_ISSUED') issued++
  }
  return NextResponse.json({ data: { kind, live: body.live, issued, says: body.live ? (hasPaymentKey() ? `On. ${issued} payment links sent.` : 'On. No payment key is set, so no link is sent yet.') : 'Off. No new links go out for this charge type.' } })
}
