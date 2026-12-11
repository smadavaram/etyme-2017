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
import { contractClockStart } from '@/lib/money/tenant-fee'
import { RUNNING_STATES } from '@/lib/document-stages/start-day'

export async function firmRunsOwnBusiness(companyId: string, db: PrismaClient | Prisma.TransactionClient): Promise<boolean> {
  const [lines, bills] = await Promise.all([
    db.sellContract.count({ where: { companyId, state: { not: 'DRAFT' } } }),
    db.invoice.count({ where: { issuedAt: { not: null }, ...(invoicesRaisedBy(companyId) as Prisma.InvoiceWhereInput) } }),
  ])
  return runsOwnBusiness(lines, bills)
}

/**
 * The day the firm's own business started on the record (decision 209,
 * answer 1, clock rule of decision 210): the earliest of a line it supplies
 * that somebody activated, counted from the later of its created date and its
 * start, and a bill it issued. A line waiting on its papers, or called off,
 * starts no clock: work has not started on it. Null while it has neither, so
 * its 60 free days have not started. Never the day it signed up.
 */
export async function firstOwnBusinessOn(companyId: string, db: PrismaClient | Prisma.TransactionClient): Promise<Date | null> {
  const [lines, bill] = await Promise.all([
    db.sellContract.findMany({ where: { companyId, state: { in: [...RUNNING_STATES] as never } }, select: { createdAt: true, startDate: true } }),
    db.invoice.findFirst({ where: { issuedAt: { not: null }, ...(invoicesRaisedBy(companyId) as Prisma.InvoiceWhereInput) }, orderBy: { issuedAt: 'asc' }, select: { issuedAt: true } }),
  ])
  // Decision 210: a line's clock is the later of its created date and its start, never before work starts.
  const lineDays = lines.map((l) => contractClockStart({ createdAt: l.createdAt, actualStartOn: l.startDate }))
  const days = [...lineDays, bill?.issuedAt].filter((d): d is Date => !!d)
  return days.length ? new Date(Math.min(...days.map((d) => d.getTime()))) : null
}
