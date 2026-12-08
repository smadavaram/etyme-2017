/**
 * The absorb setting against the record (decision 189, rule 2). Lists the
 * clients a supplier bills with the choice now, and appends one
 * ClientFeeAbsorbChange row per change. The unique seq means two writers
 * cannot both be the latest: the second is refused, never merged.
 */

import { Prisma, type PrismaClient } from '@prisma/client'
import { prisma as defaultDb } from '@/lib/db'
import { visibleToReader } from './team-lines'
import { absorbState, nextAbsorbChange, type AbsorbStep } from './absorb-setting'

type Db = PrismaClient

export interface AbsorbRow { clientCompanyId: string; name: string; onEtyme: boolean; absorb: boolean; changedAt: Date | null; reason: string | null }

/** Every client this supplier bills on a sell contract, with the absorb choice now. */
export async function absorbClients(supplierCompanyId: string, db: Db = defaultDb): Promise<AbsorbRow[]> {
  const sells = await db.sellContract.findMany({ where: visibleToReader({ companyId: supplierCompanyId }, supplierCompanyId), select: { clientCompanyId: true }, distinct: ['clientCompanyId'] })
  const ids = sells.map((s) => s.clientCompanyId).filter((id) => id !== supplierCompanyId)
  if (ids.length === 0) return []
  const [firms, changes] = await Promise.all([
    db.company.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, claimedAt: true } }),
    db.clientFeeAbsorbChange.findMany({ where: { supplierCompanyId, clientCompanyId: { in: ids } }, orderBy: { seq: 'asc' } }),
  ])
  return firms.map((f) => {
    const mine = changes.filter((c) => c.clientCompanyId === f.id)
    const last = mine[mine.length - 1] ?? null
    return { clientCompanyId: f.id, name: f.name, onEtyme: f.claimedAt != null, absorb: absorbState(mine), changedAt: last?.at ?? null, reason: last?.reason ?? null }
  }).sort((a, b) => a.name.localeCompare(b.name))
}

/** Append the Owner's change, or refuse it in a sentence. */
export async function changeAbsorb(i: { supplierCompanyId: string; clientCompanyId: string; byPersonId: string; toAbsorb: unknown; reason: unknown }, db: Db = defaultDb): Promise<AbsorbStep> {
  const [sells, client, entries] = await Promise.all([
    db.sellContract.count({ where: visibleToReader({ companyId: i.supplierCompanyId, clientCompanyId: i.clientCompanyId }, i.supplierCompanyId) }),
    db.company.findUnique({ where: { id: i.clientCompanyId }, select: { claimedAt: true } }),
    db.clientFeeAbsorbChange.findMany({ where: { supplierCompanyId: i.supplierCompanyId, clientCompanyId: i.clientCompanyId }, select: { seq: true, fromAbsorb: true, toAbsorb: true } }),
  ])
  const step = nextAbsorbChange(entries, { sellsTo: sells > 0 && i.clientCompanyId !== i.supplierCompanyId, clientOnEtyme: client?.claimedAt != null }, i.toAbsorb, i.reason)
  if (!step.ok) return step
  try {
    await db.clientFeeAbsorbChange.create({ data: { supplierCompanyId: i.supplierCompanyId, clientCompanyId: i.clientCompanyId, byPersonId: i.byPersonId, ...step.row } })
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') return { ok: false, says: 'Somebody changed this client’s fee a moment ago. Reload and try again.' }
    throw e
  }
  return step
}
