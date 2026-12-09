/**
 * The payroll provider's register for one released run, posted as the
 * payroll result (record 203, rows 1, 4, 6). Refused in a sentence unless
 * the run was released in this company's books, every row names a person
 * the run paid, and net + withholdings = gross for every person. What the
 * release moved to Payroll clearing is read from the books, never taken
 * from the caller. Posted once per run: the entry is keyed
 * `register:<company>:<release>`, so a second upload writes nothing and no
 * company ever reaches another's entry.
 */

import { prisma } from '@/lib/db'
import { checkPayrollRegister, onPayrollRegister } from '@/lib/gl'
import { book } from './ledger-events'
import { parsePayrollRegister } from './payroll-register'

export async function importPayrollRegister(i: {
  companyId: string
  /** The release's run log id; its entries are keyed `<releaseId>:<line>`. */
  releaseId: string
  text: string
  postedAt: Date
  currency?: string
}): Promise<{ ok: true; entryId: string } | { ok: false; says: string }> {
  const read = parsePayrollRegister(i.text)
  if (!read.ok) return read
  const check = checkPayrollRegister(read.rows)
  if (!check.ok) return check

  // What this company's release of this run put on Payroll clearing (2400).
  const lines = await prisma.journalLine.findMany({
    where: { account: { code: '2400' }, entry: { companyId: i.companyId, source: 'PAYROLL', sourceId: { startsWith: `${i.releaseId}:` } } },
    select: { creditCents: true, debitCents: true, personId: true },
  })
  if (lines.length === 0) return { ok: false, says: 'This run has not been released, so there is no payroll to post the register against. Release the run first.' }
  const paid = new Set(lines.map((l) => l.personId).filter((x): x is string => !!x))
  for (const [n, r] of read.rows.entries()) {
    if (!paid.has(r.personId)) return { ok: false, says: `Row ${n + 2}: ${r.label ?? r.personId} was not paid by this run. Each row names a person the run paid.` }
  }
  const releasedCents = lines.reduce((s, l) => s + l.creditCents - l.debitCents, 0)

  const entry = onPayrollRegister({ postedAt: i.postedAt, ref: i.releaseId, rows: read.rows, releasedCents })
  const entryId = await prisma.$transaction((tx) => book(tx, {
    companyId: i.companyId, source: 'PAYROLL', sourceId: `register:${i.companyId}:${i.releaseId}`, currency: i.currency ?? 'USD', entry,
    personId: read.rows.length === 1 ? read.rows[0].personId : null,
  }))
  return { ok: true, entryId }
}
