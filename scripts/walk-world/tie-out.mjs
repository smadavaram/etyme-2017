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
    // Decision 198: a week may sit on one bill as two lines (its own month's days and an earlier month's).
    // The line read for rate and period is the one inside the bill's own period; hours are the week's lines together.
    const inPeriod = (l) => !l.servicePeriodStart || !bill || l.servicePeriodStart >= bill.periodStart
    const line = lines.find((l) => l.timesheetId && inPeriod(l)) ?? lines[0]
    const weekOnBill = line?.timesheetId ? lines.filter((l) => l.timesheetId === line.timesheetId) : []
    const weekHours = weekOnBill.reduce((n, l) => n + Number(l.hours), 0)
    const billCents = bill ? Math.round(Number(bill.total) * 100) : null
    tie('SO bill rate (sell line)', `$${BILL}.00/h typed at award`, usd(so?.billRate), so ? so.billRate === Number(BILL) * 100 : null)
    tie('Buy line pay rate (W2 terms)', `$${PAY}.00/h typed on terms`, usd(buy?.payRate), buy ? buy.payRate === Number(PAY) * 100 : null)
    tie('Invoice line rate = SO rate', usd(so?.billRate), usd(line?.rateCents), line && so ? line.rateCents === so.billRate : null)
    tie('Invoice line rate differs from buy rate', `not ${usd(buy?.payRate)}`, usd(line?.rateCents), line && buy ? line.rateCents !== buy.payRate : null)
    const accepted = week ? Number(week.acceptedHours ?? week.totalHours) : null
    tie('Hours billed = accepted week (the week’s lines on this bill)', accepted ?? '—', line ? weekHours : '—', line && week ? weekHours === accepted : null)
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

    // ── The journal (decision 203): unbilled at approval, AR from unbilled at send, buy-line tags,
    //    GR/IR cleared by the receipt, AP to 1210 to 1200 on the Etyme-file path, every entry balanced ──
    const sigs = week ? await db.workAssertion.findMany({ where: { timesheetId: week.id }, select: { id: true } }) : []
    const posts = sigs.length ? await db.orderPosting.findMany({ where: { source: 'TIMESHEET', sourceId: { in: sigs.map((x) => x.id) } }, select: { id: true, kind: true, buyContractId: true } }) : []
    const inc = { lines: { include: { account: true } } }
    const accEntries = posts.length ? await db.journalEntry.findMany({ where: { source: { in: ['TIMESHEET', 'REVERSAL'] }, sourceId: { in: [...posts.map((x) => x.id), ...posts.map((x) => `gr:${x.id}`)] } }, include: inc }) : []
    const kindOf = new Map(posts.map((x) => [x.id, x]))
    const supplierId = so?.companyId ?? null
    const supplierIdOf = (x) => x?.companyId ?? null
    const ofKind = (k) => accEntries.filter((e) => e.companyId === supplierId && kindOf.get(e.sourceId)?.kind === k)
    const costKinds = ['PAY', 'PREMIUM']
    const cost = accEntries.filter((e) => e.companyId === supplierId && costKinds.includes(kindOf.get(e.sourceId)?.kind))
    const billEntries = bill ? await db.journalEntry.findMany({ where: { source: 'INVOICE', sourceId: bill.id }, include: inc }) : []
    const vbs = week && clientId ? await db.vendorBillLine.findMany({ where: { timesheetId: week.id, vendorBill: { companyId: clientId } }, select: { vendorBillId: true } }) : []
    const vbIds = [...new Set(vbs.map((x) => x.vendorBillId))]
    // A typed-in receipt is keyed on its own id; a bill sent through Etyme is the payer's receipt keyed `inv:<bill id>` (decision 205 item 1).
    const recKeys = [...vbIds, ...(bill ? [`inv:${bill.id}`] : [])]
    const recEntries = recKeys.length ? await db.journalEntry.findMany({ where: { companyId: clientId ?? undefined, source: 'VENDOR_BILL', sourceId: { in: recKeys } }, include: inc }) : []
    const payEntries = run ? await db.journalEntry.findMany({ where: { companyId: clientId, source: 'PAYMENT_RUN', sourceId: { in: [run.id, `bank:${run.id}`] } }, include: inc }) : []
    const client = clientId ? await db.company.findUnique({ where: { id: clientId }, select: { paymentPathVendor: true } }) : null
    // Every bill line holding this week, on the supplier's own bills: the service period split (decision 198).
    const weekLines = week && so ? await db.invoiceLine.findMany({ where: { timesheetId: week.id, sellContractId: so.id }, select: { hours: true, servicePeriodStart: true, servicePeriodEnd: true } }) : []
    const day = (d) => (d ? d.toISOString().slice(0, 10) : null)
    // The fee and the statement, read off Etyme's own invoices to the supplier (decision 175, 177).
    // The fee itself is the charge row settled from this bill's payment (lib/money/flow-fee-db, source key flow-seller:<bill>);
    // the statement is the Etyme invoice that later carries it.
    const feeCharge = bill ? await db.billingCharge.findFirst({ where: { kind: 'FLOW_SELLER', sourceKey: `flow-seller:${bill.id}` } }) : null
    const feeRows = supplierIdOf(so) ? await db.etymeInvoice.findMany({ where: { tenantCompanyId: so.companyId }, orderBy: { issuedAt: 'desc' }, take: 5 }) : []
    const feeLines = feeRows.length ? await db.etymeInvoiceLine.findMany({ where: { invoiceId: { in: feeRows.map((r) => r.id) } } }) : []
    const flow = feeLines.filter((l) => l.kind === 'FLOW_SELLER')
    const stmt = feeRows.find((r) => flow.some((l) => l.invoiceId === r.id)) ?? feeRows[0] ?? null
    const checks = checks203({
      split: week ? { days: week.days ?? {}, lines: weekLines.map((l) => ({ hours: Number(l.hours), servicePeriodStart: day(l.servicePeriodStart), servicePeriodEnd: day(l.servicePeriodEnd) })) } : undefined,
      fee: { settledCents: run?.run?.status === 'PAID' ? billCents ?? 0 : 0, feeCents: feeCharge ? feeCharge.amountCents : null },
      statement: stmt ? { number: stmt.number, linesCents: feeLines.filter((l) => l.invoiceId === stmt.id).map((l) => l.amountCents), totalCents: stmt.totalCents } : null,
      hrs: accepted ?? 0, BILL, PAY, personId: so?.personId ?? null, buyId: buy?.buyContractId ?? null, path: client?.paymentPathVendor ?? 'ETYME_FILE',
      billCents, runPaid: run?.run?.status === 'PAID', reached: { week: !!week, bill: !!bill, receipt: !!week && !!clientId },
      sell: ofKind('REVENUE'), cost, costPostings: cost.map((e) => kindOf.get(e.sourceId)),
      gr: accEntries.filter((e) => e.companyId === clientId), bill: billEntries, receipt: recEntries, pay: payEntries,
    })
    for (const c of checks) tie(c.what, c.expected, c.actual, c.ok)
    const all = [...accEntries, ...billEntries, ...recEntries, ...payEntries]
    const sumOf = (es, code, side) => es.flatMap((e) => e.lines).filter((l) => l.account.code === code).reduce((n, l) => n + Number(l[side] ?? 0), 0)
    const dCost = sumOf(cost, '5000', 'debitCents') + sumOf(cost, '5010', 'debitCents'), grDr = sumOf(all, '5050', 'debitCents'), arDr = sumOf(billEntries, '1100', 'debitCents'), clrDr = sumOf(recEntries, '2160', 'debitCents')
    const grirOpen = sumOf(all, '2160', 'creditCents') - sumOf(all, '2160', 'debitCents')
    tie('Etyme fee on the Owner’s Plan & billing screen', 'the record’s fee, on screen', ctx.feeSays ?? 'not read', ctx.feeOk ?? null)
    ctx.figures = { soRate: so?.billRate ?? null, payRate: buy?.payRate ?? null, lineRate: line?.rateCents ?? null, hours: line ? Number(line.hours) : null, amount: line?.amountCents ?? null, total: bill ? String(bill.total) : null, period: bill ? `${bill.periodStart.toISOString().slice(0, 10)}..${bill.periodEnd.toISOString().slice(0, 10)}` : null, due: bill?.dueAt?.toISOString().slice(0, 10) ?? null, journalEntries: all.length, delivery: dCost, goodsReceipt: grDr, ar: arDr, grirCleared: clrDr, grirOpen }
  } finally { await db.$disconnect() }
  return ['| What | Expected | Record | Verdict |', '|---|---|---|---|', ...rows].join('\n')
}

// ── Decision 203, as pure checks on entries already read (unit-tested in walk-tie-out-203.test.ts) ──
// Each entry is { projectOrderId, lines: [{ debitCents, creditCents, personId, account: { code } }] }.
export function checks203(x) {
  const { hrs, BILL, PAY, personId, buyId, path, billCents, runPaid } = x
  const reached = { week: true, bill: true, receipt: true, ...(x.reached ?? {}) }
  const usd = (c) => (c == null ? '—' : `$${(Number(c) / 100).toFixed(2)}`)
  const sum = (es, code, side) => es.flatMap((e) => e.lines).filter((l) => l.account.code === code).reduce((n, l) => n + Number(l[side] ?? 0), 0)
  const sellWant = Math.round(hrs * Number(BILL) * 100), costWant = Math.round(hrs * Number(PAY) * 100)
  const out = []
  const row = (what, expected, actual, ok) => out.push({ what, expected, actual, ok })

  const s1150 = sum(x.sell, '1150', 'debitCents'), s4000 = sum(x.sell, '4000', 'creditCents')
  row('Approval, sell line (supplier books): Dr 1150 Unbilled / Cr 4000 Revenue', `${usd(sellWant)} (${hrs} h × $${BILL})`, `${x.sell.length} entries, Dr 1150 ${usd(s1150)} Cr 4000 ${usd(s4000)}`,
    reached.week ? x.sell.length > 0 && s1150 === sellWant && s4000 === sellWant : null)

  const c5000 = sum(x.cost, '5000', 'debitCents') + sum(x.cost, '5010', 'debitCents'), c2150 = sum(x.cost, '2150', 'creditCents')
  row('Approval, W-2 buy line (supplier books): Dr 5000 Consultant pay / Cr 2150 Accrued wages', `${usd(costWant)} (${hrs} h × $${PAY})`, `${x.cost.length} entries, Dr 5000 ${usd(c5000)} Cr 2150 ${usd(c2150)}`,
    reached.week ? x.cost.length > 0 && c5000 === costWant && c2150 === costWant : null)

  const tagged = x.cost.length > 0 && x.costPostings.length === x.cost.length && x.costPostings.every((p) => p && buyId && p.buyContractId === buyId)
    && x.cost.every((e) => !e.projectOrderId && e.lines.every((l) => l.personId === personId))
  row('Buy-line tags: the cost entry carries the buy line and the person, never the sales order', `buy line ${buyId ?? '—'}, person on every line, no master contract`,
    x.cost.length ? `buy line ${x.costPostings.map((p) => p?.buyContractId ?? 'none').join(', ')}; person ${x.cost.every((e) => e.lines.every((l) => l.personId === personId)) ? 'on every line' : 'missing'}; master contract ${x.cost.some((e) => e.projectOrderId) ? 'set' : 'none'}` : 'no cost entry',
    reached.week ? tagged : null)

  const g5050 = sum(x.gr, '5050', 'debitCents'), g2160 = sum(x.gr, '2160', 'creditCents')
  row('Approval, goods receipt (client books): Dr 5050 Contract labor / Cr 2160 GR/IR', usd(sellWant), `${x.gr.length} entries, Dr 5050 ${usd(g5050)} Cr 2160 ${usd(g2160)}`,
    reached.week ? x.gr.length > 0 && g5050 === sellWant && g2160 === sellWant : null)

  const b1100 = sum(x.bill, '1100', 'debitCents'), b1150 = sum(x.bill, '1150', 'creditCents'), b4000 = sum(x.bill, '4000', 'creditCents')
  const unbilledLeft = s1150 - sum(x.sell, '1150', 'creditCents') - b1150 + sum(x.bill, '1150', 'debitCents')
  row('Bill sent (supplier books): Dr 1100 AR / Cr 1150 Unbilled, no second revenue', `${usd(billCents)}, Cr 4000 $0.00, unbilled left $0.00`,
    `${x.bill.length} entries, Dr 1100 ${usd(b1100)} Cr 1150 ${usd(b1150)} Cr 4000 ${usd(b4000)}, unbilled left ${usd(unbilledLeft)}`,
    reached.bill && billCents != null ? x.bill.length === 1 && b1100 === billCents && b1150 === billCents && b4000 === 0 && unbilledLeft === 0 : null)

  const r2160 = sum(x.receipt, '2160', 'debitCents'), r2100 = sum(x.receipt, '2100', 'creditCents')
  const grirOpen = g2160 - sum(x.gr, '2160', 'debitCents') - r2160 + sum(x.receipt, '2160', 'creditCents')
  row('Invoice receipt (client books): Dr 2160 GR/IR / Cr 2100 AP, GR/IR cleared', `Dr 2160 ${usd(sellWant)}, GR/IR left $0.00`, `${x.receipt.length} entries, Dr 2160 ${usd(r2160)} Cr 2100 ${usd(r2100)}, GR/IR left ${usd(grirOpen)}`,
    reached.receipt && x.gr.length ? x.receipt.length > 0 && r2160 === sellWant && r2100 === sellWant && grirOpen === 0 : null)

  const p2100 = sum(x.pay, '2100', 'debitCents'), p1210in = sum(x.pay, '1210', 'creditCents'), p1210out = sum(x.pay, '1210', 'debitCents'), p1200 = sum(x.pay, '1200', 'creditCents')
  const paySays = `${x.pay.length} entries, Dr 2100 ${usd(p2100)}, 1210 Cr ${usd(p1210in)} Dr ${usd(p1210out)}, Cr 1200 ${usd(p1200)}`
  if (path === 'OWN_ERP') {
    row('Payment, own system (client books): no cash entry, marked paid on the answer', 'no entry', paySays, runPaid ? x.pay.length === 0 : null)
  } else {
    row('Payment, Etyme bank file (client books): Dr 2100 / Cr 1210, then Dr 1210 / Cr 1200', `${usd(billCents)} through 1210, 1210 left $0.00`, paySays,
      runPaid ? p2100 === billCents && p1210in === billCents && p1210out === billCents && p1200 === billCents : null)
  }

  // Decision 198, record 205 item 3: each day billed once, in its own month, each line its own service period.
  if (x.split) {
    const month = (d) => (d ? String(d).slice(0, 7) : null)
    const wantBy = {}
    for (const [d, h] of Object.entries(x.split.days ?? {})) if (Number(h) > 0) wantBy[month(d)] = (wantBy[month(d)] ?? 0) + Number(h)
    const gotBy = {}
    let untagged = 0
    for (const l of x.split.lines) {
      const m = month(l.servicePeriodStart)
      if (!m || month(l.servicePeriodEnd) !== m) { untagged++; continue }
      gotBy[m] = (gotBy[m] ?? 0) + Number(l.hours)
    }
    const months = [...new Set([...Object.keys(wantBy), ...Object.keys(gotBy)])].sort()
    const says = (by) => months.map((m) => `${m}: ${by[m] ?? 0} h`).join('; ')
    const lineSays = x.split.lines.map((l) => `${Number(l.hours)} h ${l.servicePeriodStart ?? 'no period'}..${l.servicePeriodEnd ?? ''}`).join(', ')
    row('Service period split: each day billed once, in its own month, each line its own service period', says(wantBy), `${x.split.lines.length} lines: ${lineSays || 'none'}`,
      reached.bill ? x.split.lines.length > 0 && untagged === 0 && months.every((m) => Math.abs((wantBy[m] ?? 0) - (gotBy[m] ?? 0)) < 0.005) : null)
  }

  // Decision 175: the supplier pays 2% of each payment settled through Etyme, read off the record.
  if (x.fee) {
    const want = Math.round((x.fee.settledCents * 200) / 10000)
    row('Etyme fee: 2% of the payment settled through Etyme', `${usd(want)} (2% of ${usd(x.fee.settledCents)})`, x.fee.feeCents == null ? 'no fee on the record' : usd(x.fee.feeCents),
      runPaid ? x.fee.feeCents === want : null)
  }
  if ('statement' in x) {
    const s = x.statement
    const sumL = s ? s.linesCents.reduce((n, c) => n + c, 0) : 0
    row('Statement: the month’s Etyme statement carries the fee and its lines add to its total', x.fee ? `a statement with ${usd(Math.round((x.fee.settledCents * 200) / 10000))} on it` : 'a statement',
      s ? `${s.number}: lines ${usd(sumL)}, total ${usd(s.totalCents)}` : 'no statement on the record',
      runPaid ? !!s && sumL === s.totalCents && (!x.fee || s.linesCents.includes(Math.round((x.fee.settledCents * 200) / 10000))) : null)
  }

  const all = [...x.sell, ...x.cost, ...x.gr, ...x.bill, ...x.receipt, ...x.pay]
  const bad = all.filter((e) => e.lines.reduce((n, l) => n + l.debitCents - l.creditCents, 0) !== 0)
  row('Every entry balanced (debits = credits)', `${all.length} of ${all.length}`, `${all.length - bad.length} of ${all.length}`, all.length ? bad.length === 0 : false)
  return out
}
