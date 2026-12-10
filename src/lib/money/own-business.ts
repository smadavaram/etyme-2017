/**
 * Whether a firm is running its own business on the record: the pricing
 * test (`runsOwnBusiness`, record 126) read from the database. A line it
 * supplies that is past draft, or a bill it issued. Being a user inside
 * another firm's record never counts.
 *
 * Its own file so the affiliate engine can ask a yes or a no and never
 * read a line itself (`affiliate-isolation.test.ts`).
 */
import type { Prisma, PrismaClient } from '@prisma/client'
import { invoicesRaisedBy } from '@/lib/money/invoice-parties'
import { runsOwnBusiness } from '@/lib/money/pricing'

export async function firmRunsOwnBusiness(companyId: string, db: PrismaClient | Prisma.TransactionClient): Promise<boolean> {
  const [lines, bills] = await Promise.all([
    db.sellContract.count({ where: { companyId, state: { not: 'DRAFT' } } }),
    db.invoice.count({ where: { issuedAt: { not: null }, ...(invoicesRaisedBy(companyId) as Prisma.InvoiceWhereInput) } }),
  ])
  return runsOwnBusiness(lines, bills)
}

/**
 * The day the firm's own business started on the record (decision 209,
 * answer 1): the earliest of a line it supplies past draft and a bill it
 * issued. Null while it has neither, so its 60 free days have not started.
 * Never the day it signed up.
 */
export async function firstOwnBusinessOn(companyId: string, db: PrismaClient | Prisma.TransactionClient): Promise<Date | null> {
  const [line, bill] = await Promise.all([
    db.sellContract.findFirst({ where: { companyId, state: { not: 'DRAFT' } }, orderBy: { createdAt: 'asc' }, select: { createdAt: true } }),
    db.invoice.findFirst({ where: { issuedAt: { not: null }, ...(invoicesRaisedBy(companyId) as Prisma.InvoiceWhereInput) }, orderBy: { issuedAt: 'asc' }, select: { issuedAt: true } }),
  ])
  const days = [line?.createdAt, bill?.issuedAt].filter((d): d is Date => !!d)
  return days.length ? new Date(Math.min(...days.map((d) => d.getTime()))) : null
}
