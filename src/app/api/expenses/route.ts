import { NextRequest, NextResponse } from 'next/server'
import { notAtACompany } from '@/app/api/people/not-at-a-company'
import { getCallerContext, refusalFor } from '@/lib/api-context'
import { hasPermission } from '@/lib/permissions'
import { prisma } from '@/lib/db'
import { isConsultantSeat } from '@/lib/seat'
import { acceptanceChain, rowFor, rungBilled, rungStatus, APPROVED_BY_EMPLOYER, type AcceptanceRow, type ExpenseBillLine, type ExpenseRow, type Leg } from '@/lib/money/expense-acceptance'
import { acceptancesOn, expenseOf, legOf, legsFor, legsOver, legsOverMany, linesBelowPaid, EXPENSE_SELECT, LEG_SELECT } from '@/lib/money/expense-acceptance-read'
import { booksFor, noteMoneyRead, seatedRefusal, writingDesk } from '@/lib/money/seated-books'
import { expenseDecideRefusal } from '@/lib/money/expense-decides'
import { billableOnFiling, mayFileOwnExpense } from '@/lib/money/own-expense'
import { expenseCurrencyFor } from '@/lib/expense-currency'
import { recordRefusal } from '@/lib/access-log'
import { expenseOnDraftRefusal } from '@/lib/money/expense-on-draft'
import { filedAtOwnFirmSays, firmApprovesOnlyFor, ownCostSays, standsAsApprovalSays } from '@/lib/money/own-firm-expense'

/**
 * GET /api/expenses
 *
 * BUILD.md §6.3: "Client-billable expenses appear on invoices."
 *
 * LEGACY_RULES.md §4.4: Three bill types (salary_advanced, company_expense,
 * client_expense). ClientExpense lifecycle:
 *   pending_expense → not_submitted → submitted → approved → bill_generated →
 *   rejected / invoice_generated → paid
 *
 * Consolidated lifecycle:
 *   DRAFT → SUBMITTED → APPROVED → INVOICED → PAID  or  → REJECTED
 *
 * Expense categories: TRAVEL · EQUIPMENT · TRAINING · RELOCATION · MEALS · OTHER
 * Two kinds:
 *   - billable=true  → client-billable, linked to invoices
 *   - billable=false → internal company expense
 */
export async function GET(request: NextRequest) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error

  // ── Whose expenses ──────────────────────────────────────────────────
  //
  // Every other money page on this product follows the seat a client
  // granted a program office — invoices, purchase orders, accounts
  // payable, contracts — and this one resolved no seat at all. So an
  // office at Cavanaugh Glassworks' desk read Aptiva Workforce's own
  // (empty) expense book on a page whose every neighbour was showing
  // Cavanaugh's, with nothing on the screen to say which.
  //
  // Reads follow the seat, and since 2026-10-06 so do writes (`POST`
  // below and /api/expenses/actions, through `writingDesk`): a write
  // lands in the book the screen was reading, judged by the role it was
  // read under. The raise form picks from the office's own contracts and
  // says so with `?books=own`.
  let reading = null
  if (caller.company) {
    const whose = await booksFor(caller, request)
    if (whose.error) return whose.error
    reading = whose.books
  }

  const permissions = reading?.caller.permissions ?? caller.permissions
  if (!hasPermission(permissions, 'invoices.read')) {
    return NextResponse.json(
      {
        error: {
          code: 'FORBIDDEN',
          message: reading?.seat
            ? seatedRefusal(reading.seat, 'The expense book')
            : refusalFor(caller, {
                doing: 'Reading expenses',
                needs: 'invoices.read',
              }),
        },
      },
      { status: 403 }
    )
  }

  const url = request.nextUrl
  const status = url.searchParams.get('status')
  const billable = url.searchParams.get('billable') // 'true' | 'false'
  const category = url.searchParams.get('category')
  const sellContractId = url.searchParams.get('sellContractId')
  const limit = Math.min(100, Math.max(1, parseInt(url.searchParams.get('limit') ?? '50', 10)))

  // ── Whose rows ──────────────────────────────────────────────────────
  //
  // A consultant reads their own. A firm reads the expenses it raised —
  // its own workers' — and, since the founder's decision of 2026-10-19
  // that an expense is accepted like a week, the ones it pays for: raised
  // on a line below a line it pays, once the employer has approved them.
  // That is how a middle firm sees its supplier's expenses, and how a
  // client sees every supplier's at its sites.
  //
  // Which of those a payer may read, and what the row says, is
  // `rowFor` in lib/money/expense-acceptance: billable is the agreement
  // between each pair where it says, never the supplier's own flag; a
  // supplier's own cost under an agreement that did not say stays the
  // supplier's; and no row names a firm below the reader's own supplier.
  // So `client` is no longer the line's own customer, which on a deep
  // chain was a firm the reader had no business knowing.
  const consultant = isConsultantSeat(caller)
  if (!consultant && !caller.company) {
    return NextResponse.json(
      { error: { code: 'FORBIDDEN', message: notAtACompany('The expense book') } },
      { status: 403 }
    )
  }
  if (reading) noteMoneyRead(reading, 'Expense book read')

  const readerId = reading?.companyId ?? caller.company?.id ?? ''
  const readerName = reading?.companyName ?? caller.company?.name ?? ''
  const narrow: Record<string, unknown> = {}
  if (status) narrow.status = status.toUpperCase()
  if (category) narrow.category = category.toUpperCase()
  if (sellContractId) narrow.sellContractId = sellContractId

  const SELECT = {
    ...EXPENSE_SELECT,
    description: true, periodEnd: true, items: true, receiptUrl: true,
    submittedAt: true, approvedAt: true, rejectedReason: true, createdAt: true,
  } as const

  // A ceiling, said rather than hidden: past it the totals are not
  // offered, because a total over part of a book is a number nobody can
  // stand behind.
  const CEILING = 2000
  let rows: any[]
  if (consultant) {
    rows = await prisma.expense.findMany({
      where: { personId: caller.person.id, ...narrow }, select: SELECT, orderBy: { createdAt: 'desc' }, take: CEILING + 1,
    })
  } else {
    // What this firm pays: the client's own scope under a seat, its own otherwise.
    const paidWhere = reading?.seated && reading.sellContractWhere ? reading.sellContractWhere : { clientCompanyId: readerId }
    const lines = await linesBelowPaid(paidWhere)
    const approved = [...APPROVED_BY_EMPLOYER] as string[]
    // Every approved status, whatever was asked: the status a payer reads
    // is its own rung's, worked out below from its own bills, and the
    // column is the employer's (coordinator's decision, 2026-10-19). The
    // filter asked for is applied to the rung's status after.
    const statusIn = status && !approved.includes(status.toUpperCase()) ? [] : approved
    const { status: _employersColumn, ...paidNarrow } = narrow
    const [ownRows, paidRows] = await Promise.all([
      // Under a seat the book is the client's, and a client raises no expenses.
      reading?.seated
        ? Promise.resolve([] as any[])
        : prisma.expense.findMany({
            where: { companyId: readerId, ...narrow }, select: SELECT, orderBy: { createdAt: 'desc' }, take: CEILING + 1,
          }),
      lines.size === 0 || statusIn.length === 0
        ? Promise.resolve([] as any[])
        : prisma.expense.findMany({
            where: {
              ...paidNarrow,
              sellContractId: sellContractId
                ? (lines.has(sellContractId) ? sellContractId : '__none__')
                : { in: [...lines] },
              companyId: { not: readerId },
              status: { in: statusIn as any },
            },
            select: SELECT, orderBy: { createdAt: 'desc' }, take: CEILING + 1,
          }),
    ])
    rows = [...ownRows, ...paidRows]
  }
  const truncated = rows.length > CEILING

  const [legs, decisions, bills, deciding] = consultant
    ? [new Map<string, Leg[]>(), new Map<string, AcceptanceRow[]>(), new Map<string, ExpenseBillLine[]>(), null]
    : await Promise.all([
        legsOverMany(rows.map((r) => r.sellContractId)),
        acceptancesOn(rows.map((r) => r.id)),
        billsAtRung(readerId, rows.map((r) => r.id)),
        // Whether this reader may accept or send back what waits on its
        // firm, by the accept route's own answer: a button it will refuse
        // is never drawn, and the row says who decides instead.
        caller.company ? writingDesk(caller, request) : Promise.resolve(null),
      ])
  const decidedBy = deciding ? expenseDecideRefusal(deciding, caller.company?.kind) : null
  // A one-person firm reading the expenses its only person filed: her
  // filing stood as the approval, so her row opens on the firm it waits
  // on, never "Approved by you" (lib/money/own-firm-expense).
  const readsOwnFirm = !consultant && readerId !== '' &&
    rows.some((r) => r.companyId === readerId && r.personId === caller.person.id) &&
    (await firmApprovesOnlyFor(readerId, caller.person.id))

  const shaped = rows
    .map((r) => {
      const view: ExpenseRow | null = consultant
        ? null
        : rowFor({
            expense: expenseOf(r), legsTopFirst: legs.get(r.sellContractId) ?? [], acceptances: decisions.get(r.id) ?? [],
            reader: { id: readerId, name: readerName }, personId: caller.person.id,
            billed: rungBilled(readerId, bills.get(r.id) ?? []),
            ownFirm: readsOwnFirm && r.personId === caller.person.id,
          })
      // Billed and paid are the reader's own rung's. The column is the
      // employer's, so a firm above it reads its own bills instead.
      const rung = consultant || r.companyId === readerId ? r.status : rungStatus(rungBilled(readerId, bills.get(r.id) ?? []))
      return { r, view, rung }
    })
    .filter(({ view }) => consultant || view!.visible)
    .filter(({ r, rung }) => !status || r.companyId === readerId || consultant || rung === status.toUpperCase())
    .map(({ r, view, rung }) => ({
      id: r.id,
      person: { id: r.personId, name: r.person.name },
      // The one firm on the row: whom the employer bills, or whom a payer
      // is billed by — its own supplier. Never a firm below that.
      client: view?.counterparty ? { id: null, name: view.counterparty.name, role: view.counterparty.role } : null,
      sellContractId: r.sellContractId,
      category: r.category,
      // Billed to this reader, or by this reader upward, under the
      // agreement each pair signed. A consultant reads the employer's flag.
      billable: view ? view.billable : r.billable,
      description: r.description,
      periodStart: r.periodStart.toISOString(),
      periodEnd: r.periodEnd.toISOString(),
      items: r.items,
      total: Number(r.total),
      currency: (r.sellContract.billCurrency ?? 'USD').toUpperCase(),
      receiptUrl: r.receiptUrl,
      status: rung,
      submittedAt: r.submittedAt?.toISOString() ?? null,
      approvedAt: r.approvedAt?.toISOString() ?? null,
      rejectedReason: r.rejectedReason,
      createdAt: r.createdAt.toISOString(),
      own: consultant || r.companyId === readerId,
      chain: view
        ? {
            state: view.state, line: view.line, upToCents: view.upToCents, notBillableSays: view.notBillableSays,
            // Where the firm's turn has come and this reader may not decide it.
            decidedBy: view.upToCents != null ? decidedBy : null,
          }
        : null,
    }))
    .filter((e) => billable == null || billable === '' || e.billable === (billable === 'true'))
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0))

  // Summed in whole currency, the unit `Expense.total` is kept in, over
  // every row the reader may see — not only the page it was handed.
  const summary: Record<string, { count: number; total: number }> = {}
  let grand = 0, billableTotal = 0, internalTotal = 0, billableCount = 0, internalCount = 0
  const currencies = new Set(shaped.map((e) => e.currency))
  for (const e of shaped) {
    summary[e.status] ??= { count: 0, total: 0 }
    summary[e.status].count++
    summary[e.status].total += e.total
    grand += e.total
    if (e.billable) { billableTotal += e.total; billableCount++ } else { internalTotal += e.total; internalCount++ }
  }
  // Rupees and dollars are never added, and a total over part of a book is not a total.
  const totalsSay =
    truncated ? `More than ${CEILING.toLocaleString('en-US')} expenses match. Narrow the list by status to read its totals.`
    : currencies.size > 1 ? 'These expenses are in more than one currency, so they are not added together.'
    : null
  const round = (n: number) => Math.round(n * 100) / 100

  return NextResponse.json({
    data: {
      expenses: shaped.slice(0, limit),
      summary: totalsSay ? null : summary,
      totals: totalsSay
        ? null
        : {
            grand: round(grand),
            billable: round(billableTotal),
            billableCount,
            internal: round(internalTotal),
            internalCount,
            currency: [...currencies][0] ?? 'USD',
          },
      totalsSay,
      // Whose book this is, in the shape every other money route already
      // returns it, so the page frames itself from the same block that
      // decided the rows.
      reading: reading
        ? { company: reading.companyName, inASeat: reading.seated, says: reading.says }
        : null,
    },
  })
}

/**
 * The bills each expense is on at the reader's own rung: lines the reader
 * issued, and lines issued to it. Scoped in the query, so a bill between
 * two firms below the reader is never read at all.
 */
async function billsAtRung(readerId: string, expenseIds: string[]): Promise<Map<string, ExpenseBillLine[]>> {
  const out = new Map<string, ExpenseBillLine[]>()
  if (!readerId || expenseIds.length === 0) return out
  const lines = await prisma.invoiceLine.findMany({
    where: {
      expenseId: { in: expenseIds },
      sellContract: { OR: [{ companyId: readerId }, { clientCompanyId: readerId }] },
      invoice: { status: { notIn: ['VOID', 'CANCELLED'] } },
    },
    select: {
      expenseId: true,
      invoice: { select: { number: true, status: true } },
      sellContract: { select: { companyId: true, clientCompanyId: true, clientCompany: { select: { name: true } } } },
    },
  })
  for (const l of lines) {
    if (!l.expenseId || !l.sellContract) continue
    const list = out.get(l.expenseId) ?? []
    list.push({
      sellerId: l.sellContract.companyId, payerId: l.sellContract.clientCompanyId,
      payerName: l.sellContract.clientCompany.name, number: l.invoice.number, status: l.invoice.status,
    })
    out.set(l.expenseId, list)
  }
  return out
}

/**
 * POST /api/expenses
 *
 * Create a new expense report. Two doors, one rule each:
 *
 * - **The worker's own** (2026-10-20): a worker files their own expense,
 *   on their own placement, in their own name, on the rung their employer
 *   holds (`mayFileOwnExpense` in lib/money/own-expense). It lands
 *   SUBMITTED, waiting on the employer's approval. Nobody files one in
 *   their name through this door.
 * - **The firm's**: a seat that reads invoices raises an expense on one of
 *   its own placements, for the person on that placement, from their
 *   receipt. It lands as a DRAFT the firm submits.
 *
 * Amount auto-calculated from items: sum(quantity × unitPrice).
 *
 * Whether the firm above is billed for it (`billable`) is the agreement's
 * on the line (`billableOnFiling` in lib/money/own-expense). A worker's
 * filing never reads a flag from the body; the firm's door reads the
 * firm's own where it sends one, and the agreement where it does not. A
 * silent agreement stores false and says the employer decides.
 *
 * LEGACY_RULES.md §4.4: "Amount auto-calculated as sum(unit_price × quantity)."
 */
export async function POST(request: NextRequest) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error

  const body = await request.json().catch(() => ({}))
  const {
    sellContractId,
    personId,
    category,
    billable,
    description,
    periodStart,
    periodEnd,
    items,
    receiptUrl,
  } = body ?? {}

  // ── The worker's own door ───────────────────────────────────────────
  //
  // Read first, because a worker holds no seat that reads invoices and the
  // firm's door would refuse them for it. A line that names the caller is
  // the caller's own placement, whatever else their seat holds.
  const line = typeof sellContractId === 'string' && sellContractId
    ? await prisma.sellContract.findUnique({
        where: { id: sellContractId },
        select: { ...LEG_SELECT, personId: true, state: true },
      })
    : null
  const deskHolds = caller.company ? (await writingDesk(caller, request)) : null
  const firmMay = Boolean(deskHolds && hasPermission(deskHolds.permissions, 'invoices.read'))
  const ownLine = Boolean(line && line.personId === caller.person.id)

  if (ownLine || (!firmMay && isConsultantSeat(caller))) {
    const rungs = line
      ? await prisma.sellContract.findMany({
          where: { personId: line.personId },
          select: { id: true, personId: true, companyId: true, clientCompanyId: true, state: true, company: { select: { name: true } } },
        })
      : []
    const asRung = (r: { id: string; personId: string; companyId: string; clientCompanyId: string; state: string; company: { name: string } }) => ({
      id: r.id, personId: r.personId, companyId: r.companyId, clientCompanyId: r.clientCompanyId, state: r.state, companyName: r.company.name,
    })
    const verdict = mayFileOwnExpense({
      callerPersonId: caller.person.id,
      askedPersonId: typeof personId === 'string' ? personId : null,
      line: line ? asRung(line) : null,
      rungs: rungs.map(asRung),
    })
    if (!verdict.ok) {
      return NextResponse.json({ error: { code: verdict.code, message: verdict.says } }, { status: verdict.status })
    }
    // Her own placement, recorded and not started: nothing is spent on it
    // yet (D-007 row 5, decision 151). The same sentence as the firm's door.
    if (line!.state === 'DRAFT') {
      const says = expenseOnDraftRefusal(line!.state, null)!
      await recordRefusal([{ personId: caller.person.id }], {
        actorPersonId: caller.person.id,
        actorCompanyId: caller.company?.id,
        action: 'CONTRACT_VIEW',
        reason: `Refused: filing an expense on a placement that has not started. ${says}`,
      })
      return NextResponse.json({ error: { code: 'NOT_STARTED', message: says, field: 'sellContractId' } }, { status: 409 })
    }
    const invalid = refusedFields({ sellContractId, personId: caller.person.id, category, description, periodStart, periodEnd, items })
    if (invalid) return invalid
    // Whether the firm above is billed: the agreement on this line says,
    // or nobody has yet. The worker's own `billable`, if the body carries
    // one, is never read (founder, 2026-10-19).
    const decided = billableOnFiling({ category: String(category).toUpperCase(), leg: legOf(line!) })

    // ── A one-person firm is never asked to approve its own expense ──
    //
    // Where every seat at the employer that may approve an expense is the
    // worker's own (Colleen Byrne at Byrne Critical Care LLC), the
    // approval would be her paying herself back on her own word. So her
    // filing stands as the firm's approval, written now and said why, and
    // it goes straight to the firm above her (lib/money/own-firm-expense),
    // the way her week does (lib/money/own-firm-acceptance).
    const alone = await firmApprovesOnlyFor(line!.companyId, caller.person.id)
    let ownFirm: { waitingOn: string | null; says: string } | null = null
    if (alone) {
      const kind = String(category).toUpperCase()
      const legs = await legsOver(line!.id)
      const chain = acceptanceChain({ category: kind, billable: decided.billable }, legs)
      const waitingOn = chain.steps[0]?.name ?? null
      const bottom = legs[legs.length - 1] ?? legOf(line!)
      ownFirm = {
        waitingOn,
        says: filedAtOwnFirmSays({
          waitingOn,
          whyOwnCost: waitingOn ? null : ownCostSays({ payerName: bottom.payerName, agreementSaid: decided.from === 'AGREEMENT', kind }),
        }),
      }
    }

    const filedAt = new Date()
    const expense = await prisma.expense.create({
      data: {
        // The firm whose contract bills it: the worker's employer, which
        // approves it before any firm above accepts it.
        companyId: line!.companyId,
        sellContractId: line!.id,
        personId: caller.person.id,
        category: String(category).toUpperCase(),
        billable: decided.billable,
        description,
        periodStart: new Date(periodStart),
        periodEnd: new Date(periodEnd),
        items,
        total: totalOf(items),
        // In the pay currency of the line that pays the worker (lib/expense-currency).
        currency: await expenseCurrencyFor(line!.id, prisma),
        receiptUrl: receiptUrl ?? null,
        // Filed by the person who spent it: that is the submission. At a
        // firm that is hers alone it is the approval too, by nobody.
        status: ownFirm ? 'APPROVED' : 'SUBMITTED',
        submittedAt: filedAt,
        ...(ownFirm ? { approvedAt: filedAt, approvedById: null } : {}),
      },
    })
    if (ownFirm) {
      await prisma.automationLog.create({
        data: {
          companyId: line!.companyId,
          action: 'EXPENSE_APPROVED',
          summary: `${caller.person.name}’s expense approved for ${line!.company.name} on filing`,
          reason: standsAsApprovalSays({ firmName: line!.company.name, personName: caller.person.name, waitingOn: ownFirm.waitingOn }),
          payload: { expenseIds: [expense.id], actor: caller.person.id, standsAsApproval: true },
          // Taken back as any approval is, while nobody above has accepted it.
          reversible: true,
        },
      })
    }
    return NextResponse.json(
      {
        data: {
          expense: { id: expense.id, status: expense.status, total: Number(expense.total), billable: expense.billable },
          billable: { decidedBy: decided.from, says: decided.says },
          message: ownFirm
            ? ownFirm.says
            : `Filed. ${line!.company.name} approves it before it is paid back to you. ${decided.says}`,
          ...(ownFirm ? { waitingOn: ownFirm.waitingOn } : {}),
        },
      },
      { status: 201 }
    )
  }

  // ── The firm's door ─────────────────────────────────────────────────
  if (!caller.company) {
    return NextResponse.json(
      { error: { code: 'NO_COMPANY', message: 'An expense is raised by a company' } },
      { status: 403 }
    )
  }

  // The book the write lands in, and the role it is judged by: the
  // client's under a seat, the caller's own otherwise or with
  // `?books=own`. It was always the caller's own, under the caller's own
  // role, whatever book the screen was showing.
  const desk = deskHolds!
  if (!firmMay) {
    return NextResponse.json(
      {
        error: {
          code: 'FORBIDDEN',
          message: desk.seat
            ? seatedRefusal(desk.seat, 'Raising an expense')
            : refusalFor(caller, {
                doing: 'Raising an expense',
                needs: 'invoices.read',
              }),
        },
      },
      { status: 403 }
    )
  }

  const invalid = refusedFields({ sellContractId, personId, category, description, periodStart, periodEnd, items })
  if (invalid) return invalid

  // The sell contract must be the desk's own: an expense is raised by the
  // firm whose contract bills it.
  const sellContract = await prisma.sellContract.findFirst({
    where: {
      id: sellContractId,
      companyId: desk.companyId,
    },
  })

  if (!sellContract) {
    return NextResponse.json(
      {
        error: {
          code: 'NOT_FOUND',
          message: desk.seat
            // A client bills nobody, so its book holds no contract an
            // expense could ride on — refused in words rather than as a
            // missing contract.
            ? `An expense is raised by the supplier whose contract bills it, and ` +
              `${desk.companyName}'s book holds no such contract. Raise your own firm's ` +
              `expense from your own books.`
            : 'Sell contract not found or does not belong to your company',
        },
      },
      { status: 404 }
    )
  }

  // The expense is the placement's person's: raised from their receipt,
  // in their name, and never in somebody else's on their line.
  if (personId !== sellContract.personId) {
    return NextResponse.json(
      {
        error: {
          code: 'NOT_THIS_PERSON',
          message: 'An expense on a placement is the expense of the person on it. Raise it on their own placement, in their name.',
          field: 'personId',
        },
      },
      { status: 422 }
    )
  }

  // A placement recorded and not started carries no expense (D-007 row 5,
  // decision 151): nothing is spent on a draft, and she may not have said
  // yes to it. Refused in a sentence, the refusal logged before it is sent.
  if (sellContract.state === 'DRAFT') {
    const person = await prisma.person.findUnique({ where: { id: sellContract.personId }, select: { name: true } })
    const says = expenseOnDraftRefusal(sellContract.state, person?.name ?? null)!
    await recordRefusal([{ personId: sellContract.personId }], {
      actorPersonId: caller.person.id,
      actorCompanyId: desk.companyId,
      action: 'CONTRACT_VIEW',
      reason: `Refused: raising an expense on a placement that has not started. ${says}`,
    })
    return NextResponse.json({ error: { code: 'NOT_STARTED', message: says, field: 'sellContractId' } }, { status: 409 })
  }

  // The firm's own record of whether it bills the expense, where it says.
  // Where it does not, the agreement on the line decides, and a silent
  // agreement stores false — never a default of true nobody chose.
  const decided = typeof billable === 'boolean'
    ? null
    : billableOnFiling({ category: String(category).toUpperCase(), leg: (await legsFor([sellContractId])).get(sellContractId)! })

  const expense = await prisma.expense.create({
    data: {
      companyId: desk.companyId,
      sellContractId,
      personId,
      category: category.toUpperCase(),
      billable: decided ? decided.billable : billable,
      description,
      periodStart: new Date(periodStart),
      periodEnd: new Date(periodEnd),
      items,
      total: totalOf(items),
      // In the pay currency of the line that pays the worker (lib/expense-currency).
      currency: await expenseCurrencyFor(sellContractId, prisma),
      receiptUrl: receiptUrl ?? null,
      status: 'DRAFT',
    },
  })

  return NextResponse.json(
    {
      data: {
        expense: { id: expense.id, status: expense.status, total: Number(expense.total), billable: expense.billable },
        billable: decided ? { decidedBy: decided.from, says: decided.says } : { decidedBy: 'FIRM', says: null },
      },
    },
    { status: 201 }
  )
}

/** The fields an expense needs, refused in a sentence where one is missing or wrong. */
function refusedFields(f: {
  sellContractId: unknown; personId: unknown; category: unknown; description: unknown
  periodStart: unknown; periodEnd: unknown; items: unknown
}): NextResponse | null {
  if (!f.sellContractId || !f.personId || !f.category || !f.description || !f.periodStart || !f.periodEnd) {
    return NextResponse.json(
      { error: { code: 'VALIDATION', message: 'Missing required fields: sellContractId, personId, category, description, periodStart, periodEnd' } },
      { status: 422 }
    )
  }
  if (!Array.isArray(f.items) || f.items.length === 0) {
    return NextResponse.json(
      { error: { code: 'VALIDATION', message: 'At least one expense item is required' } },
      { status: 422 }
    )
  }
  for (const item of f.items) {
    if (!item.description || typeof item.quantity !== 'number' || typeof item.unitPrice !== 'number') {
      return NextResponse.json(
        { error: { code: 'VALIDATION', message: 'Each item must have description, quantity (number), and unitPrice (number)' } },
        { status: 422 }
      )
    }
    if (item.quantity <= 0 || item.unitPrice < 0) {
      return NextResponse.json(
        { error: { code: 'VALIDATION', message: 'Item quantity must be positive and unitPrice must be non-negative' } },
        { status: 422 }
      )
    }
  }
  return null
}

/** sum(quantity × unitPrice), in whole currency: `Expense.total` is a Decimal. */
function totalOf(items: Array<{ quantity: number; unitPrice: number }>): number {
  return items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0)
}
