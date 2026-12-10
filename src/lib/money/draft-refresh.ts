/**
 * An unsent draft bill takes the hours of its own month approved after it
 * was drafted (decision 209, answer 4; decision 198). Only a bill already
 * sent sends those days to the next bill as a prior-month line; a draft
 * nobody has sent is redrawn with them, so each day is billed once and in
 * its own month.
 *
 * The redraw is the two doors that already exist: the draft is withdrawn
 * (`withdrawInTx`, which undoes exactly what drafting wrote) and drafted
 * again for the same period through the Bills page's own generator. It is
 * not a person's no to the twin's draft, so nothing is written on the
 * twin's ledger. Nothing is changed where no new hours wait.
 */
import { prisma } from '@/lib/db'
import { invoicesRaisedBy } from '@/lib/money/invoice-parties'
import { generateBill, type BillCaller } from './bill-generate'
import { withdrawInTx } from './bill-withdraw'

export type RefreshOutcome =
  | { refreshed: true; invoiceId: string; number: string; says: string }
  | { refreshed: false; says: string }

const iso = (d: Date) => d.toISOString().slice(0, 10)

export async function refreshDraftBill(
  a: { invoiceId: string; caller: BillCaller; now?: Date },
): Promise<RefreshOutcome> {
  const companyId = a.caller.company.id
  const inv = await prisma.invoice.findFirst({
    where: { id: a.invoiceId, ...(invoicesRaisedBy(companyId) as object) },
    select: { id: true, number: true, status: true, engagementId: true, periodStart: true, periodEnd: true },
  })
  if (!inv) return { refreshed: false, says: 'No such bill of yours.' }
  if (inv.status !== 'DRAFT') return { refreshed: false, says: `Bill ${inv.number} was sent, so it never changes. Later hours go on the next bill as a prior-month line.` }
  if (!inv.engagementId) return { refreshed: false, says: `Draft bill ${inv.number} names no agreement, so it is left as it is.` }
  const window = { engagementId: inv.engagementId, periodStart: iso(inv.periodStart), periodEnd: iso(inv.periodEnd) }

  // What the period would bill beside the draft: only weeks no bill holds.
  const dry = await generateBill(a.caller, window, { dryRun: true })
  if (!dry.ok || dry.planned.timesheetIds.length === 0) {
    return { refreshed: false, says: `Draft bill ${inv.number} already holds every approved week of its period.` }
  }

  const by = { personId: a.caller.person.id, name: a.caller.person.name }
  const reason = 'Redrawn with hours approved after it was drafted (decision 209).'
  await prisma.$transaction((tx) => withdrawInTx(tx, { invoiceId: inv.id, companyId, by, reason, now: a.now ?? new Date() }))
  const made = await generateBill(a.caller, window, { status: 'DRAFT', by: reason })
  if (!made.ok || made.status !== 201) {
    // The weeks are billable again and nothing is lost; the period is drafted afresh by the next run.
    return { refreshed: false, says: `Draft bill ${inv.number} was withdrawn to take the new hours, but the new draft could not be written. Its weeks are billable again from the Bills page.` }
  }
  const fresh = await prisma.invoice.findUniqueOrThrow({ where: { id: made.invoiceId }, select: { id: true, number: true } })
  return { refreshed: true, invoiceId: fresh.id, number: fresh.number, says: `Draft bill ${inv.number} is redrawn as ${fresh.number} with the hours approved since.` }
}

/**
 * After a week is approved: every unsent draft of the billing firm whose
 * period holds a day of that week is redrawn. Never throws; a failure
 * leaves the draft as it was and is said in the result.
 */
export async function refreshDraftsForWeek(a: { timesheetId: string; now?: Date }): Promise<RefreshOutcome[]> {
  try {
    const ts = await prisma.timesheet.findUnique({
      where: { id: a.timesheetId },
      select: { periodStart: true, periodEnd: true, sellContract: { select: { companyId: true, engagementId: true, company: { select: { id: true, name: true, kind: true } } } } },
    })
    if (!ts?.sellContract?.engagementId) return []
    const drafts = await prisma.invoice.findMany({
      where: {
        status: 'DRAFT', engagementId: ts.sellContract.engagementId,
        periodStart: { lte: ts.periodEnd }, periodEnd: { gte: ts.periodStart },
        ...(invoicesRaisedBy(ts.sellContract.companyId) as object),
      },
      select: { id: true },
    })
    const caller: BillCaller = { company: ts.sellContract.company, person: { id: null, name: 'Ask Etyme' } }
    const out: RefreshOutcome[] = []
    for (const d of drafts) out.push(await refreshDraftBill({ invoiceId: d.id, caller, now: a.now }))
    return out
  } catch (err) {
    return [{ refreshed: false, says: `The draft was left as it was: ${err instanceof Error ? err.message : String(err)}`.slice(0, 300) }]
  }
}
