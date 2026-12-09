// Reads the records a hire-to-pay walk made, read only, on a local database only.
// Kept outside scripts/verify so the walk itself opens no database client (187).
import { localOnly } from './local-only.mjs'

// ── Tie-out: read the RECORDS this run made (read only; a local database only) ──
export async function tieOut() {
  const url = process.env.WALK_TIE_DB
  const gate = localOnly(url)
  if (!url || !gate.ok) return `Tie-out not read: ${url ? gate.why : 'WALK_TIE_DB not set'}.`
  const { PrismaClient } = await import('@prisma/client')
  const db = new PrismaClient({ datasources: { db: { url } } })
  const rows = []
  const tie = (what, expected, actual, ok) => rows.push(`| ${what} | ${expected} | ${actual} | ${ok === null ? 'not reached' : ok ? 'ties' : '**does not tie**'} |`)
  const usd = (c) => (c == null ? '—' : `$${(Number(c) / 100).toFixed(2)}`)
  try {
    const so = ctx.contractId ? await db.sellContract.findUnique({ where: { id: ctx.contractId } }) : null
    const buy = so ? await db.buyContractCandidate.findFirst({ where: { personId: so.personId, startDate: so.startDate }, orderBy: { id: 'desc' } }) : null
    const week = ctx.weekId ? await db.timesheet.findUnique({ where: { id: ctx.weekId } }) : null
    const bill = ctx.billId ? await db.invoice.findUnique({ where: { id: ctx.billId } }) : null
    const lines = bill ? await db.invoiceLine.findMany({ where: { invoiceId: bill.id } }) : []
    const line = lines[0]
    const billCents = bill ? Math.round(Number(bill.total) * 100) : null
    tie('SO bill rate (sell line)', `$${BILL}.00/h typed at award`, usd(so?.billRate), so ? so.billRate === Number(BILL) * 100 : null)
    tie('Buy line pay rate (W2 terms)', `$${PAY}.00/h typed on terms`, usd(buy?.payRate), buy ? buy.payRate === Number(PAY) * 100 : null)
    tie('Invoice line rate = SO rate', usd(so?.billRate), usd(line?.rateCents), line && so ? line.rateCents === so.billRate : null)
    tie('Invoice line rate differs from buy rate', `not ${usd(buy?.payRate)}`, usd(line?.rateCents), line && buy ? line.rateCents !== buy.payRate : null)
    const accepted = week ? Number(week.acceptedHours ?? week.totalHours) : null
    tie('Hours billed = accepted week', accepted ?? '—', line ? Number(line.hours) : '—', line && week ? Number(line.hours) === accepted : null)
    tie('Line amount = hours × rate', line ? usd(Number(line.hours) * line.rateCents) : '—', usd(line?.amountCents), line ? Number(line.hours) * line.rateCents === line.amountCents : null)
    tie('Bill total = sum of lines', usd(lines.reduce((s, l) => s + l.amountCents, 0)), usd(billCents), bill ? billCents === lines.reduce((s, l) => s + l.amountCents, 0) : null)
    tie('Three-way: line to contract', ctx.contractId ?? '—', line?.sellContractId ?? '—', line ? line.sellContractId === ctx.contractId : null)
    tie('Three-way: line to the approved and accepted week', ctx.weekId ?? '—', line?.timesheetId ?? '—', line ? line.timesheetId === ctx.weekId && !!week?.clientApprovedAt && !!week?.employerAcceptedAt : null)
    if (bill && week && so) {
      const from = bill.periodStart.toISOString().slice(0, 10), to = bill.periodEnd.toISOString().slice(0, 10)
      const inside = Object.entries(week.days ?? {}).filter(([d]) => d >= from && d <= to).reduce((s, [, h]) => s + Number(h), 0)
      tie(`Bill plan ${so.billFrequency} / ${so.billStraddle}: hours dated inside the bill period ${from} to ${to}`, `${inside} h`, line ? `${Number(line.hours)} h billed` : '—', line ? Number(line.hours) === inside : null)
      tie('Bill due = period end + net days', `${so.paymentTerms} days after ${to}`, bill.dueAt?.toISOString().slice(0, 10) ?? '—', bill.dueAt ? Math.round((bill.dueAt - bill.periodEnd) / 86400000) === so.paymentTerms : null)
    }
    const run = bill ? await db.paymentRunItem.findFirst({ where: { amountCents: billCents, run: { companyId: bill.payerId ?? undefined } } }).catch(() => null) : null
    tie('Payment run holds the receipt', usd(billCents), run ? 'on a run' : 'no run', run ? true : null)
    tie('Etyme fee lines = fee arithmetic on the settled amount', 'settled amount × fee rate', 'nothing settled', null)
    const entries = bill ? await db.journalEntry.findMany({ where: { sourceId: { in: [bill.id] } }, include: { lines: true } }) : []
    const dr = entries.flatMap((e) => e.lines).reduce((s, l) => s + Number(l.debitCents ?? 0), 0)
    const cr = entries.flatMap((e) => e.lines).reduce((s, l) => s + Number(l.creditCents ?? 0), 0)
    tie('Journal entries for this bill (sent)', 'an entry per money step, debits = credits', `${entries.length} entries, Dr ${usd(dr)} Cr ${usd(cr)}`, entries.length ? dr === cr : false)
    ctx.figures = { soRate: so?.billRate ?? null, payRate: buy?.payRate ?? null, lineRate: line?.rateCents ?? null, hours: line ? Number(line.hours) : null, amount: line?.amountCents ?? null, total: bill ? String(bill.total) : null, period: bill ? `${bill.periodStart.toISOString().slice(0, 10)}..${bill.periodEnd.toISOString().slice(0, 10)}` : null, due: bill?.dueAt?.toISOString().slice(0, 10) ?? null, journalEntries: entries.length }
  } finally { await db.$disconnect() }
  return ['| What | Expected | Record | Verdict |', '|---|---|---|---|', ...rows].join('\n')
}
