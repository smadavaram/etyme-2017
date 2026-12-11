/**
 * Who runs a client's program, read from the record, and the fee rules that
 * MSP configured (decision 210, §2 layer 3).
 *
 * - An MSP runs a client's program from a seat the client grants
 *   (`ProgramSeat`). A seat scoped to one unit is not the whole program, and
 *   which payments fall in a unit is not ruled, so only a whole-program seat
 *   is read here.
 * - Etyme itself as the MSP is Etyme's own record (`etyme-tenant`) holding
 *   that seat. Its rules are `ETYME_MSP_FEE_RULES`. No other MSP has a place
 *   to configure rules yet, so no other MSP's flow carries a fee, and Etyme
 *   never charges its own fee on a flow it does not run.
 */
import type { Prisma, PrismaClient } from '@prisma/client'
import { etymeTenantId } from './etyme-tenant'
import { ETYME_MSP_FEE_RULES, feeRulesOn, type FeeRules, type FeeRulesOutcome, type MspWindow } from './fee-rules'

type Db = PrismaClient | Prisma.TransactionClient

/** Every stretch an MSP ran this client's whole program, from its seats. */
export async function mspWindowsFor(clientCompanyId: string, db: Db): Promise<MspWindow[]> {
  const seats = await db.programSeat.findMany({
    where: { clientCompanyId, orgUnitId: null },
    select: { officeCompanyId: true, validFrom: true, validTo: true, revokedAt: true },
  })
  return seats.map((s) => {
    const ends = [s.validTo, s.revokedAt].filter((d): d is Date => !!d).map((d) => d.getTime())
    return { mspCompanyId: s.officeCompanyId, from: s.validFrom, to: ends.length ? new Date(Math.min(...ends)) : null }
  })
}

/** Each MSP's configured rules. Etyme's own entry is the only one that exists today. */
export async function configuredFeeRules(db: Db): Promise<Map<string, FeeRules>> {
  const etyme = await etymeTenantId(db)
  return new Map(etyme ? [[etyme, ETYME_MSP_FEE_RULES]] : [])
}

/** The fee rules a client's flow carries at one moment, or why it carries none. */
export async function feeRulesAt(clientCompanyId: string, on: Date, db: Db): Promise<FeeRulesOutcome> {
  return feeRulesOn({ windows: await mspWindowsFor(clientCompanyId, db), on, rulesByMsp: await configuredFeeRules(db) })
}
