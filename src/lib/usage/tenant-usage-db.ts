/**
 * The ledger reads behind a tenant's usage (record 160). Read only. Model
 * calls are AgentRun rows, every one written against the tenant that caused
 * it (`callModel`; a signed-out call against tenant #0). Emails are MailSend
 * rows that left. Files are the paper files and CVs the firm uploaded.
 */

import { prisma } from '@/lib/db'
import { summarizeUsage, type StaffUsageLine, type TenantUsage } from './tenant-usage'

export async function readTenantUsage(companyId: string, month: string, from: Date, to: Date): Promise<TenantUsage> {
  const at = { gte: from, lt: to }
  const [runs, emailsSent, docFiles, resumes] = await Promise.all([
    prisma.agentRun.findMany({
      where: { companyId, at },
      select: { agent: true, skillKey: true, model: true, inputTokens: true, outputTokens: true, costMicros: true },
    }),
    prisma.mailSend.count({ where: { companyId, outcome: 'SENT', createdAt: at } }),
    prisma.docFile.aggregate({ where: { uploadedAt: at, docInstance: { template: { companyId } } }, _count: { _all: true }, _sum: { sizeBytes: true } }),
    prisma.resume.aggregate({ where: { uploadedByCompanyId: companyId, createdAt: at }, _count: { _all: true }, _sum: { sizeBytes: true } }),
  ])
  return summarizeUsage({
    month, runs, emailsSent,
    files: {
      count: docFiles._count._all + resumes._count._all,
      bytes: (docFiles._sum.sizeBytes ?? 0) + (resumes._sum.sizeBytes ?? 0),
    },
  })
}

/** Every tenant with any cost, email or receipt this month: totals only, no record of the tenant's. */
export async function readStaffUsage(from: Date, to: Date): Promise<StaffUsageLine[]> {
  const at = { gte: from, lt: to }
  const [runs, unpriced, mails, receipts, reversals] = await Promise.all([
    prisma.agentRun.groupBy({ by: ['companyId'], where: { at, model: { not: null } }, _count: { _all: true }, _sum: { costMicros: true } }),
    prisma.agentRun.groupBy({ by: ['companyId'], where: { at, model: { not: null }, costMicros: null }, _count: { _all: true } }),
    prisma.mailSend.groupBy({ by: ['companyId'], where: { createdAt: at, outcome: 'SENT', companyId: { not: null } }, _count: { _all: true } }),
    prisma.subscriptionReceipt.groupBy({ by: ['tenantCompanyId'], where: { paidAt: at, currency: 'USD' }, _sum: { contractorCents: true, platformFeeCents: true } }),
    prisma.subscriptionReceiptReversal.groupBy({ by: ['tenantCompanyId'], where: { reversedAt: at }, _sum: { contractorCents: true, platformFeeCents: true } }),
  ])
  const ids = new Set<string>([...runs.map((r) => r.companyId), ...mails.map((m) => m.companyId!), ...receipts.map((r) => r.tenantCompanyId)])
  if (ids.size === 0) return []
  const names = new Map((await prisma.company.findMany({ where: { id: { in: [...ids] } }, select: { id: true, name: true } })).map((c) => [c.id, c.name]))
  const cents = (s: { contractorCents: number | null; platformFeeCents: number | null }) => (s.contractorCents ?? 0) + (s.platformFeeCents ?? 0)
  return [...ids].map((id) => {
    const run = runs.find((r) => r.companyId === id)
    const got = receipts.find((r) => r.tenantCompanyId === id)
    const back = reversals.find((r) => r.tenantCompanyId === id)
    return {
      companyId: id,
      name: names.get(id) ?? 'Company not found',
      modelCalls: run?._count._all ?? 0,
      costMicros: run?._sum.costMicros ?? 0,
      unpriced: unpriced.find((u) => u.companyId === id)?._count._all ?? 0,
      emailsSent: mails.find((m) => m.companyId === id)?._count._all ?? 0,
      receivedCents: got ? cents(got._sum) - (back ? cents(back._sum) : 0) : null,
    }
  }).sort((a, b) => b.costMicros - a.costMicros || a.name.localeCompare(b.name))
}
