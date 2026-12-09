/**
 * The door to the rows one-time pay touches: the stub a bonus writes when
 * it is recorded, and the bonuses a period's pay file lists. The rules are
 * lib/money/one-time-pay.
 */

import { prisma } from '@/lib/db'
import { offCyclePaidOn } from '@/lib/payroll-export'
import { oneTimeStub, paidInside, BONUS, type OneTimePaid } from '@/lib/money/one-time-pay'
import { writePayPeriods } from '@/lib/money/stored-pay-periods-db'

const asDate = (key: string) => new Date(`${key}T00:00:00Z`)
const keyOf = (d: Date) => d.toISOString().slice(0, 10)

/**
 * Write the bonus's stub on the written period holding its pay day. The
 * release is the off-cycle log row, so a retry writes nothing new. The
 * period is written first, as the run does before its stubs: a bonus is
 * most often paid in the period still open, which no run has written yet,
 * and its stub would be lost for good (review, 2026-12-09). Where the
 * period cannot be written, no stub is written and the sentence says why.
 */
export async function releaseOneTimeStub(a: {
  companyId: string
  releaseId: string
  personId: string
  buyContractId: string
  currency: string
  amountCents: number
  paidOn: string
  label: string
  note: string
  /** Who recorded the bonus: named on the pay periods this writes. */
  by: { personId: string; name: string }
}): Promise<{ written: number; says: string }> {
  const day = asDate(a.paidOn)
  const wrote = await writePayPeriods(a.companyId, a.paidOn, a.by)
  const row = await prisma.payPeriod.findFirst({
    where: { companyId: a.companyId, periodStart: { lte: day }, periodEnd: { gte: day } },
    orderBy: { periodStart: 'desc' },
  })
  if (!row) {
    return {
      written: 0,
      says: wrote.ok
        ? `No pay stub was written: no pay period holding ${a.paidOn} is written yet. Write the pay periods in Payroll first.`
        : `No pay stub was written: ${wrote.message}`,
    }
  }
  const s = oneTimeStub({ period: row, ...a })
  const r = await prisma.payStub.createMany({
    data: [{
      companyId: a.companyId, payPeriodId: row.id, personId: s.personId, buyContractId: s.buyContractId,
      releaseId: a.releaseId, currency: s.currency, hours: 0, grossCents: s.grossCents, lines: s.lines,
    }],
    skipDuplicates: true,
  })
  return {
    written: r.count,
    says: `A pay stub was written for the period ${keyOf(row.periodStart)} to ${keyOf(row.periodEnd)}.`,
  }
}

/** The bonuses paid inside one period, not reversed, with their reasons. */
export async function oneTimePaidIn(companyId: string, p: { start: string; end: string }): Promise<OneTimePaid[]> {
  const rows = await prisma.orderPosting.findMany({
    where: { companyId, source: 'PAYROLL', kind: 'PAY', sourceId: { startsWith: 'offcycle:', endsWith: `:${BONUS}` }, reverses: null },
    select: { id: true, amountCents: true, txAmountCents: true, txCurrency: true, currency: true, sourceId: true, person: { select: { name: true } } },
    take: 2_000,
  })
  const inside = rows
    .map((r) => ({ r, on: r.sourceId ? offCyclePaidOn(r.sourceId) : null }))
    .filter((x) => x.on && paidInside(keyOf(x.on), p))
  if (inside.length === 0) return []
  const logs = await prisma.automationLog.findMany({
    where: { companyId, action: 'PAYROLL_OFF_CYCLE', payload: { path: ['reason'], equals: BONUS } },
    select: { payload: true },
    take: 2_000,
  })
  const noteFor = new Map<string, string>()
  for (const l of logs) {
    const pl = l.payload as { postingId?: string; note?: string } | null
    if (pl?.postingId && pl.note) noteFor.set(pl.postingId, pl.note)
  }
  return inside.map(({ r, on }) => ({
    personName: r.person?.name ?? 'Unnamed',
    amountCents: Math.abs(r.txAmountCents ?? r.amountCents),
    currency: r.txCurrency ?? r.currency,
    paidOn: keyOf(on!),
    note: noteFor.get(r.id) ?? '',
  }))
}
