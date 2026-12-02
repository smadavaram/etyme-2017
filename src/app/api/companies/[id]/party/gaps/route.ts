import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { typedLine, GAP_MAX } from '@/lib/counterparty/chain'
import { openParty, readParty, ensureParty, refuseParty } from '../../../party'

/**
 * POST /api/companies/:id/party/gaps — { text }: add a gap under your objective for this company
 *
 * Record 147. Typed by the tenant's own people; read only by the tenant.
 */

type Params = { params: { id: string } }

export async function POST(request: NextRequest, { params }: Params) {
  const o = await openParty(request, params.id)
  if (o.error) return o.error
  const { caller, other } = o
  if (caller.readOnly) return refuseParty(caller, other.id, 403, 'READ_ONLY', 'This seat reads only. Nothing was changed.')
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const text = typedLine(body.text, GAP_MAX)
  if (!text) return refuseParty(caller, other.id, 422, 'VALIDATION', `Write the gap in a line, ${GAP_MAX} characters or fewer.`, 'text')
  const row = await ensureParty(caller.company.id, other.id)
  const gap = await prisma.partyGap.create({ data: { partyRecordId: row.id, text, createdById: caller.person.id }, select: { id: true } })
  await prisma.automationLog.create({
    data: {
      companyId: caller.company.id, action: 'PARTY_GAP_ADDED',
      summary: `${caller.person.name} added a gap for ${other.name}: ${text}`,
      reason: 'A person typed a gap under the objective.',
      payload: { otherCompanyId: other.id, gapId: gap.id, personId: caller.person.id },
      reversible: true,
    },
  })
  return NextResponse.json({ data: { ...(await readParty(caller.company.id, other.id)), message: 'Gap added.' } }, { status: 201 })
}
