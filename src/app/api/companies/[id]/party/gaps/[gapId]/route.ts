import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { raisePartyGapCard } from '@/lib/twin/party-gap-card'
import { openParty, readParty, refuseParty } from '../../../../party'

/**
 * PATCH /api/companies/:id/party/gaps/:gapId — { complete: true }: mark a gap done
 *
 * Record 147. Marking a gap done raises one card in the decision queue
 * (`raisePartyGapCard`), in the same transaction. A gap already done is
 * left as it is and raises nothing.
 */

type Params = { params: { id: string; gapId: string } }

export async function PATCH(request: NextRequest, { params }: Params) {
  const o = await openParty(request, params.id)
  if (o.error) return o.error
  const { caller, other } = o
  const me = caller.company
  if (caller.readOnly) return refuseParty(caller, other.id, 403, 'READ_ONLY', 'This seat reads only. Nothing was changed.')
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  if (body.complete !== true) return refuseParty(caller, other.id, 422, 'VALIDATION', 'Say the gap is done: complete is true.', 'complete')
  const gap = await prisma.partyGap.findFirst({
    where: { id: params.gapId, partyRecord: { companyId: me.id, otherCompanyId: other.id } },
    select: { id: true, text: true, completedAt: true },
  })
  if (!gap) return refuseParty(caller, other.id, 404, 'NOT_FOUND', 'That gap is not on your record of this company.')
  if (gap.completedAt) return NextResponse.json({ data: { ...(await readParty(me.id, other.id)), message: 'That gap was already done. Nothing changed.' } })

  await prisma.$transaction(async (tx) => {
    await tx.partyGap.update({ where: { id: gap.id }, data: { completedAt: new Date(), completedById: caller.person.id } })
    await raisePartyGapCard(tx, {
      companyId: me.id, companyKind: me.kind, otherCompanyId: other.id, partyName: other.name,
      gapId: gap.id, gap: gap.text, byPersonId: caller.person.id, byName: caller.person.name,
    })
  })
  return NextResponse.json({ data: { ...(await readParty(me.id, other.id)), message: 'Marked done. A card is in the decision queue.' } })
}
