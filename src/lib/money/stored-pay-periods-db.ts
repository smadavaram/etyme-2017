/**
 * The door to `PayPeriod` and `PayStub` rows. The arithmetic is
 * lib/money/stored-pay-periods; this file only reads and writes.
 */

import { prisma } from '@/lib/db'
import { companyPayPeriods } from '@/lib/money/company-pay-periods'
import {
  periodsToWrite, payFileHash, fileChangedSays, stubsFor,
  type StoredPeriod, type StubSource, type WriteRefusal,
} from '@/lib/money/stored-pay-periods'

const asDate = (k: string) => new Date(`${k}T00:00:00.000Z`)

/** Every written period of this company, oldest first. */
export async function storedPeriods(companyId: string): Promise<(StoredPeriod & { id: string })[]> {
  return prisma.payPeriod.findMany({
    where: { companyId },
    orderBy: { periodStart: 'asc' },
    select: { id: true, periodStart: true, periodEnd: true, calcDate: true, payDate: true, frequency: true, fileHash: true, fileGeneratedAt: true },
  })
}

/**
 * Write every period up to the one holding `through` that is not written
 * yet. A period already written is never touched. Returns how many were
 * written, or the refusal sentence.
 */
export async function writePayPeriods(
  companyId: string,
  through: string,
  by: { personId: string; name: string },
): Promise<{ ok: true; written: number } | WriteRefusal> {
  // Holidays are loaded for every year a period may be written in: from the
  // first period's year (the walk starts there) to the year after `through`.
  const first = await companyPayPeriods(companyId, {})
  const fromYear = Number((first.rhythm.payFirstPeriodStart ?? through).slice(0, 4)) - 1
  const co = await companyPayPeriods(companyId, { fromYear, toYear: Number(through.slice(0, 4)) + 1 })
  const have = await storedPeriods(companyId)
  const plan = periodsToWrite(co.rhythm, co.rule, through, have)
  if (!plan.ok) return plan
  if (plan.periods.length === 0) return { ok: true, written: 0 }
  const r = await prisma.payPeriod.createMany({
    data: plan.periods.map((p) => ({
      companyId,
      periodStart: asDate(p.periodStart),
      periodEnd: asDate(p.periodEnd),
      calcDate: asDate(p.calcDate),
      payDate: asDate(p.payDate),
      frequency: p.frequency,
    })),
    // Two writes at once: the unique key keeps the first, never a second.
    skipDuplicates: true,
  })
  // A written pay day never moves again, so who wrote it is on the record.
  if (r.count > 0) {
    await prisma.automationLog.create({
      data: {
        companyId,
        action: 'PAY_PERIODS_WRITTEN',
        summary: `${by.name} wrote ${r.count} pay period${r.count === 1 ? '' : 's'} through ${plan.periods[plan.periods.length - 1].periodEnd}`,
        reason: 'A written pay period keeps its pay day; a holiday added later moves only periods not written yet (docs/decisions/92).',
        payload: { by, through, periods: plan.periods.map((p) => ({ start: p.periodStart, end: p.periodEnd, payDate: p.payDate })) },
        reversible: false,
      },
    })
  }
  return { ok: true, written: r.count }
}

const periodRow = (companyId: string, periodStart: string, periodEnd: string) =>
  prisma.payPeriod.findUnique({
    where: { companyId_periodStart_periodEnd: { companyId, periodStart: asDate(periodStart), periodEnd: asDate(periodEnd) } },
  })

/**
 * Record that a period's pay file was made. The file is the draft: a file
 * that replaces it changes only the draft (its fingerprint and who made
 * it), and never a stub. A stub is written only when the pay is released
 * (`releaseStubs`; Sharath, 2026-12-08, docs/decisions/191). Returns the
 * sentence to show when the file differs from the one made before, any
 * row that could not have a stub, and the people on the file whose stub
 * was already issued and so stays as issued.
 * Does nothing where the period is not written: the file stays the file.
 */
export async function recordPayFile(args: {
  companyId: string
  periodStart: string
  periodEnd: string
  csv: string
  byId: string
  rows: readonly StubSource[]
  /** True where any row on the file has pay already sent in the period. */
  paidAlready: boolean
}): Promise<{ recorded: boolean; changed: string | null; refused: Array<{ name: string; says: string }>; notStubbed: string[] }> {
  const row = await periodRow(args.companyId, args.periodStart, args.periodEnd)
  if (!row) return { recorded: false, changed: null, refused: [], notStubbed: [] }
  const hash = payFileHash(args.csv)
  const changed = fileChangedSays(row.fileHash, row.fileGeneratedAt, hash, { paidAlready: args.paidAlready })
  const { stubs, refused } = stubsFor(row, args.rows)
  await prisma.payPeriod.update({
    where: { id: row.id },
    data: { fileHash: hash, fileGeneratedAt: new Date(), fileGeneratedById: args.byId },
  })
  const issued = await prisma.payStub.findMany({ where: { payPeriodId: row.id }, select: { personId: true, buyContractId: true } })
  const has = new Set(issued.map((i) => `${i.personId}|${i.buyContractId}`))
  const notStubbed = stubs.filter((s) => has.has(`${s.personId}|${s.buyContractId}`)).map((s) => s.personId)
  return { recorded: true, changed, refused, notStubbed }
}

/**
 * Write the stubs of one release, create-only (docs/decisions/191): a
 * stub per release. A late week paid by a second release in the same
 * period gets its own stub, so her stubs together equal what she was
 * paid. A repeat of the same release writes nothing and changes nothing.
 * A row that released no pay writes no stub. Does nothing where the
 * period is not written.
 */
export async function releaseStubs(args: {
  companyId: string
  periodStart: string
  periodEnd: string
  /** The release: the id of the payroll run's AutomationLog row. */
  releaseId: string
  rows: readonly StubSource[]
}): Promise<{ written: number; refused: Array<{ name: string; says: string }> }> {
  const row = await periodRow(args.companyId, args.periodStart, args.periodEnd)
  if (!row) return { written: 0, refused: [] }
  const { stubs: all, refused } = stubsFor(row, args.rows)
  const stubs = all.filter((s) => s.hours !== 0 || s.grossCents !== 0)
  if (stubs.length === 0) return { written: 0, refused }
  const r = await prisma.payStub.createMany({
    data: stubs.map((s) => ({ companyId: args.companyId, payPeriodId: row.id, personId: s.personId, buyContractId: s.buyContractId, releaseId: args.releaseId, currency: s.currency, hours: s.hours, grossCents: s.grossCents, lines: s.lines })),
    // The unique key, release included, keeps a stub already issued by
    // this release; nothing is overwritten.
    skipDuplicates: true,
  })
  return { written: r.count, refused }
}

/**
 * The stubs issued for one written period, as issued: read, never
 * rewritten. Hours come back in hours (the row keeps hundredths).
 */
export async function issuedStubs(companyId: string, payPeriodId: string) {
  const rows = await prisma.payStub.findMany({
    where: { companyId, payPeriodId },
    orderBy: { issuedAt: 'asc' },
    select: {
      id: true, personId: true, buyContractId: true, releaseId: true, currency: true, hours: true, grossCents: true, lines: true, issuedAt: true,
      person: { select: { name: true } },
    },
  })
  return rows.map((r) => ({
    id: r.id,
    personId: r.personId,
    name: r.person.name,
    buyContractId: r.buyContractId,
    releaseId: r.releaseId,
    currency: r.currency,
    hours: r.hours / 100,
    grossCents: r.grossCents,
    lines: r.lines,
    issuedAt: r.issuedAt,
  }))
}
