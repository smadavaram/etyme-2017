import { NextRequest, NextResponse } from 'next/server'
import { rateWordFor } from '@/lib/money/rate-words'
import { mayReadBillRate, billTrail, BILL_WITHHELD_SAYS } from '@/lib/money/pay-visibility'
import { writeBillTrail } from '@/lib/money/pay-trail'
import { getCallerContext } from '@/lib/api-context'
import { prisma } from '@/lib/db'
import { Prisma } from '@prisma/client'
import { payerScope, seatedDesk } from '@/lib/resolve-client-company'
import { firmWeeksWhere } from '@/lib/money/weeks-read'
import { endClientFilter } from '@/lib/resolve-end-client'
import { payerRung } from '@/lib/chain-top'
import { isConsultantSeat } from '@/lib/seat'
import { isDeskless } from '@/lib/nav-table'
import { noDeskYet } from '@/lib/no-desk'
import { ownWeeksOnly, whoseWeeks, colleaguesWeeksRefused, ownWeeksSays } from './own-weeks'
import { TIMESHEETS_NOT_AT_A_COMPANY } from '@/app/api/people/not-at-a-company'
import { nameIfKnown } from '@/app/api/submissions/name-if-known'
import { reportError } from '@/lib/alerts'
import { recordAccess, recordRefusal } from '@/lib/access-log'
import { mayEnter, mayApprove, approvingOwnHours, NO_SELF_ACCEPTANCE } from '@/lib/timesheet-authority'
import { mayFile, rungVerdict } from './filing'
import { weekFlag, flaggedFirst, flagAsksReason } from '@/lib/timesheet-flag'
import { weekTurn, weekTurns, ladderAbove } from './ladder'
import { firmsAcceptingOnlyFor, withoutOwnFirmAcceptance } from '@/lib/money/own-firm-acceptance'
import { topDown } from './chain-turn'
import { approvalWordsReadLog } from './approval-by-email'
import { approvalWordsFor, readWeekChains, recordedContactsFor } from '@/lib/week-approval'
import { rungsToFile, openWeeks } from '@/lib/consultant-portfolio'
import { filingLabels } from '@/lib/consultant-portfolio/filing-labels'
import { maySign, type Sheet } from '@/lib/timesheet-signatures'
import { weekActOf } from '@/lib/notify/week-words'
import {
  lineFor, splitWeeks, weeksAwaitingDecision, saysAwaiting, treatmentSays,
  type Decision, type Treatment, type OvertimePolicy,
} from '@/lib/overtime'
import type { Carried } from '@/lib/money/client-overtime'
import { clientDecidedFor, clientDecidedSentence } from './client-decided'
import { topLegsOver } from '@/lib/money/client-overtime-read'
import { acceptedWorth, acceptedRowSays, type WeekWorth } from './accepted-worth'
import { emptyWhy, firmFilingSays, clientApprovalSays, clientApprovalLink, CONTACTS_HREF, CANDIDATES_HREF, lineStarted, type EmptyWhy, type EmptyPerson, type NoApproverAt } from './empty-why'
import { hasPermission, desksHolding } from '@/lib/permissions'
import { seatedWhoMay, notYourButton } from '@/lib/refusal-words'
import { seatedRoles } from '@/app/api/contracts/[id]/activate/gate'
import { getNavForKind } from '@/lib/nav-table'
import { weekDueFor } from '@/lib/days-off'
import { ADDS_CONSULTANTS } from '@/lib/consultant-portfolio/who-adds'

/**
 * GET /api/timesheets
 *
 * Timesheets live on the sell side — they track billable hours
 * against a SellContract.
 *
 * ── Whose rate is on the row ─────────────────────────────────────────
 *
 * Three seats read this list and they are owed three different numbers.
 *
 * A vendor is owed what it bills. That is the rate on its own contract
 * and there is nothing to work out.
 *
 * A client is owed what it pays. In a chain the hours hang off the
 * bottom rung — the leg where the employer is — so reading the rate off
 * the timesheet's own contract printed Tecwyn's $118 on Northbend's screen
 * beside the $145 Northbend is billed, and the difference is the prime's
 * entire margin. The rows stay, because a client signs the hours of
 * people it never contracted with; the rate is walked up the chain to
 * the contract the client actually pays.
 *
 * A consultant is owed their own pay rate and never the bill rate. This
 * page is not in their nav and their session opens it anyway, and it
 * handed them the markup taken out of their own week.
 *
 * Where the paper cannot say, the rate is null and the row says why. A
 * plausible wrong rate on a timesheet is worse than a blank.
 */
export async function GET(request: NextRequest) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error

  const url = request.nextUrl
  const status = url.searchParams.get('status')
  const sellContractId = url.searchParams.get('sellContractId')
  const page = Math.max(1, parseInt(url.searchParams.get('page') ?? '1', 10))
  const limit = Math.min(50, Math.max(1, parseInt(url.searchParams.get('limit') ?? '20', 10)))

  const onBench = isConsultantSeat(caller)

  // Resolve the desk before anything is scoped or gated.
  //
  // A seated coordinator is reading the client's weeks, not its own
  // firm's: the office employs nobody on the site, so `payerScope` on
  // its own company returned nothing and the page read as "no hours
  // have been filed" on a program with fourteen people on it.
  const desk = onBench ? null : await seatedDesk(caller)
  const acting = desk?.acting ?? caller
  const asClient = !onBench && (desk?.seat != null || caller.company?.kind === 'CLIENT')
  // The company whose site these hours were worked at, when this reader
  // is on the buying side of them.
  const buyerCompanyId = desk?.companyId ?? caller.company?.id ?? null

  // Which rows. A client signs the hours of everybody on its sites,
  // whoever employs them, so the rows are the end-client's — and only
  // the rows. What each one costs is settled below, at the rung this
  // client pays, never at the rung underneath it.
  const scope = asClient && buyerCompanyId ? endClientFilter(buyerCompanyId) : payerScope(caller)
  if (!scope) {
    return NextResponse.json(
      { error: { code: 'FORBIDDEN', message: TIMESHEETS_NOT_AT_A_COMPANY } },
      { status: 403 }
    )
  }

  // ── A seat with no desk reads only its own weeks ───────────────────
  //
  // Sign-up walk, round three. A colleague who joins on the domain sits
  // as Member, and Member holds no permission at all: the menu shows a
  // desk-less seat its own pages and what is addressed to it and none of
  // the firm's — Timesheets among them (`isDeskless` in lib/nav-table,
  // the rule the sidebar draws by). This route asked nothing, so the
  // firm's weeks the menu withheld opened by URL.
  //
  // The gate is the menu's rule, not a permission: every desk the
  // Timesheets link is shown to still reads it. A desk-less seat who is
  // also somebody the work is about reads their own weeks and nobody
  // else's, because their hours are theirs whatever their seat holds.
  // One with no weeks of their own is refused in a sentence, and the
  // refusal is a refused read of every person the list would have shown,
  // so each is an AccessLog row, `allowed: false`, before the 403.
  const deskless = !onBench && !desk?.seat && isDeskless(caller.permissions)

  // ── A seat with no timesheet desk reads only its own weeks ─────────
  //
  // Karthik Menon, Tellisford's own W2, holds the two reads every delivery
  // engineer holds and no desk that administers anybody. The firm scope
  // above handed him every colleague's week and `personId=` was ignored.
  // A seat holding none of the desks that act on a week (`./own-weeks`)
  // reads the weeks that name its holder; asking for a colleague's by
  // `personId=` is refused by name, and the refusal is logged.
  const ownOnly = deskless || (!onBench && !desk?.seat && ownWeeksOnly(caller.permissions))
  const whose = whoseWeeks({
    ownOnly,
    callerPersonId: caller.person.id,
    askedPersonId: url.searchParams.get('personId'),
  })
  if (!whose.ok) {
    // Named only where the reader's company already knows the person
    // (round five, problem 8): an id typed at Tellisford for a Tecwyn
    // worker is refused as "That timesheet", never by her name.
    const named = await nameIfKnown(whose.refusedPersonId, caller.company?.id ?? null)
    const says = colleaguesWeeksRefused(named.name, caller.company?.name ?? null)
    if (named.exists) {
      await recordRefusal([whose.refusedPersonId], {
        actorPersonId: caller.person.id,
        actorCompanyId: caller.company?.id ?? undefined,
        action: 'TIMESHEET_VIEW',
        allowed: false,
        reason: `Timesheets refused: ${says}`,
      })
    }
    return NextResponse.json({ error: { code: 'FORBIDDEN', message: says } }, { status: 403 })
  }

  let rowScope: Record<string, unknown> = scope
  if (deskless) {
    const own = { AND: [scope, { personId: caller.person.id }] }
    const hasOwn = await prisma.sellContract.count({ where: own })
    if (hasOwn === 0) {
      // Names no desk: every desk reads this page, so what is missing is a
      // desk of any kind, and no permission key is handed to a person.
      const says = noDeskYet('Timesheets', caller.company?.name ?? null)
      const would = await prisma.timesheet.findMany({
        where: { sellContract: scope },
        select: { personId: true },
        distinct: ['personId'],
      })
      await recordRefusal(would.map((t) => t.personId), {
        actorPersonId: caller.person.id,
        actorCompanyId: caller.company?.id ?? undefined,
        action: 'TIMESHEET_VIEW',
        allowed: false,
        reason: `Timesheets refused: ${says}`,
      })
      return NextResponse.json({ error: { code: 'FORBIDDEN', message: says } }, { status: 403 })
    }
    rowScope = own
  } else if (ownOnly) {
    // A worker's seat with nothing of their own filed reads an empty
    // list, not a refusal: the menu offers them Timesheets for their own.
    rowScope = { AND: [scope, { personId: caller.person.id }] }
  }

  // A firm that sells (a supplier, an integrator, an MSP) reads every week
  // its own sell lines bill, wherever in the chain it was filed (money's
  // `firmWeeksWhere`): the founder's tester, 2026-11-08, found no row on
  // Computer Systems' Timesheets for Helena Marsh's weeks, filed on
  // Tecwyn's line below it and billed by Computer Systems. Rates on a
  // line the firm is not party to stay withheld (`mayReadBillRate`).
  const firmWide = !asClient && !onBench && !deskless && !ownOnly && !!caller.company && caller.company.kind !== 'CLIENT'
  const where: any = firmWide
    ? { OR: [{ sellContract: rowScope }, await firmWeeksWhere(caller.company!.id)] }
    : { sellContract: rowScope }
  if (whose.personId) where.personId = whose.personId
  if (status) where.status = status.toUpperCase()
  if (sellContractId) where.sellContractId = sellContractId
  // One week, by id — the dashboard's "Look" names the week it means,
  // and a list cut at fifty rows may not hold it (`?id=`).
  const onlyId = url.searchParams.get('id')
  if (onlyId) where.id = onlyId

  // ── Flagged first, across the whole list ──────────────────────────
  //
  // The page says "Flagged entries are shown first" and the list was
  // ordered by date alone. A week's flag is read against its contract
  // (`weekFlag`), which the database cannot order by, so every matching
  // week is ranked on a few columns and the page is cut from that.
  const ranked = flaggedFirst(
    (
      await prisma.timesheet.findMany({
        where,
        select: {
          id: true, totalHours: true, periodStart: true, periodEnd: true, anomalyScore: true, anomalyReason: true,
          sellContract: { select: { endDate: true, requirement: { select: { hoursPerWeek: true } } } },
        },
      })
    ).map((t) => ({
      id: t.id,
      periodStart: t.periodStart,
      flag: weekFlag({
        hours: Number(t.totalHours),
        hoursPerWeek: t.sellContract.requirement?.hoursPerWeek ?? null,
        periodEnd: t.periodEnd,
        contractEnd: t.sellContract.endDate,
        anomalyScore: t.anomalyScore,
        anomalyReason: t.anomalyReason,
      }),
    }))
  )
  const pageIds = ranked.slice((page - 1) * limit, page * limit).map((r) => r.id)
  const flagOf = new Map(ranked.map((r) => [r.id, r.flag]))
  const total = ranked.length

  const timesheets = (
    await prisma.timesheet.findMany({
      where: { id: { in: pageIds } },
      include: {
        person: { select: { id: true, name: true } },
        sellContract: {
          select: {
            id: true,
            personId: true,
            companyId: true,
            clientCompanyId: true,
            endClientCompanyId: true,
            startDate: true,
            endDate: true,
            billRate: true,
            billCurrency: true,
            overtimeAfterHours: true,
            overtimeMultiplierBps: true,
            // The role's hours: the line a silent contract's week is
            // judged against while it waits to be signed (`lineFor`).
            requirement: { select: { hoursPerWeek: true } },
            // The employer, by name. A week is SUBMITTED until both
            // sides have signed, and a row that says "waiting on the
            // other party" is not a sentence anybody can act on.
            company: { select: { id: true, name: true } },
            clientCompany: { select: { id: true, name: true } },
            endClientCompany: { select: { id: true, name: true } },
            engagement: { select: { id: true, title: true } },
          },
        },
        // The list has to be able to say "this one has a question on it"
        // before anybody clicks Approve and is refused.
        // Which leg each answer is on and who gave it: below the top of a
        // chain the row reads the client's answer, not its own leg's.
        overtimeDecisions: {
          select: {
            sellContractId: true, weekOf: true, treatment: true, appliedBps: true, overtimeHours: true,
            accrualBps: true, afterHours: true, decidedByCompanyId: true,
          },
        },
      },
    })
  ).sort((a, b) => pageIds.indexOf(a.id) - pageIds.indexOf(b.id))

  const priced = await priceFor(caller, timesheets, { asClient, onBench, buyerCompanyId })

  // Every live signature on the page's weeks, in one read: the payer on
  // each row's line decides the hours the row reads and is valued on
  // (`acceptedWorth`, money's reading of a signature). Only the payer's
  // own signature is read for a row; the others never reach the screen.
  const signedOn = new Map<string, { companyId: string; role: string; hours: unknown; coversFrom: Date | null; coversTo: Date | null; note: string | null }[]>()
  if (timesheets.length > 0) {
    for (const a of await prisma.workAssertion.findMany({
      where: { timesheetId: { in: timesheets.map((t) => t.id) }, state: 'LIVE' },
      select: { timesheetId: true, companyId: true, role: true, hours: true, coversFrom: true, coversTo: true, note: true },
    })) {
      const list = signedOn.get(a.timesheetId) ?? []
      list.push(a)
      signedOn.set(a.timesheetId, list)
    }
  }

  // Who this reader is, for the purpose of "may you approve this week".
  // Under a seat that is the client's company holding the client's
  // permissions — which is precisely what the seat is — and the person
  // is still the real person at the office, because nobody approves
  // their own hours and that is answered against a person.
  const actor = {
    personId: caller.person.id,
    companyId: asClient && buyerCompanyId ? buyerCompanyId : caller.company?.id,
    permissions: acting.permissions,
    // Only for the refusal: which desks sign hours depends on the kind
    // of firm, and under a seat the desk is the client's.
    companyKind: asClient ? 'CLIENT' : caller.company?.kind ?? null,
    companyName: desk?.companyName ?? caller.company?.name ?? null,
    publicSeat: caller.publicSeat ?? false,
  }

  const filingFor = await ownFiling(caller.person.id)

  // Whose turn it is on each chain week, for this reader — the approve
  // route's own question (`./chain-turn`), so the list never offers a
  // firm a button before the week has reached it, and offers the firm in
  // the middle the one it now has. A week with one firm on each side
  // needs no walk.
  const turnFirm = asClient && buyerCompanyId ? buyerCompanyId : caller.company?.id ?? null
  const turns = new Map<string, Awaited<ReturnType<typeof weekTurn>>['turn']>()
  if (turnFirm && !onBench) {
    await Promise.all(
      timesheets
        .filter((t) => t.status === 'SUBMITTED')
        .filter((t) => t.sellContract.companyId !== (t.sellContract.endClientCompanyId ?? t.sellContract.clientCompanyId))
        .map(async (t) => turns.set(t.id, (await weekTurn(t, turnFirm)).turn))
    )
  }

  // ── Where the reader's own week stands ───────────────────────────────
  //
  // The third walk, 2026-10-26: Colleen Byrne, a one-person firm, read her
  // week of Oct 4–10 as "SUBMITTED · Nobody approves their own hours." and
  // nothing else, while the week's own page said Harlow Health had signed
  // and Ask Etyme said it waited on Halcyon Talent. The reader signs
  // nothing on her own week, so the row tells her what the week is
  // waiting on, the way a client's row does: who signed at the top, and
  // the next firm by name. A firm that accepts only for the worker herself
  // is never the one waited on — the signature above stands in for it
  // (`firmsAcceptingOnlyFor`, the approve route's own rule).
  const ownWeeks = timesheets.filter(
    (t) => t.status === 'SUBMITTED' && t.sellContract.personId === caller.person.id
  )
  const ownState = new Map<string, { topSigned: boolean; waitingOn: string | null }>()
  if (ownWeeks.length > 0) {
    const reads = await weekTurns(ownWeeks, ownWeeks[0].sellContract.companyId)
    const soleFirms = await firmsAcceptingOnlyFor(
      caller.person.id,
      [...new Set(ownWeeks.map((t) => t.sellContract.companyId))]
    )
    for (const t of ownWeeks) {
      const read = reads.get(t.id)
      if (!read) continue
      const unsigned = withoutOwnFirmAcceptance(read.unsigned, soleFirms)
      ownState.set(t.id, {
        topSigned: !read.unsigned.some((u) => u.role === 'CLIENT_APPROVAL'),
        waitingOn: unsigned[0]?.name ?? null,
      })
    }
  }

  // ── Below the top of a chain, the client decided the overtime ───────
  //
  // The founder, 2026-10-19 (CLAUDE.md, "Four decisions…", item 3): which
  // hours of a week are overtime is the client's decision when it signed,
  // carried down; a rung's own answer prices nothing. So a firm below the
  // top — the one in the middle, or the employer — is never offered the
  // question on its row. It reads the client's decision as a fact, priced
  // at the multiplier on the line it reads (`lib/money/client-overtime`),
  // the same rule its invoice is matched on. The client, the worker and a
  // direct placement read as before.
  const belowTop = new Map<string, { carried: Carried; clientName: string }>()
  if (!asClient && !onBench && turnFirm) {
    const chained = timesheets.filter(
      (t) => t.sellContract.companyId !== (t.sellContract.endClientCompanyId ?? t.sellContract.clientCompanyId)
    )
    if (chained.length > 0) {
      const tops = await topLegsOver(chained.map((t) => t.sellContractId))
      const clientIds = [...new Set([...tops.values()].map((x) => x?.clientCompanyId).filter((x): x is string => !!x))]
      const clientNames = new Map(
        (await prisma.company.findMany({ where: { id: { in: clientIds } }, select: { id: true, name: true } }))
          .map((c) => [c.id, c.name])
      )
      for (const t of chained) {
        const top = tops.get(t.sellContractId) ?? null
        if (top && top.clientCompanyId === turnFirm) continue
        belowTop.set(t.id, {
          // The line this reader's row is priced on is the one the hours
          // are filed against (`priceFor`), so that is the pair.
          carried: clientDecidedFor({
            rows: t.overtimeDecisions,
            top,
            pairLineId: t.sellContractId,
            pairMultiplierBps: priced.get(t.id)?.multiplierBps,
            personName: t.person.name,
          }),
          clientName: (top?.clientCompanyId && clientNames.get(top.clientCompanyId)) || 'The client',
        })
      }
    }
  }

  // ── Who approved, where the client approved by email ──────────────
  //
  // A week the client's approver signed from a link, or that a firm
  // attached the client's approval email to, says so in the same words on
  // every screen — "Approved by email: Marcus Oyelaran, Sep 2 — evidence
  // attached" — and never that the client signed in Etyme. Only a reader
  // on a contract the approval applies to is told, and every such read is
  // logged, refusals included (`approvalWordsReadLog`).
  const approvedBy = await approvalSentences(
    { personId: caller.person.id, companyId: onBench ? caller.company?.id ?? null : actor.companyId ?? null },
    timesheets
  )

  // ── Filed, and the client's approval not on it yet ────────────────
  //
  // Fix list E1, item 2. For a firm below the client, a week that waits on
  // the client is not waiting on this reader, and nothing said so in a
  // count. The same reading as the reader's own week above: the client's
  // signature is still among the missing (`weekTurns`).
  const clientUnsigned = new Set<string>()
  if (!asClient && !onBench && turnFirm) {
    const filed = timesheets.filter((t) => t.status === 'SUBMITTED')
    if (filed.length > 0) {
      const reads = await weekTurns(filed, turnFirm)
      for (const t of filed) {
        if (reads.get(t.id)?.unsigned.some((u) => u.role === 'CLIENT_APPROVAL')) clientUnsigned.add(t.id)
      }
    }
  }
  const attachWho = clientUnsigned.size > 0 && !hasPermission(acting.permissions, 'timesheets.approve') && caller.company
    ? notYourButton(
        'attaching the client’s approval',
        seatedWhoMay(desksHolding('timesheets.approve', caller.company.kind), (await seatedRoles(caller.company.id)) ?? [])
      )
    : null
  // A client not on Etyme with nobody there recorded who approves hours:
  // the week page refuses the attach until somebody is, so the panel says
  // that first step before the link to the week (`clientApprovalSays`).
  const noApprover = clientUnsigned.size > 0 && caller.company
    ? await clientsWithNoApprover(caller, [...clientUnsigned])
    : []

  // ── Why the list is empty, where nothing narrowed it ──────────────
  //
  // Fix list E1, item 1: "No timesheets yet." whatever the cause. Read
  // only where the reader sees a book (not their own weeks alone) and
  // asked for no tab, week, line or person: otherwise the list is empty
  // because of the question, and says that instead (`./empty-why`).
  const empty =
    total === 0 && !status && !sellContractId && !onlyId && !whose.personId && !onBench && !ownOnly && !deskless
      ? await whyEmpty(caller, {
          rowScope, asClient, seatedFor: desk?.seat ? desk.companyName ?? null : null, seated: !!desk?.seat,
        })
      : null

  return NextResponse.json({
    data: {
      timesheets: timesheets.map((t) => {
        const seen = priced.get(t.id)!
        const byEmail = approvedBy.get(t.id) ?? null
        const parties = {
          personId: t.sellContract.personId,
          vendorCompanyId: t.sellContract.companyId,
          clientCompanyId: t.sellContract.clientCompanyId,
          endClientCompanyId: t.sellContract.endClientCompanyId,
        }
        // The same two checks the approve route makes, in the same
        // order, so the screen never offers a button the server will
        // refuse. A consultant opening their own week is the case this
        // was drawn for: the hours are theirs and the decision is not.
        const own = approvingOwnHours(actor, parties)
        const entitled = own
          ? { ok: false, reason: NO_SELF_ACCEPTANCE }
          : mayApprove(actor, parties)
        const enter = mayEnter(actor, parties)

        // ── Which signature is still missing, and whose ─────────────
        //
        // A week carries two: the client approving that the work
        // happened, and the employer accepting what it will pay for. It
        // stays SUBMITTED until both are in — by design — and nothing on
        // the screen said so. A client that had signed on Monday opened
        // the list on Tuesday, read SUBMITTED, was offered the tick
        // again, was counted in "3 need review", pressed it and got
        // "Already approved." in a red toast. The status model is right;
        // the row was not saying what it knew.
        const employerId = t.sellContract.companyId
        const clientId = t.sellContract.endClientCompanyId ?? t.sellContract.clientCompanyId
        const isClientSide = actor.companyId === clientId
        const isEmployerSide = actor.companyId === employerId
        const sheet: Sheet = {
          totalHours: Number(t.totalHours),
          clientApproved: t.clientApprovedAt
            ? { at: t.clientApprovedAt, byId: t.clientApprovedById! }
            : null,
          employerAccepted: t.employerAcceptedAt
            ? { at: t.employerAcceptedAt, byId: t.employerAcceptedById! }
            : null,
          acceptedHours: t.acceptedHours ? Number(t.acceptedHours) : null,
          acceptedNote: t.acceptedNote,
          direct: employerId === clientId,
        }
        // The same choice the approve route makes, so the screen and the
        // server cannot disagree about which signature this press is.
        const asParty = isClientSide ? 'CLIENT' : 'EMPLOYER'
        const turn = turns.get(t.id)
        // In a chain the turn decides, not the two-party rule: a firm in
        // the middle has no column to sign and an employer waits its turn.
        const signable = turn
          ? { ok: turn.ok, reason: turn.ok ? 'Your turn.' : turn.says }
          : maySign(asParty, sheet, isClientSide, isEmployerSide)
        // Who the row says it is waiting on. For a client, the firm it pays
        // — the next rung down — and never the employer below it: in a
        // chain the employer is the prime's sub-vendor, and a sub-vendor's
        // name is the prime's to keep (CLAUDE.md, 2026-09-17). The row read
        // "waiting on Tecwyn" to Northbend, whose agreement with Computer
        // Systems discloses nobody.
        const otherParty = isClientSide
          ? asClient
            ? seen.payee?.name ?? 'your supplier'
            : t.sellContract.company?.name ?? 'the supplier'
          : seen.clientCompany.name
        const mine = isClientSide ? sheet.clientApproved : isEmployerSide ? sheet.employerAccepted : null
        // A tick this side has already given is not offered again, and
        // the row says who it is now waiting on in their own name.
        const approve =
          turn && entitled.ok
            ? turn.ok
              ? { ok: true, reason: turn.signer.role === 'PASS_THROUGH' ? 'Accepting what you pay, in your turn.' : entitled.reason }
              : { ok: false, reason: turn.says }
            : entitled.ok && !signable.ok && mine
              ? { ok: false, reason: waitingSentence(isClientSide, otherParty) }
              : entitled
        const ownWeek = ownState.get(t.id) ?? null
        const signature = {
          youSigned: mine != null,
          youSignedAt: mine?.at.toISOString() ?? null,
          waitingOnYou: entitled.ok && signable.ok && t.status === 'SUBMITTED',
          waitingOn: mine != null && t.status === 'SUBMITTED' ? otherParty : ownWeek?.waitingOn ?? null,
          // On the reader's own week: whether the top of the chain has
          // signed it, so the row reads "Signed · waiting on Halcyon Talent".
          signedAtTop: ownWeek?.topSigned ?? false,
          says:
            mine == null
              ? null
              : isClientSide && byEmail
                // The client did not sign in Etyme, so the row does not say
                // "You approved". It says who did, and how.
                ? t.status === 'SUBMITTED'
                  ? `${byEmail}. Waiting on ${otherParty} to accept what it pays.`
                  : `${byEmail}. The supplier has accepted it.`
                : t.status === 'SUBMITTED'
                  ? waitingSentence(isClientSide, otherParty)
                  : isClientSide
                    ? 'Approved, and the supplier has accepted it.'
                    : 'Accepted, and the client has approved it.',
        }

        // What the week is worth on the line this row is priced on, read
        // on the hours that line's payer accepted (walk 8): 38 of 40
        // accepted reads 38 and is valued on 38, cut overtime first.
        const { overtime, worth } = overtimeOf(t, seen, {
          role: t.sellContract.requirement,
          stillToSign: signature.waitingOnYou,
        }, belowTop.get(t.id) ?? null, signedOn.get(t.id) ?? [])
        const payersNote = worth.differs && seen.payer
          ? (signedOn.get(t.id) ?? []).find((a) => a.companyId === seen.payer!.id)?.note ?? null
          : null

        return {
          id: t.id,
          person: t.person,
          sellContract: {
            // A client reads the id of the line it pays and never the
            // line below it (decision 119).
            id: asClient ? seen.lineId ?? null : t.sellContract.id,
            // Whose paper this row is read against. For a client in a
            // chain that is its own contract, not its supplier's.
            clientCompany: seen.clientCompany,
            endClientCompany: t.sellContract.endClientCompany,
            engagement: seen.engagement,
          },
          rate: seen.rate,
          periodStart: t.periodStart.toISOString(),
          periodEnd: t.periodEnd.toISOString(),
          totalHours: Number(t.totalHours),
          status: t.status,
          anomalyScore: t.anomalyScore,
          anomalyReason: t.anomalyReason,
          // What is wrong with the week, in a sentence, or null. The
          // reason it is listed first.
          flag: flagOf.get(t.id) ?? null,
          // Whether pressing approve on a flagged week asks this reader
          // for the reason. Only the client is asked; a firm below it
          // accepts a week the client already signed with its reason
          // (`flagAsksReason`, the approve route's own rule).
          flagAsksReason: flagAsksReason({ belowTop: !isClientSide && !sheet.direct, clientSignedAt: t.clientApprovedAt }),
          approvedAt: t.approvedAt?.toISOString() ?? null,
          // "Approved by email: <name>, <day>", with "— evidence attached"
          // where it was. Null where the client signed in Etyme, or where
          // this reader is on no contract the approval applies to.
          approvedBy: byEmail,
          // The week's own page: its approvals, its evidence, and where
          // "Approve by email" is sent from.
          href: `/dashboard/weeks/${t.id}`,
          mayApprove: approve.ok,
          mayApproveWhyNot: approve.ok ? null : approve.reason,
          // Which act the button is: the firm that signs the work
          // approves the timesheet; every firm below it accepts what it
          // pays (`weekActOf`, the words Ask Etyme reads too).
          act: weekActOf({ signedAbove: !isClientSide }),
          maySubmit: enter.ok,
          signature,
          // The days inside the week, so it can be opened and read before
          // anybody signs a total. Hours are a fact the signer is owed.
          days: (t.days as Record<string, number>) ?? {},
          leaveDays: (t.leaveDays as Record<string, number>) ?? {},
          hoursPerWeek: t.sellContract.requirement?.hoursPerWeek ?? null,
          // Filed, and the client's approval is not on it yet: for a firm
          // below the client, the week waits on the client, not on it.
          waitsOnClient: clientUnsigned.has(t.id),
          overtime,
          // Where the payer on this row's line accepted a number other than
          // every hour filed: the hours the row reads, beside the hours
          // filed, and who accepted them and why. Null where it took them all.
          accepted: worth.differs && seen.payer
            ? {
                hours: worth.hours,
                filed: worth.filed,
                says: acceptedRowSays({
                  byReader: seen.payer.id === turnFirm,
                  payerName: seen.payer.name,
                  hours: worth.hours,
                  filed: worth.filed,
                  note: payersNote,
                  held: worth.cents == null && seen.rate.cents != null ? worth.says : null,
                }),
              }
            : null,
        }
      }),
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
      // Why nothing is listed, and the step that is missing; null where
      // something is listed or the reader narrowed the list (`./empty-why`).
      empty,
      // The weeks on this page that wait for the client's approval, said
      // once, and whether this seat attaches it from the week's page.
      clientApproval: {
        count: clientUnsigned.size,
        says: clientApprovalSays(clientUnsigned.size, {
          may: hasPermission(acting.permissions, 'timesheets.approve'),
          whoSays: attachWho,
        }, noApprover),
        // Contacts, where that person is added; only for a seat that may.
        link: clientApprovalLink(noApprover),
      },
      // ── Whether this reader files a week at all ─────────────────
      //
      // A button the route will refuse is a button that lies — the nav
      // rule, one layer down. "+ New" was hidden from a client and shown
      // to everybody else, so a program office seated at a client's desk
      // was offered it and refused on press: `mayEnter` admits the
      // person whose hours they are and the agency that employs them,
      // and an office that places nobody is neither.
      // Whose book was read. A program office at a client's desk is
      // reading the client's weeks, and the page heads itself the way
      // the client would head it (`lib/page-framing`).
      desk: {
        companyId: buyerCompanyId,
        companyName: desk?.companyName ?? caller.company?.name ?? null,
        seated: !!desk?.seat,
        says: desk?.seat
          ? `You are working in ${desk.companyName}'s program. These are the weeks worked at ${desk.companyName}'s sites, not ${caller.company?.name ?? 'your firm'}'s.`
          : null,
        // A seat that reads only its own weeks is told so, rather than
        // reading a desk's "hours your people worked" (round six, problem 4).
        ownOnly,
        ownSays: ownOnly ? ownWeeksSays(caller.company?.name ?? null) : null,
      },
      // ── Whether this reader files a week at all ─────────────────
      //
      // Only the worker files, and only on the rung the door will take:
      // their own contracts `rungsToFile` lists, with the weeks still
      // open on each and the weeks sent back to them, which they file
      // again over themselves. A firm is told who files, not offered a
      // form the door would refuse.
      filing: {
        may: filingFor.length > 0,
        rungs: filingFor,
        says:
          filingFor.length > 0
            ? null
            : !caller.company && !desk?.seat
              // Nobody's firm: no "Your firm accepts them" (round six, problem 11).
              ? TIMESHEETS_NOT_AT_A_COMPANY
              : asClient
              ? `Hours are filed by the person who worked them, from their own page. ` +
                `${desk?.companyName ?? caller.company?.name ?? 'This company'} buys the work and signs for it.`
              // Who does what, and no order: an employer may accept before
              // the client approves, and one payroll person may attach the
              // client's approval and accept the same week (founder,
              // 2026-11-14; fix list E1, item 3).
              : firmFilingSays(caller.company?.name ?? null),
      },
    },
  })
}

/** Whether this seat's own menu holds a page at this address (`getNavForKind`, the rule the sidebar draws by). */
function menuOpens(
  caller: NonNullable<Awaited<ReturnType<typeof getCallerContext>>['caller']>,
  path: string
): boolean {
  const kind = caller.company?.kind ?? null
  if (!kind) return false
  return getNavForKind(kind as any, false, { permissions: caller.permissions, plugins: caller.company?.pluginsOn ?? [] })
    .some((s) => s.items.some((i) => i.href.split('?')[0] === path))
}

/**
 * The clients of these weeks that are not on Etyme and at which nobody who
 * approves hours is recorded, read exactly as the week page's attach reads
 * them (`clientOfRecord` in lib/week-approval): unclaimed, and no address
 * recorded by the firm that listed it, the worker's own left out. Where
 * the reader may add a contact (Contacts on its menu), it is linked; where
 * not, it is told which role does.
 */
async function clientsWithNoApprover(
  caller: NonNullable<Awaited<ReturnType<typeof getCallerContext>>['caller']>,
  weekIds: readonly string[]
): Promise<NoApproverAt[]> {
  const chains = await readWeekChains(weekIds)
  const byClient = new Map<string, { name: string; workerEmails: string[] }>()
  for (const c of chains.values()) {
    const seen = byClient.get(c.clientId) ?? { name: c.clientName, workerEmails: [] }
    if (c.week.personEmail) seen.workerEmails.push(c.week.personEmail)
    byClient.set(c.clientId, seen)
  }
  if (byClient.size === 0) return []
  const companies = await prisma.company.findMany({
    where: { id: { in: [...byClient.keys()] } },
    select: { id: true, claimedAt: true, listedById: true },
  })
  const none: { name: string }[] = []
  for (const co of companies) {
    if (co.claimedAt != null) continue
    const at = byClient.get(co.id)!
    // Per week the worker's own address is left out, as the attach does;
    // a client is clear only where some address stands for every week.
    const recorded = co.listedById
      ? await Promise.all([...new Set(at.workerEmails.length ? at.workerEmails : [''])].map((e) =>
          recordedContactsFor(co.id, co.listedById!, { excludeEmails: [e] })))
      : [[]]
    if (recorded.some((r) => r.length === 0)) none.push({ name: at.name })
  }
  if (none.length === 0) return []
  const may = !isConsultantSeat(caller) && menuOpens(caller, CONTACTS_HREF)
  const firm = caller.company
  const who = may || !firm
    ? []
    : seatedWhoMay(desksHolding('timesheets.approve', firm.kind), (await seatedRoles(firm.id)) ?? [])
  return none.map((n) => ({
    clientName: n.name,
    may,
    whoSays: may || !firm ? null : notYourButton(`adding the person at ${n.name} who approves hours`, who),
  }))
}

/**
 * Why a book with no weeks in it is empty (`./empty-why`): the reader's
 * lines, the people on the open ones, whether each has signed in, and
 * what this seat may do about it. Every person named is a read of their
 * record, and is logged.
 */
async function whyEmpty(
  caller: NonNullable<Awaited<ReturnType<typeof getCallerContext>>['caller']>,
  at: { rowScope: Record<string, unknown>; asClient: boolean; seatedFor: string | null; seated: boolean }
): Promise<EmptyWhy> {
  const lines = await prisma.sellContract.findMany({
    where: at.rowScope,
    select: {
      personId: true,
      state: true,
      person: { select: { name: true, _count: { select: { credentials: true } } } },
    },
  })
  const placed = new Map<string, EmptyPerson>()
  for (const l of lines) {
    if (l.state === 'ENDED' || l.state === 'CANCELLED') continue
    // One person on two open lines has started where either has: a
    // recorded placement not started yet cannot take a week, and that,
    // not her sign-in, is what the page must say (`lineStarted`).
    const seen = placed.get(l.personId)
    if (seen) {
      if (lineStarted(l.state)) seen.started = true
      continue
    }
    placed.set(l.personId, {
      personId: l.personId,
      name: l.person.name,
      signedIn: l.person._count.credentials > 0,
      isReader: l.personId === caller.person.id,
      started: lineStarted(l.state),
    })
  }

  const firm = caller.company
  const mayRecord = !at.asClient && !at.seated && !!firm
    && hasPermission(caller.permissions, 'assignments.write') && menuOpens(caller, '/dashboard/contracts')
  // The contracts route's own sentence, for a seat not offered the button.
  const recordSays = !at.asClient && !mayRecord && firm
    ? notYourButton(
        'recording a placement',
        seatedWhoMay(desksHolding('assignments.write', firm.kind), (await seatedRoles(firm.id)) ?? [])
      )
    : null
  // Candidates is where an invitation is sent again, by the seat that adds people.
  const mayInvite = !at.asClient && !at.seated
    && hasPermission(caller.permissions, ADDS_CONSULTANTS) && menuOpens(caller, CANDIDATES_HREF)
  const hoursDueWeekday = !at.asClient && firm ? (await weekDueFor(firm.id)).hoursDueWeekday : null

  const why = emptyWhy({
    asClient: at.asClient,
    seatedFor: at.seatedFor,
    onePerson: firm?.kind === 'CONSULTANT_CORP',
    anyLines: lines.length,
    placed: [...placed.values()],
    mayRecord,
    recordSays,
    mayOpenCandidates: mayInvite,
    inviteSays: !mayInvite && !at.asClient && firm && [...placed.values()].some((p) => p.started && !p.signedIn && !p.isReader)
      ? notYourButton(
          'sending the invitation again',
          seatedWhoMay(desksHolding(ADDS_CONSULTANTS, firm.kind), (await seatedRoles(firm.id)) ?? [])
        )
      : null,
    hoursDueWeekday,
  })

  // The people the sentence names are read about; the rest are not.
  const named = [...placed.values()]
    .filter((p) => !p.isReader && why.people.some((x) => x.personId === p.personId))
    .map((p) => p.personId)
  if (named.length > 0) {
    await recordAccess(named, {
      actorPersonId: caller.person.id,
      actorCompanyId: caller.company?.id ?? undefined,
      action: 'TIMESHEET_VIEW',
    }).catch((err) => reportError('access-log', err, { personId: caller.person.id, companyId: caller.company?.id ?? null }))
  }
  return why
}

/**
 * The approval-by-email sentence for each week on the page that has one,
 * for this reader, and an access log row for each read.
 *
 * One query finds the weeks approved this way — usually none on a page, so
 * the ladder is walked only for those that are. Each read is written by the
 * same rule as opening the evidence: allowed where the approval applies to
 * a contract the reader is on, refused and still written where not.
 */
async function approvalSentences(
  reader: { personId: string; companyId: string | null },
  rows: {
    id: string
    personId: string
    sellContractId: string
    sellContract: { companyId: string; clientCompanyId: string; endClientCompanyId: string | null }
  }[]
): Promise<Map<string, string>> {
  if (rows.length === 0) return new Map()
  const approved = new Set(
    (
      await prisma.weekApproval.findMany({
        where: { timesheetId: { in: rows.map((r) => r.id) }, assertionId: { not: null } },
        select: { timesheetId: true },
      })
    ).map((a) => a.timesheetId)
  )
  if (approved.size === 0) return new Map()

  const weeks = await Promise.all(
    rows
      .filter((t) => approved.has(t.id))
      .map(async (t) => {
        const rungs = await ladderAbove(t.sellContractId, {
          sellContractId: t.sellContractId,
          companyId: t.sellContract.companyId,
          clientCompanyId: t.sellContract.clientCompanyId,
          endClientCompanyId: t.sellContract.endClientCompanyId,
          supplierSellContractId: null,
        })
        return { id: t.id, personId: t.personId, ladder: topDown(rungs.map((r) => r.rung)) }
      })
  )
  const words = await approvalWordsFor(reader, weeks)
  // One row per week read, shown or refused, through lib/access-log. Both
  // are awaited: the list is answered after its trail is written.
  const logged = weeks.map((w) => approvalWordsReadLog(reader, w, words.has(w.id)))
  const shown = logged.filter((l) => l.allowed)
  const refused = logged.filter((l) => !l.allowed)
  const actor = { actorPersonId: reader.personId, actorCompanyId: reader.companyId ?? undefined }
  if (shown.length > 0) {
    await recordAccess(shown.map((l) => l.subjectId), { ...actor, action: 'WEEK_APPROVAL_WORDS_VIEW' })
      .catch((err) => reportError('access-log', err, { personId: reader.personId, companyId: reader.companyId }))
  }
  if (refused.length > 0) {
    await recordRefusal(refused.map((l) => l.subjectId), { ...actor, action: 'WEEK_APPROVAL_WORDS_VIEW', reason: refused[0].reason ?? undefined })
  }
  return words
}

/**
 * What a row says to the side that has already signed it.
 *
 * Their word for what they did — a client approves that the work
 * happened, an employer accepts what it will pay — and the other firm by
 * name, because "waiting on the other party" is not a sentence anybody
 * can act on.
 */
function waitingSentence(isClientSide: boolean, other: string): string {
  return isClientSide
    ? `You approved this week. Waiting on ${other} to accept what it pays.`
    : `You accepted this week for pay. Waiting on ${other} to approve it for billing.`
}

/**
 * What this reader is allowed to see a rate for, and which rate.
 *
 * One pass over the page's rows, two extra queries at most — never a
 * lookup per row.
 */
interface Seen {
  rate: {
    cents: number | null
    currency: string | null
    basis: 'BILL' | 'PAY'
    /**
     * The rate's word from the reader's end of the line (`rateWordFor`):
     * "Bill rate" to the firm selling the week, "What you pay" to the firm
     * buying it. A prime read "Bill rate" over what it pays its sub-vendor
     * (the second Tapin walk, 2026-10-31).
     */
    label: string
    /** The reader pays this rate rather than bills it, so the list never adds the two. */
    buys?: boolean
    says: string | null
    /**
     * True where a rate is on file and this reader may not read it. A
     * withheld figure is not a missing one: the page says who reads it,
     * never "not recorded" or a value of $0 (round six, problem 4).
     */
    withheld?: boolean
  }
  afterHours: number | null
  multiplierBps: number | null
  clientCompany: { id: string; name: string }
  engagement: { id: string; title: string } | null
  /**
   * For a client: the firm it pays for this week — the top rung — and
   * the only firm a client's row may name. Null for everybody else, and
   * where two contracts cover the week and there is no one firm to name.
   */
  payee?: { id: string; name: string } | null
  /**
   * For a client: the id of the line it pays (the top rung), never the
   * line below it, which is a deal between two other firms (decision
   * 119). Null where no one line is the payer's.
   */
  lineId?: string | null
  /**
   * The firm that pays on the line this row is priced on: the buyer on
   * that line. Its acceptance decides the hours the row reads and is
   * valued on (walk 8: a firm bills only the hours the firm above it
   * accepted). Null where the row is valued on no line's acceptance: the
   * worker's own pay, or a week two contracts cover.
   */
  payer?: { id: string; name: string } | null
}

type Row = {
  id: string
  sellContract: {
    id: string
    personId: string
    companyId: string
    clientCompanyId: string
    startDate: Date
    endDate: Date | null
    billRate: number
    billCurrency: string
    overtimeAfterHours: number | null
    overtimeMultiplierBps: number | null
    clientCompany: { id: string; name: string }
    /** The firm selling the week on this line, by name: whose bill rate it is. */
    company: { id: string; name: string }
    engagement: { id: string; title: string } | null
  }
}

/** The line a rate sits on, as `rateWordFor` reads it: who sells it, who pays it. */
const ratedLine = (c: { companyId: string; clientCompanyId: string; company: { name: string }; clientCompany: { name: string } }) => ({
  sellerId: c.companyId, sellerName: c.company.name,
  buyerId: c.clientCompanyId, buyerName: c.clientCompany.name,
})

async function priceFor(
  caller: NonNullable<Awaited<ReturnType<typeof getCallerContext>>['caller']>,
  rows: Row[],
  seat: { asClient: boolean; onBench: boolean; buyerCompanyId: string | null }
): Promise<Map<string, Seen>> {
  const out = new Map<string, Seen>()
  if (rows.length === 0) return out

  // The firm's own book: the reader is the firm, and the word is its end's.
  const reader = caller.company?.id ?? null
  const asIs = (r: Row): Seen => ({
    rate: {
      cents: r.sellContract.billRate,
      currency: r.sellContract.billCurrency,
      basis: 'BILL',
      label: rateWordFor(ratedLine(r.sellContract), reader).label,
      buys: reader !== null && reader === r.sellContract.clientCompanyId,
      says: null,
    },
    afterHours: r.sellContract.overtimeAfterHours,
    multiplierBps: r.sellContract.overtimeMultiplierBps,
    clientCompany: r.sellContract.clientCompany,
    engagement: r.sellContract.engagement,
    payer: { id: r.sellContract.clientCompanyId, name: r.sellContract.clientCompany.name },
  })

  // ── The person whose week it is ────────────────────────────────────
  //
  // Their pay, from the agreement that pays them, or nothing. The bill
  // rate is what their agency charges for them and it is not theirs to
  // read — /api/me/work was fixed for exactly this and the fix did not
  // reach the other page the same seat can open.
  if (seat.onBench) {
    const lines = await prisma.buyContractCandidate.findMany({
      where: { personId: caller.person.id, state: 'ACTIVE' },
      select: { payRate: true, payCurrency: true, buyContract: { select: { companyId: true } } },
    })
    const byCompany = new Map(lines.map((l) => [l.buyContract.companyId, l]))
    for (const r of rows) {
      const pay = byCompany.get(r.sellContract.companyId)
      out.set(r.id, {
        rate: {
          cents: pay?.payRate ?? null,
          currency: pay?.payCurrency ?? null,
          basis: 'PAY',
          label: 'Your rate',
          says: pay
            ? null
            : 'Your rate is not recorded on Etyme for this placement. Your agency has it.',
        },
        afterHours: r.sellContract.overtimeAfterHours,
        multiplierBps: r.sellContract.overtimeMultiplierBps,
        clientCompany: r.sellContract.clientCompany,
        engagement: r.sellContract.engagement,
      })
    }
    return out
  }

  if (!seat.asClient || !seat.buyerCompanyId) {
    // ── A firm's own staff ──────────────────────────────────────────
    //
    // What a line bills at is the price desk's and the billing desk's
    // (`mayReadBillRate`, lib/money/pay-visibility) — never every seat at
    // the firm. A delivery engineer who files his own week read what the
    // client is billed for each colleague. The row stays, with its hours
    // and its overtime split; the rate and the value made from it are
    // withheld with one sentence, and every rate read or withheld about
    // somebody else is on the trail.
    const viewer = {
      permissions: caller.permissions,
      companyId: caller.company?.id ?? null,
      companyKind: caller.company?.kind ?? null,
      personId: caller.person.id,
    }
    const lineOf = (r: Row) => ({ sellerId: r.sellContract.companyId, clientId: r.sellContract.clientCompanyId })
    for (const r of rows) {
      const seen = asIs(r)
      if (!mayReadBillRate(viewer, lineOf(r))) {
        seen.rate = { ...seen.rate, cents: null, currency: null, says: BILL_WITHHELD_SAYS, withheld: true }
      }
      out.set(r.id, seen)
    }
    await writeBillTrail(caller, billTrail(viewer, rows.map((r) => ({ ...lineOf(r), personId: r.sellContract.personId }))))
    return out
  }

  // ── The client ─────────────────────────────────────────────────────
  //
  // Every rung of every chain these people are on at this client, so
  // each row can be walked up to the contract this client is billed on.
  const rungs = await prisma.sellContract.findMany({
    where: {
      ...endClientFilter(seat.buyerCompanyId),
      personId: { in: [...new Set(rows.map((r) => r.sellContract.personId))] },
    },
    select: {
      id: true, personId: true, companyId: true, clientCompanyId: true,
      startDate: true, endDate: true, billRate: true, billCurrency: true,
      overtimeAfterHours: true, overtimeMultiplierBps: true,
      clientCompany: { select: { id: true, name: true } },
      engagement: { select: { id: true, title: true } },
      // The firm the client pays — the one name a client's row may carry.
      company: { select: { id: true, name: true } },
    },
  })

  for (const r of rows) {
    const top = payerRung(r.sellContract, rungs)
    if (!top) {
      // Two legs above this week covering the same days. There is no one
      // contract to price it at, and a guess here is the prime's margin
      // on the client's screen or the client's rate on nobody's.
      out.set(r.id, {
        rate: {
          cents: null,
          currency: null,
          basis: 'BILL',
          // The client pays its top rung, whichever one it turns out to be.
          label: 'What you pay',
          buys: true,
          says:
            'More than one of your contracts covers this week, so there is no single ' +
            'rate to price it at. Check the contracts for this person.',
        },
        afterHours: null,
        multiplierBps: null,
        clientCompany: r.sellContract.clientCompany,
        engagement: r.sellContract.engagement,
        payee: null,
      })
      continue
    }
    // The firm the client pays, and the client's word for the rate on
    // that rung: what it pays, read from its own end (`rateWordFor`).
    const payee = rungs.find((x) => x.id === top.id)?.company ?? null
    const word = rateWordFor({
      sellerId: top.companyId, sellerName: payee?.name ?? '',
      buyerId: top.clientCompanyId, buyerName: top.clientCompany.name,
    }, seat.buyerCompanyId)
    out.set(r.id, {
      rate: {
        cents: top.billRate,
        currency: top.billCurrency,
        basis: 'BILL',
        label: word.label,
        buys: top.clientCompanyId === seat.buyerCompanyId,
        says: null,
      },
      afterHours: top.overtimeAfterHours,
      multiplierBps: top.overtimeMultiplierBps,
      clientCompany: top.clientCompany,
      engagement: top.engagement,
      payee,
      lineId: top.id,
      // The client's own line: it is the payer, and its signature decides.
      payer: { id: top.clientCompanyId, name: top.clientCompany.name },
    })
  }
  return out
}

/**
 * What this sheet still has to be asked, and what it was already told.
 *
 * A week over the threshold cannot be approved until somebody says what
 * happens to the hours, so the list says which rows hold a question
 * before anybody clicks Approve and is refused. The sentence is the
 * same one the approval route would return, written once in
 * `lib/overtime` so the screen and the refusal cannot disagree.
 *
 * Hours are a fact and money is a reading of it. Where the reader is
 * owed no rate — a consultant whose pay is not recorded, a week two
 * contracts both cover — the hours still split and the value is null.
 */
/** One week as the list reads it, for valuing it on its payer's acceptance. */
type ListedWeek = {
  person: { name: string }
  periodStart: Date
  periodEnd: Date
  totalHours: unknown
  days: unknown
  leaveDays: unknown
  sellContract: { companyId: string; clientCompanyId: string; endClientCompanyId: string | null }
  overtimeDecisions: { weekOf: Date; treatment: string; appliedBps: number; overtimeHours: unknown }[]
}

/** A live signature on a week, as money's reading of the payer's acceptance needs it. */
type LiveSignature = { companyId: string; role: string; hours: unknown; coversFrom: Date | null; coversTo: Date | null }

/** The week valued on the hours its payer accepted, at this reader's rate (`acceptedWorth`). */
function worthOf(t: ListedWeek, seen: Seen, signed: LiveSignature[], policy: OvertimePolicy, decisions: Decision[]): WeekWorth {
  return acceptedWorth({
    week: {
      periodStart: t.periodStart,
      periodEnd: t.periodEnd,
      totalHours: Number(t.totalHours),
      days: (t.days as Record<string, number>) ?? {},
      leaveDays: (t.leaveDays as Record<string, number>) ?? {},
      personName: t.person.name,
      hoursContract: t.sellContract,
      assertions: signed,
    },
    payer: seen.payer ?? null,
    rateCents: seen.rate.cents,
    policy,
    decisions,
  })
}

function overtimeOf(
  t: ListedWeek,
  seen: Seen,
  ask: { role: { hoursPerWeek: number | null } | null; stillToSign: boolean },
  /** Below the top of a chain: the client's decision, carried down. Null everywhere else. */
  below: { carried: Carried; clientName: string } | null = null,
  /** Every live signature on the week; only the payer's on this row's line is read. */
  signed: LiveSignature[] = []
) {
  if (below) return overtimeCarried(t, seen, below, signed)
  // The approval route's own line (`lineFor`): the contract's where it
  // names one, the role's hours where it is silent and the week is still
  // to be signed or was decided against that line. So the row says it
  // holds a question before anybody presses approve and is asked it.
  const policy = lineFor(
    { overtimeAfterHours: seen.afterHours, overtimeMultiplierBps: seen.multiplierBps },
    ask.role,
    { stillToSign: ask.stillToSign, decided: t.overtimeDecisions.length > 0 }
  )
  const decisions: Decision[] = t.overtimeDecisions.map((d) => ({
    weekOf: d.weekOf.toISOString().slice(0, 10),
    treatment: d.treatment as Treatment,
    appliedBps: d.appliedBps,
    overtimeHours: Number(d.overtimeHours),
  }))
  const split = splitWeeks((t.days as Record<string, number>) ?? {}, policy, {
    leaveDays: (t.leaveDays as Record<string, number>) ?? {},
    decisions,
  })
  const waiting = weeksAwaitingDecision(split)
  const worth = worthOf(t, seen, signed, policy, decisions)

  return { worth, overtime: {
    afterHours: policy.afterHours,
    multiplierBps: policy.multiplierBps,
    rateCents: seen.rate.cents,
    /**
     * What the sheet is worth at this reader's own rate, priced from
     * each week's own decision and on the hours the payer on this line
     * accepted, the cut off overtime first (`acceptedWorth`). Hours
     * nobody has decided are not in it — a screen that prints 45 billed
     * hours with 40 hours of money against them is the bug this whole
     * feature exists to remove.
     */
    billableCents: worth.cents,
    pendingHours: split.pendingHours,
    bankedHours: split.bankedHours,
    leaveHours: split.leaveHours,
    weeks: waiting.map((w) => ({
      weekOf: w.weekOf,
      workedHours: w.workedHours,
      overtimeHours: w.pendingHours,
    })),
    decided: split.weeks
      .filter((w) => w.treatment != null)
      .map((w) => ({
        weekOf: w.weekOf,
        hours: w.overtimeHours + w.bankedHours,
        says: treatmentSays(w.treatment!, w.appliedBps ?? 10_000),
      })),
    says: waiting.length > 0 ? saysAwaiting(waiting, t.person.name, policy) : null,
    clientDecided: null as string | null,
  } }
}

/**
 * A row read below the top of a chain: the client's overtime decision,
 * carried down, and no question.
 *
 * Nothing waits on this reader — `weeks` is empty and `says` is null, so
 * no screen offers it the overtime choice — and `clientDecided` says, as
 * a fact, what the client decided. Where the client's answer cannot be
 * read the row is not priced at all and the sentence says why: a value
 * made from a guess is worse than a blank.
 */
function overtimeCarried(
  t: ListedWeek,
  seen: Seen,
  below: { carried: Carried; clientName: string },
  signed: LiveSignature[] = []
) {
  const c = below.carried
  const policy = c.ok ? c.policy : { afterHours: null, multiplierBps: seen.multiplierBps ?? 15_000 }
  const split = splitWeeks((t.days as Record<string, number>) ?? {}, policy, {
    leaveDays: (t.leaveDays as Record<string, number>) ?? {},
    decisions: c.ok ? c.decisions : [],
  })
  const worth = worthOf(t, seen, signed, policy, c.ok ? c.decisions : [])
  return { worth, overtime: {
    afterHours: policy.afterHours,
    multiplierBps: policy.multiplierBps,
    rateCents: seen.rate.cents,
    billableCents: !c.ok ? null : worth.cents,
    // A week the client left unanswered holds no overtime down here.
    pendingHours: 0,
    bankedHours: split.bankedHours,
    leaveHours: split.leaveHours,
    weeks: [] as { weekOf: string; workedHours: number; overtimeHours: number }[],
    decided: split.weeks
      .filter((w) => w.treatment != null)
      .map((w) => ({
        weekOf: w.weekOf,
        hours: w.overtimeHours + w.bankedHours,
        says: treatmentSays(w.treatment!, w.appliedBps ?? 10_000),
      })),
    says: null as string | null,
    clientDecided: clientDecidedSentence(below.clientName, c),
  } }
}

/**
 * POST /api/timesheets
 *
 * Create a timesheet against a sell contract.
 */
export async function POST(request: NextRequest) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error

  const body = await request.json()
  const { sellContractId, periodStart, periodEnd, days, leaveDays } = body

  if (!sellContractId) return err('sellContractId is required', 'sellContractId')
  if (!periodStart) return err('periodStart is required', 'periodStart')
  if (!periodEnd) return err('periodEnd is required', 'periodEnd')
  if (!days || typeof days !== 'object') return err('days object is required (e.g. {"2026-08-01": 8})', 'days')

  const sellContract = await prisma.sellContract.findUnique({
    where: { id: sellContractId },
    select: {
      id: true, personId: true, state: true, billRate: true,
      companyId: true, clientCompanyId: true, endClientCompanyId: true,
      startDate: true, endDate: true,
      person: { select: { name: true } },
    },
  })

  if (!sellContract) {
    return NextResponse.json(
      { error: { code: 'NOT_FOUND', message: 'Sell contract not found' } },
      { status: 404 }
    )
  }

  // Whose hours these are. The worker's, and nobody else files them —
  // not the firm that employs them either (founder, 2026-09-28; CLAUDE.md
  // "One week, filed once by the worker, signed at the top").
  const allowed = mayEnter(
    { personId: caller.person.id, companyId: caller.company?.id, permissions: caller.permissions },
    {
      personId: sellContract.personId,
      personName: sellContract.person.name,
      vendorCompanyId: sellContract.companyId,
      clientCompanyId: sellContract.clientCompanyId,
      endClientCompanyId: sellContract.endClientCompanyId,
    }
  )
  if (!allowed.ok) {
    return NextResponse.json(
      { error: { code: 'FORBIDDEN', message: allowed.reason } },
      { status: 403 }
    )
  }

  // ── Which rung, which days ──────────────────────────────────────────
  //
  // Asked here, at the door, and not only on the worker's page: the page
  // asked and the door did not, so a week could go on a rung above the
  // worker's employer — a second copy of one week, billed twice — or onto
  // days that had not happened, fell outside the placement, or another
  // week already held. `./filing` says why, and reuses supply's rules.
  const today = new Date().toISOString().slice(0, 10)
  const theirs = await prisma.sellContract.findMany({
    where: { personId: sellContract.personId },
    select: { id: true, personId: true, companyId: true, clientCompanyId: true, state: true, startDate: true, endDate: true },
  })
  const wrongRung = rungVerdict(
    theirs.map((c) => ({
      id: c.id,
      personId: c.personId,
      companyId: c.companyId,
      clientCompanyId: c.clientCompanyId,
      state: c.state,
      startDate: c.startDate.toISOString().slice(0, 10),
      endDate: c.endDate?.toISOString().slice(0, 10) ?? null,
    })),
    sellContract.id,
    today
  )
  if (wrongRung && !wrongRung.ok) {
    return NextResponse.json({ error: { code: wrongRung.code, message: wrongRung.says } }, { status: 409 })
  }

  const onFile = await prisma.timesheet.findMany({
    where: { sellContractId: sellContract.id },
    select: {
      id: true, periodStart: true, periodEnd: true, status: true,
      _count: { select: { invoiceLines: true, overtimeDecisions: true, timeOffDraws: true } },
    },
  })
  const filing = mayFile({
    periodStart: String(periodStart).slice(0, 10),
    periodEnd: String(periodEnd).slice(0, 10),
    hours: days as Record<string, number>,
    contract: {
      startDate: sellContract.startDate.toISOString().slice(0, 10),
      endDate: sellContract.endDate?.toISOString().slice(0, 10) ?? null,
    },
    onFile: onFile.map((t) => ({
      id: t.id,
      status: t.status,
      periodStart: t.periodStart.toISOString().slice(0, 10),
      periodEnd: t.periodEnd.toISOString().slice(0, 10),
      actedOn: t._count.invoiceLines + t._count.overtimeDecisions + t._count.timeOffDraws > 0,
    })),
    today,
  })
  if (!filing.ok) {
    return NextResponse.json(
      { error: { code: filing.code, message: filing.says, field: filing.code === 'VALIDATION' ? 'days' : 'periodStart' } },
      { status: filing.code === 'ALREADY_FILED' ? 409 : 422 }
    )
  }

  // The hours as checked: blanks and zeros dropped, every day open.
  const totalHours = filing.totalHours

  // ── Which of those hours were paid leave ────────────────────────────
  //
  // Leave sits inside the day's hours rather than beside them: the
  // consultant is paid for the day either way, and what changes is that
  // the hours were not worked. Recorded per day, because the overtime
  // threshold is judged per week and a sheet total cannot say which
  // week the leave fell in — and leave that counted toward the
  // threshold would manufacture overtime, which would bank more leave.
  const leave: Record<string, number> = {}
  for (const [dayKey, h] of Object.entries((leaveDays ?? {}) as Record<string, unknown>)) {
    const n = Number(h)
    if (!Number.isFinite(n) || n <= 0) continue
    const worked = Number(filing.days[dayKey] ?? 0)
    if (worked <= 0) {
      return err(`There are no hours on ${dayKey} for the leave to come out of.`, 'leaveDays')
    }
    leave[dayKey] = Math.min(n, worked)
  }

  // Simple anomaly detection: > 12 hours in a day or > 60 hours in a week
  let anomalyScore: number | null = null
  let anomalyReason: string | null = null

  const dayValues = Object.values(filing.days)
  const maxDay = Math.max(...dayValues.map((v) => (typeof v === 'number' ? v : 0)))

  if (maxDay > 12) {
    anomalyScore = 30
    anomalyReason = `Day with ${maxDay} hours exceeds 12-hour threshold`
  } else if (totalHours > 60) {
    anomalyScore = 50
    anomalyReason = `Total ${totalHours} hours exceeds 60-hour weekly threshold`
  }

  try {
    const timesheet = filing.replaces
      ? // Filed again over a week that was sent back. The same row, so
        // the rejection on the log still points at it; both signatures
        // cleared, because they were given on hours that are no longer
        // the hours. `./filing` says why this and not a reopen step.
        await prisma.timesheet.update({
          where: { id: filing.replaces },
          data: {
            periodEnd: new Date(periodEnd),
            days: filing.days as any,
            leaveDays: Object.keys(leave).length > 0 ? (leave as any) : Prisma.DbNull,
            totalHours,
            status: 'OPEN',
            anomalyScore,
            anomalyReason,
            submittedAt: null,
            clientApprovedById: null, clientApprovedAt: null, autoApproved: false,
            employerAcceptedById: null, employerAcceptedAt: null,
            acceptedHours: null, acceptedNote: null,
            approvedById: null, approvedAt: null,
          },
        })
      : await prisma.timesheet.create({
          data: {
            sellContractId,
            personId: sellContract.personId,
            periodStart: new Date(periodStart),
            periodEnd: new Date(periodEnd),
            days: filing.days as any,
            leaveDays: Object.keys(leave).length > 0 ? (leave as any) : undefined,
            totalHours,
            status: 'OPEN',
            anomalyScore,
            anomalyReason,
          },
        })

    return NextResponse.json({
      data: {
        timesheet: {
          id: timesheet.id,
          totalHours: Number(timesheet.totalHours),
          status: timesheet.status,
          anomalyScore,
          anomalyReason,
          periodStart: timesheet.periodStart.toISOString(),
          periodEnd: timesheet.periodEnd.toISOString(),
        },
        replaced: filing.replaces !== null,
        message: anomalyReason
          ? `Timesheet ${filing.replaces ? 'filed again' : 'created'} with anomaly detected: ${anomalyReason}`
          : filing.replaces
            ? `Filed again: ${totalHours} hours. Send it for approval when it is right.`
            : `Timesheet created: ${totalHours} hours`,
      },
    }, { status: filing.replaces ? 200 : 201 })
  } catch (e: any) {
    if (e?.code === 'P2002') {
      return NextResponse.json(
        { error: { code: 'DUPLICATE', message: 'A timesheet already exists for this contract and period' } },
        { status: 409 }
      )
    }
    throw e
  }
}

function err(message: string, field: string) {
  return NextResponse.json(
    { error: { code: 'VALIDATION', message, field } },
    { status: 422 }
  )
}

/**
 * The rungs this person files on, each with the weeks still open and the
 * weeks sent back to them.
 *
 * The same answer the door gives: `rungsToFile` for the rung, `openWeeks`
 * for the days, and a week sent back (OPEN, nothing acted on it) offered
 * to be filed again over itself. Empty for anybody who is not a worker,
 * which is every firm's desk.
 */
async function ownFiling(personId: string) {
  const today = new Date().toISOString().slice(0, 10)
  const mine = await prisma.sellContract.findMany({
    where: { personId },
    select: {
      id: true, personId: true, companyId: true, clientCompanyId: true, endClientCompanyId: true, state: true, startDate: true, endDate: true,
      company: { select: { name: true } },
      endClientCompany: { select: { name: true } },
      clientCompany: { select: { name: true } },
      requirement: { select: { title: true } },
    },
  })
  if (mine.length === 0) return []
  const rungs = rungsToFile(
    mine.map((c) => ({
      id: c.id,
      personId: c.personId,
      companyId: c.companyId,
      clientCompanyId: c.clientCompanyId,
      state: c.state,
      startDate: c.startDate.toISOString().slice(0, 10),
      endDate: c.endDate?.toISOString().slice(0, 10) ?? null,
      endClientCompanyId: c.endClientCompanyId,
    })),
    today
  )
  if (rungs.length === 0) return []
  const weeks = await prisma.timesheet.findMany({
    where: { sellContractId: { in: rungs.map((r) => r.id) } },
    select: {
      id: true, sellContractId: true, periodStart: true, periodEnd: true, status: true,
      _count: { select: { invoiceLines: true, overtimeDecisions: true, timeOffDraws: true } },
    },
  })
  // One label per option, no two alike: the role, then the start date,
  // where the client and the employer are the same (never a rate).
  const labels = filingLabels(rungs.map((r) => {
    const c = mine.find((x) => x.id === r.id)!
    return {
      contractId: r.id,
      site: c.endClientCompany?.name ?? null,
      client: c.clientCompany?.name ?? null,
      payer: c.company.name,
      job: c.requirement?.title ?? null,
      startDate: r.startDate,
      endDate: r.endDate,
    }
  }))
  return rungs.map((r, i) => {
    const c = mine.find((x) => x.id === r.id)!
    const here = weeks.filter((w) => w.sellContractId === r.id)
    const filed = here.map((w) => ({
      periodStart: w.periodStart.toISOString().slice(0, 10),
      periodEnd: w.periodEnd.toISOString().slice(0, 10),
    }))
    const sentBack = here
      .filter((w) => w.status === 'OPEN' && w._count.invoiceLines + w._count.overtimeDecisions + w._count.timeOffDraws === 0)
      .map((w) => {
        const periodStart = w.periodStart.toISOString().slice(0, 10)
        const periodEnd = w.periodEnd.toISOString().slice(0, 10)
        const days: string[] = []
        for (let d = Date.parse(periodStart); d <= Date.parse(periodEnd); d += 86_400_000) {
          days.push(new Date(d).toISOString().slice(0, 10))
        }
        return { periodStart, periodEnd, days, label: `${periodStart} – ${periodEnd}`, again: true }
      })
    return {
      contractId: r.id,
      site: c.endClientCompany?.name ?? c.clientCompany?.name ?? c.company.name,
      employer: c.company.name,
      label: labels[i],
      weeks: [...sentBack, ...openWeeks(r, filed, today).map((w) => ({ ...w, again: false }))],
    }
  })
}
