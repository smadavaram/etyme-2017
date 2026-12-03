/**
 * The card a completed gap raises (record 147, D-006).
 *
 * A gap under a party's objective is typed by the tenant's people. When one
 * of them marks it done, this writes one question on the one approval
 * route (POST /api/twin/approvals/[id]) at the tenant, read in the decision
 * queue by whoever manages who the firm trades with (`vendors.manage`), as
 * a TWIN_QUESTION card with Yes and Not now. The yes notes it on the
 * ledger (`ledgerOnly`) and changes nothing else. Call inside the
 * completer's own transaction, so the card exists exactly when the gap is
 * marked done.
 */

import type { Prisma } from '@prisma/client'
import { contractFor, twinKindFor } from '@/lib/twin/role-contract'

export const PARTY_GAP_ACT = 'party.gap.closed'

/** The card's sentence, under "Why". */
export function partyGapCardRationale(f: { byName: string; gap: string; partyName: string }): string {
  return `${f.byName} marked “${f.gap}” done for ${f.partyName}.`
}

export async function raisePartyGapCard(
  tx: Prisma.TransactionClient,
  input: { companyId: string; companyKind: string; otherCompanyId: string; partyName: string; gapId: string; gap: string; byPersonId: string; byName: string },
): Promise<{ approvalId: string; twinActionId: string }> {
  const kind = twinKindFor(input.companyKind)
  const contract = await contractFor(input.companyId, kind)
  const rationale = partyGapCardRationale({ byName: input.byName, gap: input.gap, partyName: input.partyName })
  const row = await tx.twinAction.create({
    data: {
      companyId: input.companyId,
      twinKind: kind,
      // The colleague's own act, not the twin's.
      actorType: 'PERSON',
      actorId: input.byPersonId,
      onAuthorityOfRole: 'Colleague',
      authorityPersonId: null,
      roleContractId: contract.id,
      roleContractVersion: contract.version,
      tier: 'NEEDS_APPROVAL',
      outcome: 'AWAITING_APPROVAL',
      action: PARTY_GAP_ACT,
      entityType: 'PartyGap',
      entityId: input.gapId,
      partyCompanyIds: [input.companyId],
      ruleCited: 'A gap marked done on a company’s objective is put to whoever manages who you trade with.',
      rationale,
      surface: 'WEB',
      payload: { gapId: input.gapId, otherCompanyId: input.otherCompanyId, partyName: input.partyName, gap: input.gap, byName: input.byName } as Prisma.InputJsonValue,
    },
    select: { id: true },
  })
  const approval = await tx.twinApproval.create({
    data: { twinActionId: row.id, companyId: input.companyId, needsPermission: 'vendors.manage' },
    select: { id: true },
  })
  await tx.automationLog.create({
    data: {
      companyId: input.companyId,
      action: 'TWIN_APPROVAL_REQUESTED',
      summary: rationale,
      reason: 'A gap on a company’s objective was marked done; the card asks whoever manages who you trade with to note it.',
      payload: { twinActionId: row.id, approvalId: approval.id, twinAct: PARTY_GAP_ACT, entityType: 'PartyGap', entityId: input.gapId },
      reversible: false,
    },
  })
  return { approvalId: approval.id, twinActionId: row.id }
}
