import { NextRequest, NextResponse } from 'next/server'
import { reportingErrors } from '@/lib/alerts'
import { getCallerContext, realPersonId } from '@/lib/api-context'
import { accessActor, recordAccess, recordRefusal } from '@/lib/access-log'
import { prisma } from '@/lib/db'
import { OWNER_ROLE } from '@/lib/owner-rules'
import { REDEEM_WORDS, lifetimePlanWords } from '@/lib/money/appsumo'
import { mayTryRedeem, readLifetime, redeemAppSumoCode } from '@/lib/money/appsumo-db'

/**
 * /api/settings/billing/lifetime — a firm's lifetime plan, bought on AppSumo
 * (Pax, 2026-12-13).
 *   GET                         the plan and its seats in use, or null; and whether this seat may redeem
 *   POST { code, partnerCode }  the firm's Owner redeems one code, once
 * A refused redemption is written before it is sent, and the firm's refused
 * tries in the last hour are counted from those rows. Nothing here charges.
 */
async function seat(request: NextRequest) {
  const { caller, error } = await getCallerContext(request)
  if (error) return { ok: false as const, res: error }
  const companyId = caller.company?.id ?? null
  if (!companyId) return { ok: false as const, res: NextResponse.json({ error: { code: 'FORBIDDEN', message: 'Plan & billing belongs to a firm.' } }, { status: 403 }) }
  const role = caller.context.roleId ? await prisma.role.findUnique({ where: { id: caller.context.roleId }, select: { name: true } }) : null
  const by = realPersonId(caller)
  const isOwner = role?.name === OWNER_ROLE && !caller.isService && !!by
  return { ok: true as const, caller, companyId, by, isOwner }
}

export const GET = reportingErrors('settings/billing/lifetime GET', async (request: NextRequest) => {
  const s = await seat(request)
  if (!s.ok) return s.res
  const plan = await readLifetime(s.companyId)
  return NextResponse.json({
    data: {
      plan: plan ? { ...plan, says: lifetimePlanWords(plan) } : null,
      mayRedeem: s.isOwner && !s.caller.readOnly && !plan,
    },
  }, { headers: { 'Cache-Control': 'no-store' } })
})

export const POST = reportingErrors('settings/billing/lifetime POST', async (request: NextRequest) => {
  const s = await seat(request)
  if (!s.ok) return s.res
  const { caller, companyId } = s
  const refuse = async (status: number, code: string, says: string, why: string) => {
    await recordRefusal([{ companyId }], { ...accessActor(caller), action: 'APPSUMO_REDEEM', reason: why })
    return NextResponse.json({ error: { code, message: says } }, { status })
  }
  if (!s.isOwner || !s.by) return refuse(403, 'FORBIDDEN', REDEEM_WORDS.notOwner, 'Refused an AppSumo code: not the firm’s Owner.')
  if (caller.readOnly) return refuse(403, 'FORBIDDEN', REDEEM_WORDS.readOnly, 'Refused an AppSumo code: a read-only view.')

  const now = new Date()
  const may = await mayTryRedeem(companyId, now)
  // Not written as another refusal, so waiting the hour out is enough.
  if (!may.ok) return NextResponse.json({ error: { code: may.code, message: may.says } }, { status: 429 })

  const body = await request.json().catch(() => null) as { code?: unknown; partnerCode?: unknown } | null
  const got = await redeemAppSumoCode({ companyId, typedCode: body?.code, partnerCode: body?.partnerCode, byPersonId: s.by, now })
  if (!got.ok) return refuse(got.code === 'NO_FIRM' ? 404 : 422, got.code, got.says, `Refused an AppSumo code: ${got.code}.`)

  await recordAccess([{ companyId }], { ...accessActor(caller), action: 'APPSUMO_REDEEM', reason: `Redeemed an AppSumo code: ${got.grant.tierKey}, up to ${got.grant.maxSeats} team seats${got.grant.affiliateId ? ', sold through a partner' : ''}.` })
  const plan = await readLifetime(companyId, now)
  return NextResponse.json({ data: { says: got.says, plan: plan ? { ...plan, says: lifetimePlanWords(plan) } : null } }, { status: 201 })
})
