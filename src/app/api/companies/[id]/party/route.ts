import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { hasPermission } from '@/lib/permissions'
import { CHAIN_WORDS, FIRM_CLASS_WORDS, maySetFirmClass, readCustomerType, readFirmClass, typedLine, OBJECTIVE_MAX } from '@/lib/counterparty/chain'
import { openParty, readParty, ensureParty, refuseParty } from '../../party'
import { positionsFor } from '../../positions'

/**
 * GET   /api/companies/:id/party — your record of this company: firm class, objective, gaps
 * PATCH /api/companies/:id/party — one of:
 *         { customerType: 'END_CLIENT' | 'MSP' | 'PRIME' | 'SI' | null }  what this customer is to you
 *         { firmClass: 'END_CLIENT_ONLY' | null }                          the Owner only
 *         { objective: string | null }                                     what you want from them
 *
 * Record 147 (Sharath's Dec 1 taxonomy ruling). Every change is one
 * automation-log row; every refusal is logged before it is sent. Nothing
 * is emailed.
 */

type Params = { params: { id: string } }

export async function GET(request: NextRequest, { params }: Params) {
  const o = await openParty(request, params.id)
  if (o.error) return o.error
  const { caller, other, isOwner } = o
  return NextResponse.json({
    data: {
      companyId: other.id,
      ...(await readParty(caller.company.id, other.id)),
      may: {
        setFirmClass: isOwner,
        setCustomerType: hasPermission(caller.permissions, 'vendors.manage') && !caller.readOnly,
        write: !caller.readOnly,
      },
    },
  })
}

export async function PATCH(request: NextRequest, { params }: Params) {
  const o = await openParty(request, params.id)
  if (o.error) return o.error
  const { caller, other, isOwner } = o
  const me = caller.company
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  if (caller.readOnly) return refuseParty(caller, other.id, 403, 'READ_ONLY', 'This seat reads only. Nothing was changed.')

  const who = { otherCompanyId: other.id, personId: caller.person.id, byName: caller.person.name }

  if ('firmClass' in body) {
    const v = maySetFirmClass({ isOwner, companyName: me.name })
    if (!v.ok) return refuseParty(caller, other.id, 403, 'OWNER_ONLY', v.says, 'firmClass')
    const to = body.firmClass === null || body.firmClass === '' ? null : readFirmClass(body.firmClass)
    if (to === null && body.firmClass !== null && body.firmClass !== '') {
      return refuseParty(caller, other.id, 422, 'VALIDATION', 'Choose End client only, or clear it.', 'firmClass')
    }
    if (to) {
      const read = (await positionsFor(me.id, [await prisma.company.findUniqueOrThrow({ where: { id: other.id }, select: { id: true, kind: true, claimedAt: true, listedById: true } })])).get(other.id)
      if (read?.positions.includes('SUPPLIER')) {
        return refuseParty(caller, other.id, 409, 'IS_SUPPLIER', `${other.name} is your supplier now. Remove Supplier from it first, then mark it End client only.`, 'firmClass')
      }
    }
    const row = await ensureParty(me.id, other.id)
    await prisma.partyRecord.update({ where: { id: row.id }, data: { firmClass: to, firmClassSetById: caller.person.id, firmClassSetAt: new Date() } })
    const says = to ? `${other.name} is marked ${FIRM_CLASS_WORDS[to]}. It is never offered as your supplier.` : `${other.name} is no longer marked End client only.`
    await prisma.automationLog.create({
      data: { companyId: me.id, action: 'PARTY_FIRM_CLASS_SET', summary: `${caller.person.name} ${to ? 'marked' : 'cleared'} ${other.name} ${to ? FIRM_CLASS_WORDS[to] : 'End client only'}`, reason: says, payload: { ...who, firmClass: to }, reversible: true },
    })
    return NextResponse.json({ data: { ...(await readParty(me.id, other.id)), message: says } })
  }

  if ('customerType' in body) {
    if (!hasPermission(caller.permissions, 'vendors.manage')) {
      return refuseParty(caller, other.id, 403, 'FORBIDDEN', `Saying what kind of customer a company is, is for whoever manages who ${me.name} trades with. Ask them.`, 'customerType')
    }
    const to = body.customerType === null || body.customerType === '' ? null : readCustomerType(body.customerType)
    if (to === null && body.customerType !== null && body.customerType !== '') {
      return refuseParty(caller, other.id, 422, 'VALIDATION', 'Choose End Client, MSP, Prime Vendor or SI.', 'customerType')
    }
    const company = await prisma.company.findUniqueOrThrow({ where: { id: other.id }, select: { id: true, kind: true, claimedAt: true, listedById: true } })
    const read = (await positionsFor(me.id, [company])).get(other.id)
    if (!read?.positions.includes('CUSTOMER')) {
      return refuseParty(caller, other.id, 409, 'NOT_A_CUSTOMER', `${other.name} is not your customer. Extend it to Customer first.`, 'customerType')
    }
    // The type lives on the CLIENT register row; a customer read only off an
    // agreement gets its row now, so the type has somewhere to live.
    await prisma.counterparty.upsert({
      where: { companyId_otherCompanyId_relationship: { companyId: me.id, otherCompanyId: other.id, relationship: 'CLIENT' } },
      update: { customerType: to },
      create: { companyId: me.id, otherCompanyId: other.id, relationship: 'CLIENT', status: 'ACTIVE', createdById: caller.person.id, customerType: to },
    })
    const says = to ? `${other.name} is your customer as ${CHAIN_WORDS[to]}.` : `${other.name} is your customer, type not set.`
    await prisma.automationLog.create({
      data: { companyId: me.id, action: 'PARTY_CUSTOMER_TYPE_SET', summary: `${caller.person.name} set ${other.name} to ${to ? CHAIN_WORDS[to] : 'Customer, type not set'}`, reason: says, payload: { ...who, customerType: to }, reversible: true },
    })
    return NextResponse.json({ data: { message: says } })
  }

  if ('objective' in body) {
    const clear = body.objective === null || (typeof body.objective === 'string' && body.objective.trim() === '')
    const to = clear ? null : typedLine(body.objective, OBJECTIVE_MAX)
    if (!clear && to === null) return refuseParty(caller, other.id, 422, 'VALIDATION', `Write the objective in ${OBJECTIVE_MAX} characters or fewer.`, 'objective')
    const row = await ensureParty(me.id, other.id)
    await prisma.partyRecord.update({ where: { id: row.id }, data: { objective: to } })
    const says = to ? 'Objective saved.' : 'Objective cleared.'
    await prisma.automationLog.create({
      data: { companyId: me.id, action: 'PARTY_OBJECTIVE_SET', summary: `${caller.person.name} ${to ? 'wrote' : 'cleared'} the objective for ${other.name}`, reason: says, payload: who, reversible: true },
    })
    return NextResponse.json({ data: { ...(await readParty(me.id, other.id)), message: says } })
  }

  return refuseParty(caller, other.id, 422, 'VALIDATION', 'Say what to change: the customer type, the firm class or the objective.')
}
