/**
 * The course door's two reads of the record (decision 158, item 2).
 *
 *  - `learnersSoFar`: how many people have started a track through the
 *    email box. The one reader of the first-100 count; nothing types it.
 *  - `learnerFrom`: the lead a browser's signed cookie names, if that
 *    lead is on file. A returning learner is known by her own browser,
 *    never by an address typed into a box.
 */
import { prisma } from '@/lib/db'
import { LEDGER, leadIdFromToken } from './course-door'

/** Distinct leads with a ledger row that started a track. */
export async function learnersSoFar(db: { automationLog: typeof prisma.automationLog } = prisma): Promise<number> {
  const rows = await db.automationLog.findMany({ where: { action: LEDGER.lead }, select: { payload: true } })
  const ids = new Set<string>()
  for (const r of rows) {
    const p = r.payload as { leadId?: string; startedTrack?: string } | null
    if (p?.leadId && p.startedTrack) ids.add(p.leadId)
  }
  return ids.size
}

/** True when this lead has started a track before: she holds a place already. */
export async function hasStarted(leadId: string): Promise<boolean> {
  const rows = await prisma.automationLog.findMany({ where: { action: LEDGER.lead }, select: { payload: true } })
  return rows.some((r) => {
    const p = r.payload as { leadId?: string; startedTrack?: string } | null
    return p?.leadId === leadId && !!p.startedTrack
  })
}

/** The lead id a cookie names, when it was signed here and the lead is still on file. */
export async function learnerFrom(token: string | null | undefined): Promise<string | null> {
  const leadId = leadIdFromToken(token, process.env.NEXTAUTH_SECRET ?? '')
  if (!leadId) return null
  const row = await prisma.marketingLead.findUnique({ where: { id: leadId }, select: { id: true } })
  return row?.id ?? null
}
