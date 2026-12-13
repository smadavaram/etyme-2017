import { UNPAID_INVOICE_STATUSES } from './billing-status'
/**
 * Etyme's own books against the record (decision 177, §10–§11): its invoices
 * to firms (issued once, never changed; a correction is a credit note),
 * dunning reminders, the platform ledger, the month close and AI cost
 * reconciliation. Etyme bills only its own fees: nothing here reads or moves
 * a client's money to its suppliers. No charge is made automatically.
 */

import type { PrismaClient } from '@prisma/client'
import { prisma as defaultDb } from '@/lib/db'
import { emit } from '@/lib/events'
import { hasPaymentKey } from './pay-link'
import {
  closeReport, creditNoteOk, dunningDue, flowPaused, mayPost, monthKey, reconcile, CURRENCY,
  type InvoiceLineDraft, type LedgerKind, FLOW_TERMS,
} from './billing-module'
const FLOW_TERMS_PAUSE = FLOW_TERMS.pauseAfterDays
import { outsideConfirmer, paymentStep } from './tenant-fee'
import { seatByDate, type DatedSeat } from '@/lib/account-lifecycle'
import { OWNER_ROLE } from '@/lib/owner-rules'

type Db = PrismaClient
const DAY_MS = 86_400_000

/** Which line of Etyme's books an invoice line lands on. A package is a contract balance until drawn: a liability, not revenue. */
const LEDGER_OF: Record<string, { kind: LedgerKind; line: string } | null> = {
  SEATS: { kind: 'REVENUE', line: 'Seats' },
  CLIENT_FEE: { kind: 'REVENUE', line: 'Client fees' },
  CLIENT_FEE_ABSORBED: { kind: 'REVENUE', line: 'Client fees' },
  FLOW_BUYER: { kind: 'REVENUE', line: 'Flow fees' },
  FLOW_SELLER: { kind: 'REVENUE', line: 'Flow fees' },
  CREDIT_PACKAGE: { kind: 'LIABILITY', line: 'Unused credits' },
  SERVICE: { kind: 'REVENUE', line: 'Services' },
  ROYALTY: { kind: 'REVENUE', line: 'Services' },
  TAX: { kind: 'LIABILITY', line: 'Tax collected' },
}

async function lockedMonths(db: Db): Promise<string[]> {
  return (await db.monthClose.findMany({ select: { month: true } })).map((m) => m.month)
}

/** Posts one entry to Etyme's books, once per source key; a closed month refuses it. */
export async function postLedger(
  e: { month: string; kind: LedgerKind; line: string; amountCents: number; sourceKey: string; tenantCompanyId?: string | null; note?: string | null; byPersonId?: string | null },
  db: Db = defaultDb,
): Promise<{ ok: true; already: boolean } | { ok: false; says: string }> {
  const gate = mayPost({ month: e.month, lockedMonths: await lockedMonths(db) })
  if (!gate.ok) return gate
  if (await db.platformLedgerEntry.findUnique({ where: { sourceKey: e.sourceKey } })) return { ok: true, already: true }
  await db.platformLedgerEntry.create({ data: { month: e.month, kind: e.kind, line: e.line, amountCents: e.amountCents, sourceKey: e.sourceKey, tenantCompanyId: e.tenantCompanyId ?? null, note: e.note ?? null, byPersonId: e.byPersonId ?? null } })
  return { ok: true, already: false }
}

async function nextNumber(prefix: 'ET' | 'CN', at: Date, db: Db): Promise<string> {
  const ym = monthKey(at).replace('-', '')
  const count = prefix === 'ET'
    ? await db.etymeInvoice.count({ where: { number: { startsWith: `${prefix}-${ym}-` } } })
    : await db.etymeCreditNote.count({ where: { number: { startsWith: `${prefix}-${ym}-` } } })
  return `${prefix}-${ym}-${String(count + 1).padStart(4, '0')}`
}

/**
 * Issues one invoice, once per source key, with its lines, and posts each
 * line to Etyme's books in the issue month. An issued invoice is never
 * changed afterwards: only its paid status moves.
 */
export async function issueEtymeInvoice(
  i: {
    tenantCompanyId: string; kind: 'SUBSCRIPTION' | 'SERVICE'; lines: InvoiceLineDraft[]; taxNote: string
    periodStart?: Date | null; periodEnd?: Date | null; dueDays?: number; sourceKey: string; byPersonId?: string | null; now?: Date
  },
  db: Db = defaultDb,
) {
  const now = i.now ?? new Date()
  const found = await db.etymeInvoice.findUnique({ where: { sourceKey: i.sourceKey } })
  if (found) return { ok: true as const, invoice: { ...found, lines: await linesOf(found.id, db) }, already: true }
  const month = monthKey(now)
  const gate = mayPost({ month, lockedMonths: await lockedMonths(db) })
  if (!gate.ok) return gate
  const subtotal = i.lines.filter((l) => l.kind !== 'TAX').reduce((n, l) => n + l.amountCents, 0)
  const tax = i.lines.filter((l) => l.kind === 'TAX').reduce((n, l) => n + l.amountCents, 0)
  const header = await db.etymeInvoice.create({
    data: {
      number: await nextNumber('ET', now, db), tenantCompanyId: i.tenantCompanyId, kind: i.kind,
      periodStart: i.periodStart ?? null, periodEnd: i.periodEnd ?? null, currency: CURRENCY,
      subtotalCents: subtotal, taxCents: tax, taxNote: i.taxNote, totalCents: subtotal + tax,
      issuedAt: now, dueAt: new Date(now.getTime() + (i.dueDays ?? 15) * DAY_MS), sourceKey: i.sourceKey, createdByPersonId: i.byPersonId ?? null,
    },
  })
  await db.etymeInvoiceLine.createMany({ data: i.lines.map((l, k) => ({ invoiceId: header.id, kind: l.kind, description: l.description, quantity: l.quantity, unitCents: l.unitCents, amountCents: l.amountCents, position: k })) })
  const invoice = { ...header, lines: await linesOf(header.id, db) }
  for (const l of invoice.lines) {
    const to = LEDGER_OF[l.kind]
    if (!to || l.amountCents === 0) continue
    await postLedger({ month, kind: to.kind, line: to.line, amountCents: l.amountCents, sourceKey: `inv:${invoice.id}:${l.position}`, tenantCompanyId: i.tenantCompanyId, note: `${invoice.number}: ${l.description}` }, db)
  }
  void emit({ type: 'billing.invoice_issued', companyId: i.tenantCompanyId, subjectType: 'EtymeInvoice', subjectId: invoice.id, actorPersonId: i.byPersonId ?? null, actorKind: i.byPersonId ? 'PERSON' : 'AUTOMATION', payload: { number: invoice.number, totalCents: invoice.totalCents } })
  return { ok: true as const, invoice, already: false }
}

/** A correction to an issued invoice: a credit note that references it, posted as negative revenue in the current month. */
export async function issueCreditNote(i: { invoiceId: string; amountCents: number; reason: string; byPersonId: string; sourceKey?: string; now?: Date }, db: Db = defaultDb) {
  // The invoice's row is locked first, as a refund's approval locks it: two notes, or a note and a refund, read what is left one at a time.
  const r = await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "EtymeInvoice" WHERE id = ${i.invoiceId} FOR UPDATE`
    return writeCreditNote(i, tx as unknown as Db)
  })
  if (r.ok && !r.already) emitCreditNote(r.creditNote, r.invoice, i.byPersonId)
  return r.ok ? { ok: true as const, creditNote: r.creditNote, already: r.already } : r
}

/**
 * The credit note and its ledger line, written on the database handed in, so
 * a caller that must write something else in the same entry (an approved
 * refund) passes its own transaction. The caller tells the event afterwards
 * with `emitCreditNote`, once the entry has landed. Once per source key.
 */
export async function writeCreditNote(i: { invoiceId: string; amountCents: number; reason: string; byPersonId: string; sourceKey?: string; now?: Date }, db: Db) {
  const now = i.now ?? new Date()
  // A refund passes its own id. A staff correction with no key is keyed on what it says, so a retried click issues it once.
  const sourceKey = (i.sourceKey ?? '').trim() || `staff:${i.invoiceId}:${i.amountCents}:${(i.reason ?? '').trim()}`
  const head = await db.etymeInvoice.findUnique({ where: { id: i.invoiceId } })
  if (!head) return { ok: false as const, says: 'There is no such invoice.' }
  const found = await db.etymeCreditNote.findUnique({ where: { sourceKey } })
  if (found) return { ok: true as const, creditNote: found, invoice: head, already: true }
  const lines = await linesOf(head.id, db)
  const before = (await db.etymeCreditNote.findMany({ where: { invoiceId: head.id } })).reduce((n, c) => n + c.amountCents, 0)
  const ok = creditNoteOk({ invoiceTotalCents: head.totalCents, creditedBeforeCents: before, amountCents: i.amountCents, reason: i.reason })
  if (!ok.ok) return ok
  const month = monthKey(now)
  const gate = mayPost({ month, lockedMonths: await lockedMonths(db) })
  if (!gate.ok) return gate
  const firstRevenue = lines.map((l) => LEDGER_OF[l.kind]).find((t) => t?.kind === 'REVENUE')
  const n = await db.etymeCreditNote.create({ data: { number: await nextNumber('CN', now, db), invoiceId: head.id, reason: i.reason.trim(), amountCents: i.amountCents, byPersonId: i.byPersonId, issuedAt: now, sourceKey } })
  const posted = await postLedger({ month, kind: 'REVENUE', line: firstRevenue?.line ?? 'Services', amountCents: -i.amountCents, sourceKey: `cn:${n.id}`, tenantCompanyId: head.tenantCompanyId, note: `${n.number} corrects ${head.number}: ${n.reason}`, byPersonId: i.byPersonId }, db)
  // Thrown, so the caller's transaction drops the note with it: the note and its ledger line are written together, or neither is.
  if (!posted.ok) throw new Error(posted.says)
  return { ok: true as const, creditNote: n, invoice: head, already: false }
}

/** Tells the event for a credit note that has landed. A note the cycle writes names no person ('system:…'): told as automation, or the event names nobody on the record and is lost. */
export function emitCreditNote(note: { id: string; number: string; amountCents: number }, inv: { tenantCompanyId: string; number: string }, byPersonId: string) {
  const byAPerson = !byPersonId.startsWith('system:')
  void emit({ type: 'billing.credit_note_issued', companyId: inv.tenantCompanyId, subjectType: 'EtymeCreditNote', subjectId: note.id, actorPersonId: byAPerson ? byPersonId : null, actorKind: byAPerson ? 'PERSON' : 'AUTOMATION', payload: { number: note.number, invoice: inv.number, amountCents: note.amountCents } })
}

/**
 * Marks an invoice paid from the bank's or the provider's report, with its
 * reference (Etyme never pulls money). A month invoice paid carries the firm
 * paid through its period's end, which lifts a read-only firm back to active.
 */
/**
 * Decision 218: whether the confirmer is outside the invoiced firm. Counts
 * every seat she holds there that has not ended: not revoked, and not past
 * its end date (an Owner's seat, or the last that manages access, stays
 * open past it, as `seatByDate` reads). Paused seats still count.
 */
export async function confirmerOutsideFirm(i: { personId: string; companyId: string; now: Date }, db: Db): Promise<{ ok: true } | { ok: false; says: string }> {
  const seats = await db.context.findMany({ where: { companyId: i.companyId, revokedAt: null }, select: { id: true, personId: true, companyId: true, expiresAt: true, revokedAt: true, suspendedAt: true, invitedAt: true, lastUsedAt: true, role: { select: { name: true, permissions: true } } } })
  const dated = (c: (typeof seats)[number]): DatedSeat => ({ contextId: c.id, companyId: c.companyId, expiresAt: c.expiresAt, isOwner: c.role?.name === OWNER_ROLE, rolePermissions: (c.role?.permissions as string[] | undefined) ?? [], revokedAt: c.revokedAt, suspendedAt: c.suspendedAt, hasSignedIn: !c.invitedAt || c.lastUsedAt != null })
  const all = seats.map(dated)
  const live = seats.filter((c) => c.personId === i.personId && seatByDate(dated(c), all, i.now).open).length
  if (live === 0) return { ok: true }
  const firm = await db.company.findUnique({ where: { id: i.companyId }, select: { name: true } })
  return outsideConfirmer({ firmName: firm?.name ?? 'the invoiced firm', liveSeats: live })
}

export async function markEtymeInvoicePaid(i: { invoiceId: string; reference: string; byPersonId: string; paidOn?: Date; now?: Date }, db: Db = defaultDb) {
  // The seat check and the write share one transaction; inside a caller's transaction, that one.
  if ('$transaction' in db && typeof db.$transaction === 'function') return db.$transaction((tx) => markPaidIn(i, tx as unknown as Db))
  return markPaidIn(i, db)
}

async function markPaidIn(i: { invoiceId: string; reference: string; byPersonId: string; paidOn?: Date; now?: Date }, db: Db) {
  const now = i.now ?? new Date()
  const paidOn = i.paidOn ?? now
  if (paidOn.getTime() > now.getTime()) return { ok: false as const, says: 'A paid date that has not happened yet is not recorded.' }
  const proof = (i.reference ?? '').trim()
  if (!proof) return { ok: false as const, says: 'Give the payment’s reference.' }
  const inv = await db.etymeInvoice.findUnique({ where: { id: i.invoiceId } })
  if (!inv) return { ok: false as const, says: 'There is no such invoice.' }
  if (inv.status === 'PAID') return { ok: true as const, already: true }
  // Rule 6: staff confirm against the bank's proof, reported or not, and never a payment they reported.
  const step = paymentStep(inv.status === 'REPORTED' ? 'REPORTED' : null, { by: 'STAFF', act: 'CONFIRM', bankProof: proof, personId: i.byPersonId }, inv.reportedByPersonId)
  if (!step.ok) return step
  const outside = await confirmerOutsideFirm({ personId: i.byPersonId, companyId: inv.tenantCompanyId, now }, db)
  if (!outside.ok) return outside
  await db.etymeInvoice.update({ where: { id: inv.id }, data: { status: 'PAID', paidAt: paidOn, payReference: proof, confirmedByPersonId: i.byPersonId, confirmedAt: now, proofReference: proof } })
  if (inv.status === 'REPORTED') {
    await db.etymeInvoicePaymentReport.updateMany({ where: { invoiceId: inv.id, outcome: null }, data: { outcome: 'CONFIRMED', decidedByPersonId: i.byPersonId, decidedAt: now, proofReference: proof } })
  }
  if (inv.kind === 'SUBSCRIPTION' && inv.periodEnd) {
    const c = await db.company.findUnique({ where: { id: inv.tenantCompanyId }, select: { paidThrough: true } })
    if (!c?.paidThrough || c.paidThrough.getTime() < inv.periodEnd.getTime()) {
      await db.company.update({ where: { id: inv.tenantCompanyId }, data: { paidThrough: inv.periodEnd } })
    }
  }
  void emit({ type: 'billing.invoice_paid', companyId: inv.tenantCompanyId, subjectType: 'EtymeInvoice', subjectId: inv.id, actorPersonId: i.byPersonId, payload: { number: inv.number, reference: proof } })
  return { ok: true as const, already: false }
}

/**
 * The invoices a firm still owes on: unpaid, and not covered in full by
 * their credit notes. A credit note never edits its invoice, so one credited
 * in full still reads ISSUED; it owes nothing, and is neither reminded nor a
 * reason to pause new flow.
 */
async function stillOwed<T extends { id: string; totalCents: number }>(invoices: T[], db: Db): Promise<T[]> {
  if (invoices.length === 0) return invoices
  const notes = await db.etymeCreditNote.groupBy({ by: ['invoiceId'], where: { invoiceId: { in: invoices.map((i) => i.id) } }, _sum: { amountCents: true } })
  const credited = new Map(notes.map((n) => [n.invoiceId, n._sum.amountCents ?? 0]))
  return invoices.filter((i) => i.totalCents - (credited.get(i.id) ?? 0) > 0)
}

/** Sends the reminder owed at the due date, once, saying how to pay. Nothing is charged. */
export async function runDunning(now: Date = new Date(), db: Db = defaultDb, env: Record<string, string | undefined> = process.env) {
  const heads = await stillOwed(await db.etymeInvoice.findMany({ where: { status: { in: UNPAID_INVOICE_STATUSES }, dueAt: { lte: now } } }), db)
  const sentRows = heads.length ? await db.dunningReminder.findMany({ where: { invoiceId: { in: heads.map((h) => h.id) } } }) : []
  const open = heads.map((h) => ({ ...h, reminders: sentRows.filter((r) => r.invoiceId === h.id) }))
  const sent: { invoiceId: string; step: number }[] = []
  for (const inv of open) {
    for (const step of dunningDue({ dueAt: inv.dueAt, now, sentSteps: inv.reminders.map((r) => r.step), paid: false })) {
      const created = await db.dunningReminder.create({ data: { invoiceId: inv.id, step, sentAt: now, linkUrl: null } }).catch(() => null)
      if (!created) continue
      sent.push({ invoiceId: inv.id, step })
      void emit({
        type: 'billing.invoice_reminder', companyId: inv.tenantCompanyId, subjectType: 'EtymeInvoice', subjectId: inv.id, actorKind: 'AUTOMATION',
        payload: { number: inv.number, step, payBy: hasPaymentKey(env) ? 'payment link' : 'payment links are not live yet' },
      })
    }
  }
  return { sent }
}

/**
 * Decision 175/177: a firm with an Etyme invoice unpaid 14 days past due has (decision 210)
 * its new flow paused, with the sentence. One reader for the job and any
 * door that asks.
 */
export async function etymeFlowPausedFor(companyId: string, now: Date = new Date(), db: Db = defaultDb): Promise<{ paused: false } | { paused: true; says: string }> {
  const open = await stillOwed(await db.etymeInvoice.findMany({ where: { tenantCompanyId: companyId, status: { in: UNPAID_INVOICE_STATUSES } }, orderBy: { dueAt: 'asc' } }), db)
  const late = open.find((inv) => flowPaused({ dueAt: inv.dueAt, now, paid: false }))
  return late ? { paused: true, says: `New flow is paused: Etyme invoice ${late.number} is ${FLOW_TERMS_PAUSE} days or more past due. Paying it lifts the pause.` } : { paused: false }
}

export async function etymeFlowPausedFirms(now: Date = new Date(), db: Db = defaultDb): Promise<string[]> {
  const open = await stillOwed(await db.etymeInvoice.findMany({ where: { status: { in: UNPAID_INVOICE_STATUSES }, dueAt: { lte: now } }, select: { id: true, totalCents: true, tenantCompanyId: true, dueAt: true } }), db)
  return [...new Set(open.filter((i) => flowPaused({ dueAt: i.dueAt, now, paid: false })).map((i) => i.tenantCompanyId))]
}

/** Closes a month: locks it and stores the close report computed from the ledger alone, with the AI reconciliation flags. */
export async function closeMonth(i: { month: string; byPersonId: string; now?: Date }, db: Db = defaultDb) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(i.month)) return { ok: false as const, says: 'Say the month as YYYY-MM.' }
  if (await db.monthClose.findUnique({ where: { month: i.month } })) return { ok: false as const, says: `${i.month} is already closed.` }
  const entries = await db.platformLedgerEntry.findMany({ where: { month: i.month }, select: { kind: true, line: true, amountCents: true } })
  const report = { ...closeReport(entries.map((e) => ({ kind: e.kind as LedgerKind, line: e.line, amountCents: e.amountCents }))), reconciliation: await reconciliationFor(i.month, db) }
  const row = await db.monthClose.create({ data: { month: i.month, lockedByPersonId: i.byPersonId, lockedAt: i.now ?? new Date(), report: report as object } })
  void emit({ type: 'billing.month_closed', companyId: null, subjectType: 'MonthClose', subjectId: row.month, actorPersonId: i.byPersonId, payload: { month: i.month } })
  return { ok: true as const, report }
}

/** The gateway's metered AI cost per model for a month, against the provider invoices staff entered: over 2% is flagged. */
export async function reconciliationFor(month: string, db: Db = defaultDb) {
  const [y, m] = month.split('-').map(Number)
  const from = new Date(Date.UTC(y, m - 1, 1)), to = new Date(Date.UTC(y, m, 1))
  const [rows, invoices] = await Promise.all([
    db.agentRun.groupBy({ by: ['model'], where: { at: { gte: from, lt: to }, model: { not: null }, byTenantModel: false }, _sum: { costMicros: true } }),
    db.providerInvoice.findMany({ where: { month } }),
  ])
  const byModel = new Map(rows.map((r) => [r.model as string, r._sum.costMicros ?? 0]))
  const names = [...new Set([...byModel.keys(), ...invoices.map((x) => x.provider)])].sort()
  return names.map((provider) => {
    const gatewayMicros = byModel.get(provider) ?? 0
    const inv = invoices.find((x) => x.provider === provider)
    return { provider, gatewayMicros, invoiceMicros: inv?.totalMicros ?? null, ...(inv ? reconcile({ gatewayMicros, invoiceMicros: inv.totalMicros }) : { varianceMicros: null, varianceBp: null, flagged: false }) }
  })
}

/** Staff enter a provider's invoice total for a month, once per provider and month. */
export async function enterProviderInvoice(i: { provider: string; month: string; totalMicros: unknown; byPersonId: string }, db: Db = defaultDb) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(i.month)) return { ok: false as const, says: 'Say the month as YYYY-MM.' }
  if (typeof i.totalMicros !== 'number' || !Number.isInteger(i.totalMicros) || i.totalMicros < 0) return { ok: false as const, says: 'Enter the invoice total in millionths of a dollar, a whole number.' }
  const provider = (i.provider ?? '').trim()
  if (!provider) return { ok: false as const, says: 'Name the provider.' }
  const row = await db.providerInvoice.upsert({ where: { provider_month: { provider, month: i.month } }, create: { provider, month: i.month, totalMicros: i.totalMicros, enteredByPersonId: i.byPersonId }, update: { totalMicros: i.totalMicros, enteredByPersonId: i.byPersonId, enteredAt: new Date() } })
  return { ok: true as const, row }
}

/** The revenue ledger for a month, for Etyme staff: the entries, the report and whether the month is closed. */
export async function readPlatformMonth(month: string, db: Db = defaultDb) {
  const [entries, closed] = await Promise.all([
    db.platformLedgerEntry.findMany({ where: { month }, orderBy: { at: 'asc' }, select: { id: true, kind: true, line: true, amountCents: true, note: true, at: true, tenantCompanyId: true } }),
    db.monthClose.findUnique({ where: { month } }),
  ])
  return {
    month, closed: closed ? { lockedAt: closed.lockedAt, report: closed.report } : null,
    report: closeReport(entries.map((e) => ({ kind: e.kind as LedgerKind, line: e.line, amountCents: e.amountCents }))),
    entries, reconciliation: await reconciliationFor(month, db),
  }
}

/** A firm's own invoices and credit notes, newest first, for its Plan & billing page. */
export async function readFirmInvoices(companyId: string, db: Db = defaultDb) {
  const heads = await db.etymeInvoice.findMany({ where: { tenantCompanyId: companyId }, orderBy: { issuedAt: 'desc' }, take: 24 })
  return withParts(heads, db)
}

/** An invoice's lines in order. Kept tables carry plain ids, so the parts are read by id. */
async function linesOf(invoiceId: string, db: Db) {
  return db.etymeInvoiceLine.findMany({ where: { invoiceId }, orderBy: { position: 'asc' } })
}

/** Invoices with their lines and credit notes, read in two queries. */
export async function withParts<T extends { id: string }>(heads: T[], db: Db = defaultDb) {
  const ids = heads.map((h) => h.id)
  const [lines, notes] = ids.length ? await Promise.all([
    db.etymeInvoiceLine.findMany({ where: { invoiceId: { in: ids } }, orderBy: { position: 'asc' } }),
    db.etymeCreditNote.findMany({ where: { invoiceId: { in: ids } }, orderBy: { issuedAt: 'asc' } }),
  ]) : [[], []]
  return heads.map((h) => ({ ...h, lines: lines.filter((l) => l.invoiceId === h.id), creditNotes: notes.filter((n) => n.invoiceId === h.id) }))
}
