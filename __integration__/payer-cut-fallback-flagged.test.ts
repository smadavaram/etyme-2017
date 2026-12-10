import { describe, it, expect, beforeAll } from 'vitest'
import { prisma, freshWorld } from './harness'
import { flagCutFallbacks, CUT_FALLBACK_ACTION } from '@/lib/money/cut-fallback-flag'

// Decision 209, answer 12: each case of the whole-week fallback is flagged once, for Sharath.
const s: Record<string, any> = {}

describe('a payer-cut fallback to the whole week is flagged on the record', () => {
  beforeAll(async () => {
    await freshWorld()
    const line = await prisma.invoiceLine.findFirstOrThrow({ where: { timesheetId: { not: null }, sellContractId: { not: null } }, select: { id: true, timesheetId: true, sellContractId: true, invoice: { select: { id: true, number: true } }, sellContract: { select: { companyId: true } } } })
    s.line = line
    s.case = { invoiceId: line.invoice.id, invoiceNumber: line.invoice.number, lineId: line.id, timesheetId: line.timesheetId, sellContractId: line.sellContractId, wholeWeekHours: 40 }
  }, 600_000)

  it('the first time a line falls back, one row names the case, the billing firm and Sharath', async () => {
    expect(await flagCutFallbacks([s.case])).toBe(1)
    const rows = await prisma.automationLog.findMany({ where: { action: CUT_FALLBACK_ACTION, payload: { path: ['lineId'], equals: s.line.id } } })
    expect(rows).toHaveLength(1)
    expect(rows[0].companyId).toBe(s.line.sellContract.companyId)
    expect(rows[0].summary).toContain(`Bill ${s.line.invoice.number}`)
    expect(rows[0].reason).toContain('Escalated to Sharath, not ruled')
  })

  it('the same line read again is not flagged twice', async () => {
    expect(await flagCutFallbacks([s.case])).toBe(0)
    expect(await prisma.automationLog.count({ where: { action: CUT_FALLBACK_ACTION, payload: { path: ['lineId'], equals: s.line.id } } })).toBe(1)
  })
})
