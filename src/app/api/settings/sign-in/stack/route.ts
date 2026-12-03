import { NextRequest, NextResponse } from 'next/server'
import { getCallerContext, realPersonId } from '@/lib/api-context'
import { prisma } from '@/lib/db'
import { companyPolicy } from '@/lib/identity/read'
import { recordIdentityEvent } from '@/lib/identity/ledger'
import { readStackChange, stackWord } from '@/lib/identity/stack-change'
import type { SignInStack } from '@/lib/identity/policy'
import { needsVerifiedOwnerAt, gateRefusal } from '@/lib/owner-proof'

/**
 * PUT /api/settings/sign-in/stack — { stack: 'GOOGLE' | 'MICROSOFT' | null, reason }
 *
 * The tenant's own door (Pax, 2026-11-28; record 145). Only an Owner sets
 * or clears it, and only once the company has a verified Owner (the same
 * gate as the sign-in mode). Every change writes AUTH_POLICY_CHANGED with
 * who, from and to, in the same transaction. Every refusal is written,
 * and waited for, before it is sent. The seat check in lib/api-context
 * enforces the door on every request.
 */
export async function PUT(request: NextRequest) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  const company = caller.company
  if (!company) {
    return NextResponse.json({ error: { code: 'NO_COMPANY', message: 'How people sign in is a company setting. Open it from a company seat.' } }, { status: 403 })
  }
  const role = caller.context.roleId
    ? await prisma.role.findFirst({ where: { id: caller.context.roleId, companyId: company.id }, select: { name: true } })
    : null
  const by = realPersonId(caller)
  const policy = (await companyPolicy(company.id)).effective
  const refuse = async (says: string, body: unknown) => {
    await recordIdentityEvent({
      event: 'AUTH_POLICY_CHANGED', refused: true, companyId: company.id, actorPersonId: by ?? caller.person.id,
      subject: { companyId: company.id }, policy, surface: 'WEB',
      says: `Refused ${caller.person.name} changing ${company.name}'s sign-in door: ${says}`,
    })
    return NextResponse.json(body, { status: 403 })
  }

  // At a company still waiting for a verified Owner, nobody changes the door,
  // and the refusal names the step (Prove ownership).
  const gate = await needsVerifiedOwnerAt(company.id, 'SIGN_IN_MODE')
  if (!gate.ok) return refuse(gate.says, gateRefusal(gate))
  if (role?.name !== 'Owner' || !by) {
    const says = `Only an Owner of ${company.name} chooses the door its people sign in with.`
    return refuse(says, { error: { code: 'FORBIDDEN', message: says } })
  }

  const asked = readStackChange(await request.json().catch(() => ({})))
  if (!asked.ok) return NextResponse.json({ error: { code: 'VALIDATION', field: asked.field, message: asked.says } }, { status: 422 })

  const before = await prisma.company.findUnique({ where: { id: company.id }, select: { signInStack: true } })
  const from = (before?.signInStack as SignInStack | null | undefined) ?? null
  const to = asked.stack
  await prisma.$transaction(async (tx) => {
    await tx.company.update({ where: { id: company.id }, data: { signInStack: to } })
    await recordIdentityEvent({
      event: 'AUTH_POLICY_CHANGED', companyId: company.id, actorPersonId: by, subject: { companyId: company.id },
      policy, surface: 'WEB',
      says: `${caller.person.name} changed ${company.name}'s sign-in door from ${stackWord(from)} to ${stackWord(to)}: ${asked.reason}`,
    }, tx)
  })
  const says = to
    ? `${company.name} now signs in with ${stackWord(to)}, or its own directory. Other doors are refused on the next click.`
    : `${company.name} no longer names one door. Its sign-in mode decides who comes in.`
  return NextResponse.json({ data: { stack: to, says } })
}
