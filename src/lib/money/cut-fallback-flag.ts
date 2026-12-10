/**
 * Decision 209, answer 12 — escalated to Sharath, not ruled. Where a payer's
 * cut cannot be priced to the days of a split line, the three-way check
 * falls back to the whole week's approved hours (`hoursOnSpan` in
 * lib/invoice-match). That behavior is left exactly as it is; each case is
 * flagged on the record, once per bill line, so Sharath reads every one
 * when he rules. Never throws: a flag that cannot be written changes no
 * check and no money.
 */
import { prisma as defaultDb } from '@/lib/db'
import type { PrismaClient } from '@prisma/client'

export const CUT_FALLBACK_ACTION = 'CUT_PRICED_ON_WHOLE_WEEK'

export interface CutFallbackCase {
  invoiceId: string
  invoiceNumber: string
  lineId: string
  timesheetId: string | null
  sellContractId: string | null
  wholeWeekHours: number
}

export async function flagCutFallbacks(cases: readonly CutFallbackCase[], db: PrismaClient = defaultDb as PrismaClient): Promise<number> {
  let written = 0
  for (const c of cases) {
    try {
      const already = await db.automationLog.findFirst({ where: { action: CUT_FALLBACK_ACTION, payload: { path: ['lineId'], equals: c.lineId } }, select: { id: true } })
      if (already) continue
      const line = c.sellContractId ? await db.sellContract.findUnique({ where: { id: c.sellContractId }, select: { companyId: true } }) : null
      await db.automationLog.create({
        data: {
          companyId: line?.companyId ?? null,
          action: 'CUT_PRICED_ON_WHOLE_WEEK',
          summary: `Bill ${c.invoiceNumber}: the payer's cut could not be priced to this line's days, so the check read the whole week's ${c.wholeWeekHours} h`,
          reason: 'Escalated to Sharath, not ruled (decision 209, answer 12). The behavior is unchanged until he rules; this row names the case.',
          payload: { escalatedTo: 'Sharath', decision: 209, answer: 12, invoiceId: c.invoiceId, lineId: c.lineId, timesheetId: c.timesheetId, wholeWeekHours: c.wholeWeekHours },
          reversible: false,
        },
      })
      written++
    } catch {
      // A flag that cannot be written changes nothing the check decided.
    }
  }
  return written
}
