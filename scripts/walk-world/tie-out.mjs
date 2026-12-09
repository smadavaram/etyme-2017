// Reads the records a hire-to-pay walk made, read only, on a local database only.
// Kept outside scripts/verify so the walk itself opens no database client (187).
import { localOnly } from './local-only.mjs'

// ── Tie-out: read the RECORDS this run made (read only; a local database only) ──
export async function tieOut(ctx = {}, want = {}) {
  const { BILL = '110', PAY = '70' } = want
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
    const clientId = so?.clientCompanyId ?? null
    const run = bill && clientId ? await db.paymentRunItem.findFirst({ where: { amountCents: billCents, run: { companyId: clientId } }, include: { run: true }, orderBy: { id: 'desc' } }).catch(() => null) : null
    tie('Payment run holds the receipt', usd(billCents), run ? `on a run, ${run.run?.status ?? '?'}` : 'no run', run ? true : null)

    // ── The journal (decision 196): delivery and GR/IR at approval, AR at bill, GR/IR cleared by the receipt ──
    const sigs = week ? await db.workAssertion.findMany({ where: { timesheetId: week.id }, select: { id: true, companyId: true, role: true } }) : []
    const posts = sigs.length ? await db.orderPosting.findMany({ where: { source: 'TIMESHEET', sourceId: { in: sigs.map((x) => x.id) } }, select: { id: true } }) : []
    const pids = posts.map((x) => x.id)
    const accEntries = pids.length ? await db.journalEntry.findMany({ where: { source: { in: ['TIMESHEET', 'REVERSAL'] }, sourceId: { in: [...pids, ...pids.map((i) => `gr:${i}`)] } }, include: { lines: { include: { account: true } } } }) : []
    const sum = (es, code, side) => es.flatMap((e) => e.lines).filter((l) => l.account.code === code).reduce((n, l) => n + Number(l[side] ?? 0), 0)
    const hrs = accepted ?? 0
    const deliveryWant = Math.round(hrs * Number(PAY) * 100), grWant = Math.round(hrs * Number(BILL) * 100)
    const delivery = accEntries.filter((e) => e.companyId !== clientId)
    const gr = accEntries.filter((e) => e.companyId === clientId)
    const dCost = sum(delivery, '5000', 'debitCents') + sum(delivery, '5010', 'debitCents')
    const dOwed = sum(delivery, '2150', 'creditCents') + sum(delivery, '2160', 'creditCents')
    tie('Journal: delivery at approval (supplier books) Dr COGS / Cr Accrued wages', `${usd(deliveryWant)} (${hrs} h × $${PAY})`, `${delivery.length} entries, Dr COGS ${usd(dCost)} Cr ${usd(dOwed)}`, week ? delivery.length > 0 && dCost === deliveryWant && dOwed === deliveryWant : null)
    const grDr = sum(gr, '5050', 'debitCents'), grCr = sum(gr, '2160', 'creditCents')
    tie('Journal: goods receipt at approval (client books) Dr Contract labor / Cr GR/IR', `${usd(grWant)} (${hrs} h × $${BILL})`, `${gr.length} entries, Dr 5050 ${usd(grDr)} Cr 2160 ${usd(grCr)}`, week ? gr.length > 0 && grDr === grWant && grCr === grWant : null)
    const entries = bill ? await db.journalEntry.findMany({ where: { source: 'INVOICE', sourceId: bill.id }, include: { lines: { include: { account: true } } } }) : []
    const arDr = sum(entries, '1100', 'debitCents'), revCr = sum(entries, '4000', 'creditCents')
    tie('Journal: AR at bill (supplier books) Dr AR / Cr Revenue', usd(billCents), `${entries.length} entries, Dr 1100 ${usd(arDr)} Cr 4000 ${usd(revCr)}`, bill ? entries.length === 1 && arDr === billCents && revCr === billCents : null)
    const vbs = week && clientId ? await db.vendorBillLine.findMany({ where: { timesheetId: week.id, vendorBill: { companyId: clientId } }, select: { vendorBillId: true } }) : []
    const vbIds = [...new Set(vbs.map((x) => x.vendorBillId))]
    const recEntries = vbIds.length ? await db.journalEntry.findMany({ where: { source: 'VENDOR_BILL', sourceId: { in: vbIds } }, include: { lines: { include: { account: true } } } }) : []
    const clrDr = sum(recEntries, '2160', 'debitCents'), apCr = sum(recEntries, '2100', 'creditCents')
    const grirOpen = grCr - sum(gr, '2160', 'debitCents') - clrDr + sum(recEntries, '2160', 'creditCents')
    tie('Journal: invoice receipt clears GR/IR (client books) Dr GR/IR / Cr AP', `Dr 2160 ${usd(grWant)}, GR/IR left $0.00`, `${vbIds.length} receipt record(s), ${recEntries.length} entries, Dr 2160 ${usd(clrDr)} Cr 2100 ${usd(apCr)}, GR/IR left ${usd(grirOpen)}`, week && gr.length ? recEntries.length > 0 && clrDr === grWant && grirOpen === 0 : null)
    const payEntries = run ? await db.journalEntry.findMany({ where: { source: 'PAYMENT_RUN', sourceId: run.id }, include: { lines: { include: { account: true } } } }) : []
    tie('Journal: payment (client books) Dr AP / Cr Bank', usd(billCents), run ? `${payEntries.length} entries, Dr 2100 ${usd(sum(payEntries, '2100', 'debitCents'))} Cr 1200 ${usd(sum(payEntries, '1200', 'creditCents'))}` : 'no run', run && run.run?.status === 'PAID' ? payEntries.length === 1 && sum(payEntries, '2100', 'debitCents') === billCents : null)
    const all = [...accEntries, ...entries, ...recEntries, ...payEntries]
    const unbalanced = all.filter((e) => e.lines.reduce((n, l) => n + l.debitCents - l.creditCents, 0) !== 0)
    tie('Journal: every entry balanced (debits = credits)', `${all.length} of ${all.length}`, `${all.length - unbalanced.length} of ${all.length}`, all.length ? unbalanced.length === 0 : false)
    tie('Etyme fee lines = fee arithmetic on the settled amount', 'settled amount × fee rate', ctx.feeSays ?? 'not read', ctx.feeOk ?? null)
    ctx.figures = { soRate: so?.billRate ?? null, payRate: buy?.payRate ?? null, lineRate: line?.rateCents ?? null, hours: line ? Number(line.hours) : null, amount: line?.amountCents ?? null, total: bill ? String(bill.total) : null, period: bill ? `${bill.periodStart.toISOString().slice(0, 10)}..${bill.periodEnd.toISOString().slice(0, 10)}` : null, due: bill?.dueAt?.toISOString().slice(0, 10) ?? null, journalEntries: all.length, delivery: dCost, goodsReceipt: grDr, ar: arDr, grirCleared: clrDr, grirOpen }
  } finally { await db.$disconnect() }
  return ['| What | Expected | Record | Verdict |', '|---|---|---|---|', ...rows].join('\n')
}
