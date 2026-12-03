import { lineEnd } from '@/lib/award/line-end'
import { awardCommissions } from './commission-earners'
import { NextRequest, NextResponse } from 'next/server'
import { getCallerContext } from '@/lib/api-context'
import { hasPermission } from '@/lib/permissions'
import { prisma } from '@/lib/db'
import { clientOf, releaseAllAt } from '@/lib/holds'
import { emit } from '@/lib/events'
import { resolveBillingTerms } from '@/lib/billing-cascade'
import { evaluateGovernance } from '@/lib/governance'
import {
  assessAward, awardDoor, buySide, employeePayOnRecord, orderCeiling, lineAgreesWithHeader, tellPlaced, awardTellsThePerson,
  awardSaid, roundsToCallOff, OPEN_ROUND_STATES, STOOD_DOWN_REASON, type AwardFacts, type RoundToCallOff,
} from '@/lib/award'
import { tell } from '@/lib/interview-notices'
import { endsPastLimit } from '@/lib/governance'
import { tellNotChosen } from '@/lib/notify/not-chosen'
import { annualValue } from '@/lib/requisition-approval'
import { headerFor, lineTermsFrom } from '../../order-header'
import { orderFor } from '@/lib/order-postings'
import { notify, notifyBulk } from '@/lib/notify'
import {
  checkClassification, checkCover, insuranceRestsWith, type WorkerType,
} from '@/lib/worker-classification'
import { writeCyclesFor } from '@/lib/contract-cycles'
import { awardHandoff } from '@/lib/papering'
import { loadContractHolidays } from '@/lib/holidays'
import { actingDesk } from '@/lib/program-seat'
import { startOf, payRateIsNotTheBuyers, noneDueBeforeAward, listingTerms, TERMS_PAPER } from '@/lib/award/hire-terms'
import { termsOnRecordFor } from '@/lib/award/terms-on-record'
import { placementStatus } from '@/lib/award/placement-status'
import { tellSelected } from '@/lib/papering'
import { acceptedOfferFor } from '../offer/read'
import { listingAnswer, mayRecordFor } from '@/lib/money/recorded-person'
import { recordRefusal } from '@/lib/access-log'

/**
 * POST /api/submissions/:id/award
 *   { rate?, startDate?, endDate?, workUnderWay?, underWayReason?, limitReason? }
 *
 * Give a candidate one of the positions on a requisition.
 *
 * This is the enforcement point of the demand side. Everything before it is
 * reversible — a requisition can be withdrawn, an invitation expired, a
 * submission ignored, and nobody is worse off. From here a person starts at
 * a client, tenure begins accruing against the cap, co-employment exposure
 * starts and budget is committed. None of that is undone by deleting a row,
 * which is why Addendum E's BLOCK rules are evaluated here and are not
 * anybody's to wave through.
 *
 * Three things the old convert path did not do:
 *
 *   Counts seats. A requisition is N positions; this consumes one and
 *   refuses the N+1th.
 *
 *   Carries the coding onto the contract — cost center, purchase order,
 *   hiring manager, org unit, end client. Without that the invoice raised
 *   months later has no PO to match against, which is a failure nobody
 *   traces back to the day of the award.
 *
 *   Closes the requisition when the last seat goes, and stands the other
 *   vendors down. Leaving it open costs suppliers real sourcing effort on a
 *   role that no longer exists.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  // The desk this write is made from (`actingDesk`): under a seat, the
  // client's book and the seat's role, never the office's own; else the
  // caller's own. Book and permissions from one answer, never apart.
  const desk = await actingDesk(caller)
  const deskPermissions = desk?.permissions ?? caller.permissions

  const { id } = await params
  const body = await request.json().catch(() => ({}))

  const submission = await prisma.submission.findUnique({
    where: { id },
    include: {
      person: {
        select: {
          id: true, name: true,
          consultant: {
            select: {
              ownCompanyId: true,
              ownCompany: { select: { id: true, name: true } },
            },
          },
        },
      },
      fromCompany: { select: { id: true, name: true, templatePack: true } },
      // Who the supplier bills, by name. The papering notice has to say
      // it, and reading it off the requirement would name the site
      // rather than the counterparty on a three-party placement.
      toCompany: { select: { id: true, name: true } },
      requirement: {
        include: {
          costCenter: { select: { id: true, code: true } },
          raisedBy: { select: { id: true, name: true } },
        },
      },
    },
  })

  if (!submission) {
    return NextResponse.json(
      { error: { code: 'NOT_FOUND', message: 'Submission not found' } },
      { status: 404 }
    )
  }

  const req = submission.requirement

  // Who may award, and whether this candidate can be awarded at all, is
  // decided by `awardDoor` in lib/award — the same function the lists ask
  // before they offer "Place", so a button is never offered that this
  // route would refuse.
  //
  // Which company: the buyer awards, and a supplier never awards its own
  // candidate. Which seat: `requirements.write`, because awarding is an
  // act on the requisition rather than on the person — it consumes one of
  // the seats, closes the role when the last one goes and stands the other
  // suppliers down. The same permission already gates the two decisions
  // before it on the same candidate, proposing a round and deciding one.
  // At a client that is the hiring manager and the program manager, and
  // deliberately not the approver, the HR partner, the procurement lead,
  // the AP clerk, the compliance officer or the viewer
  // (`lib/company-defaults`).
  //
  // Idempotency — awarding twice must not place the person twice — and
  // standing: somebody turned down, withdrawn or stood down is out of the
  // running. A submission marked PLACED with nothing behind it, which the
  // old bare status flip used to leave, is awardable, because this is how
  // it gets its contract.
  const existing = await prisma.sellContract.findFirst({
    where: { requirementId: req.id, personId: submission.personId },
    select: { id: true },
  })
  const door = awardDoor({
    callerCompanyId: desk?.companyId ?? null,
    callerCompanyName: desk?.companyName ?? null,
    mayHire: hasPermission(deskPermissions, 'requirements.write'),
    requirementCompanyId: req.companyId,
    fromCompanyId: submission.fromCompanyId,
    fromCompanyName: submission.fromCompany.name,
    toCompanyId: submission.toCompanyId,
    toCompanyName: submission.toCompany.name,
    personName: submission.person.name,
    status: submission.status,
    contractId: existing?.id ?? null,
  })
  if (!door.open) {
    return NextResponse.json(
      {
        error: {
          code: door.code,
          message: door.says,
          ...(door.contractId ? { contractId: door.contractId } : {}),
        },
      },
      { status: door.httpStatus }
    )
  }

  // ── Her yes, read again at the award ────────────────────────────────
  //
  // Closed ruling 151: no placement without the person's own yes. The
  // submission checked it when she was put forward; she may have left the
  // bench since. The firm that put her forward is the firm she said yes
  // to. In a chain that is the bottom rung — a prime passing a sub's
  // person holds no listing of its own — so the chain is walked down to
  // the firm that first put her forward, and its ties decide, through the
  // one reader (`mayRecordFor`). Logged before the refusal leaves.
  let consentFirmId = submission.fromCompanyId
  for (let below = submission.parentSubmissionId, hops = 0; below && hops < 10; hops++) {
    const rung = await prisma.submission.findUnique({
      where: { id: below },
      select: { fromCompanyId: true, parentSubmissionId: true },
    })
    if (!rung) break
    consentFirmId = rung.fromCompanyId
    below = rung.parentSubmissionId
  }
  // The refusal names the firm whose tie decides, but only where that is
  // the rung the reader pays: a sub-vendor's name is the prime's to keep,
  // so below a prime the sentence stays unnamed.
  const consentFirmName = consentFirmId === submission.fromCompanyId
    ? (await prisma.company.findUnique({ where: { id: consentFirmId }, select: { name: true } }))?.name
    : 'their supplier' // a chain: the firm below the rung the client pays is never named (→ 119)
  const [employeeRows, listingRows] = await Promise.all([
    prisma.context.count({
      where: { personId: submission.personId, companyId: consentFirmId, type: 'EMPLOYEE', revokedAt: null },
      take: 1,
    }),
    prisma.benchListing.findMany({
      where: { companyId: consentFirmId, consultant: { personId: submission.personId } },
      select: { state: true, revokedAt: true },
    }),
  ])
  const herYes = mayRecordFor(
    {
      employee: employeeRows > 0,
      listing: listingAnswer(listingRows),
      ownCompany: submission.person.consultant?.ownCompanyId === consentFirmId,
    },
    submission.person.name,
    consentFirmName,
  )
  if (!herYes.ok) {
    await recordRefusal([submission.personId], {
      actorPersonId: caller.isService ? undefined : caller.person.id,
      actorCompanyId: desk?.companyId ?? undefined,
      action: 'CONTRACT_VIEW',
      reason: `Refused placing ${submission.person.name}: ${herYes.says}`,
    })
    return NextResponse.json(
      { error: { code: herYes.code, message: herYes.says, field: herYes.field } },
      { status: 422 }
    )
  }

  // ── What the buyer may not set ──────────────────────────────────────
  //
  // Whoever awards is the buyer. What the seller pays below it — its own
  // employee, or its own supplier — is the seller's agreement and never
  // the buyer's to type. This field was accepted and written as the
  // seller's cost, which is how a buyer could set a supplier's W2 at any
  // rate it liked (audit, 2026-10-05).
  if (body?.payRate !== undefined && body?.payRate !== null) {
    return NextResponse.json(
      {
        error: {
          code: 'PAY_RATE_NOT_YOURS',
          message: payRateIsNotTheBuyers({ sellerName: submission.fromCompany.name, personName: submission.person.name }),
        },
      },
      { status: 422 }
    )
  }

  // ── The first day ───────────────────────────────────────────────────
  //
  // Not before the award, unless the person awarding says the work is
  // already under way and why. Every date the placement generates is
  // counted from this one, so a start typed a week early wrote a week of
  // reminders about days already gone (audit, 2026-10-05).
  const awardedAt = new Date()
  // Where somebody recorded that the person accepted an offer, the award
  // opens on its rate and start day. A figure typed here still wins: the
  // offer is a person's record and the award is a person's act.
  const offered = await acceptedOfferFor(id, await currencyOf(submission.toCompanyId))
  const begins = startOf({
    typed: body.startDate ? new Date(body.startDate) : offered?.startDate ? new Date(offered.startDate) : null,
    neededBy: req.neededBy ?? null,
    now: awardedAt,
    underWay: body.workUnderWay === true,
    reason: typeof body.underWayReason === 'string' ? body.underWayReason : null,
  })
  if (!begins.ok) {
    return NextResponse.json({ error: { code: begins.code, message: begins.says } }, { status: 422 })
  }

  const awardedRate: number = Number.isFinite(body.rate) ? body.rate : offered?.cents ?? submission.rate

  const endClientId = req.companyId

  // The last day, from the start the door just settled: read by the time
  // limit below, and computed here so that read can run beside the others.
  const start = begins.start
  // Below the top of a chain the window is the one the rung above agreed:
  // a prime's copy of the client's job often carries no months, so the
  // prime's and the sub-vendor's awards read as open-ended and the time
  // limit refused them ("This contract has no end date, so it would run
  // past …", the thousand-job run, 2026-11-08) while the client's line
  // ends in its time. The awarding firm's own live line selling this
  // person upward carries the end date down, so every rung reads one
  // window. A typed end date or the job's own months still win.
  const above = !body.endDate && !req.months
    ? await prisma.sellContract.findFirst({
        where: {
          companyId: submission.toCompanyId,
          personId: submission.personId,
          state: { notIn: ['ENDED', 'CANCELLED'] },
          endDate: { not: null },
        },
        orderBy: { createdAt: 'desc' },
        select: { endDate: true },
      })
    : null
  const end = lineEnd({
    typed: body.endDate ? new Date(body.endDate) : null,
    start,
    months: req.months ?? null,
    above: above?.endDate ?? null,
  })

  // Whose insurance answers for this person (read below, with the rest).
  //
  // On corp-to-corp the cover belongs to the consultant's own company, not
  // the staffing vendor. The existing INSURANCE_REQUIRED rule checks the
  // vendor every time, which on a C2C placement is the wrong company —
  // that is the gap this closes.
  const workerType = (submission.contractType as WorkerType | null) ?? null
  const responsible = insuranceRestsWith(workerType ?? 'W2')
  const coverCompanyId = responsible === 'CONSULTANT_ENTITY'
    ? submission.person.consultant?.ownCompanyId ?? null
    : submission.fromCompanyId

  // ── Every read the decision rests on, at once ───────────────────────
  //
  // None of these depends on another, and each was awaited in turn: the
  // award was the heaviest press in the simulation of 2026-10-20 (p95
  // 2.34s at a hundred placements), most of it round trips standing in a
  // line. The decisions below read the answers in the same order as
  // before, so nothing is refused for a different reason than it was.
  const [alreadyAwarded, invitation, governance, classRule, certificates, past, vendorCompany, agreement] = await Promise.all([
    // Seats already taken by live placements against this requisition.
    prisma.sellContract.count({
      where: { requirementId: req.id, state: { notIn: ['CANCELLED'] } },
    }),
    // The band this vendor was actually given, for the rate note.
    prisma.requirementInvitation.findUnique({
      where: { requirementId_toCompanyId: { requirementId: req.id, toCompanyId: submission.fromCompanyId } },
      select: { payMin: true, payMax: true },
    }),
    // Addendum E's legally grounded gates, delegated to the existing engine.
    evaluateGovernance({
      personId: submission.personId,
      endClientCompanyId: endClientId,
      vendorCompanyId: submission.fromCompanyId,
      triggerPoint: 'CONTRACT_START',
      subjectType: 'PERSON',
      subjectId: submission.personId,
      billRate: awardedRate,
      requirementId: req.id,
    }),
    // Which ways of engaging somebody this client accepts. Stored on the
    // governance rule so it is the client's own policy, not ours.
    prisma.governanceRule.findFirst({
      where: {
        ruleType: 'WORKER_CLASSIFICATION',
        isActive: true,
        policy: { companyId: req.companyId, isActive: true },
      },
      select: { parameters: true },
    }),
    coverCompanyId
      ? prisma.verification.findMany({
          where: {
            companyId: coverCompanyId,
            type: { in: ['INSURANCE_GL', 'INSURANCE_WC'] },
          },
          select: { type: true, expiresAt: true, status: true },
        })
      : Promise.resolve([] as { type: string; expiresAt: Date | null; status: string }[]),
    // A line booked past the end client's time limit is refused in a
    // sentence naming the date, the same check money runs at POST
    // /api/contracts and on an extension (`endsPastLimit`, 0595dfe72).
    // The end client is the site — a reseller's copy names it; a client's
    // own job is its own.
    endsPastLimit({
      personId: submission.personId,
      clientId: req.endClientCompanyId ?? req.companyId,
      startDate: start,
      endDate: end,
    }),
    // Payment terms and currency, resolved down the cascade rather than
    // defaulted. The schema said terms "cascade from the MSA, overridable"
    // and nothing read the agreement — so every contract got net 30 and a
    // client whose signed agreement said net 60 was invoiced on net 30
    // forever. src/lib/billing-cascade.ts
    prisma.company.findUnique({
      where: { id: submission.fromCompanyId },
      select: { name: true, currency: true, defaultPaymentTerms: true },
    }),
    prisma.masterAgreement.findFirst({
      where: { vendorId: submission.fromCompanyId, clientId: submission.toCompanyId },
      select: { id: true, paymentTerms: true, currency: true, client: { select: { name: true } } },
    }),
  ])

  const facts: AwardFacts = {
    headcount: req.headcount,
    alreadyAwarded,
    personAlreadyAwarded: false, // handled above, by the database
    personName: submission.person.name,
    requisitionApprovalState: req.approvalState,
    requisitionStatus: req.status,
    awardedRateCents: awardedRate,
    vendorBand: invitation ? { payMin: invitation.payMin, payMax: invitation.payMax } : null,
    ceilingCents: req.billMax,
    governance: {
      blocks: governance.evaluations.filter(e => e.outcome === 'BLOCK').map(e => e.reason),
      warnings: governance.evaluations.filter(e => e.outcome === 'WARN').map(e => e.reason),
    },
  }

  const allowedTypes = ((classRule?.parameters as any)?.allowed ?? []) as WorkerType[]
  const classification = checkClassification(
    (submission.contractType as WorkerType | null) ?? null,
    allowedTypes
  )

  // A refused way of working is a legal position the client has taken, so
  // it joins the blocks rather than the notes.
  if (classification.outcome === 'BLOCK') {
    facts.governance.blocks.push(
      `${classification.reason}. ${classification.action ?? ''}`.trim()
    )
  } else if (classification.outcome === 'WARN') {
    facts.governance.warnings.push(classification.reason)
  }

  // Whose insurance answers for this person, and is it current? Read above.
  const cover = checkCover(workerType, {
    certificates,
    consultantCorpName: submission.person.consultant?.ownCompany?.name ?? null,
    corpMissing: responsible === 'CONSULTANT_ENTITY' && !coverCompanyId,
    // The refusal names the firm: "Tapin has neither a general liability
    // nor a workers' compensation certificate on file", never "the vendor".
    vendorName: vendorCompany?.name ?? submission.fromCompany?.name ?? null,
  }, new Date())

  if (cover.outcome === 'BLOCK') {
    facts.governance.blocks.push(cover.reason)
  } else if (cover.outcome === 'WARN') {
    facts.governance.warnings.push(cover.reason)
  }

  const decision = assessAward(facts)

  if (decision.decision === 'BLOCKED') {
    // Refusals are recorded too. A placement that was stopped is a fact the
    // client will be asked about later.
    await prisma.automationLog.create({
      data: {
        companyId: req.companyId,
        action: 'AWARD_BLOCKED',
        summary: `${submission.person.name} could not be placed on ${req.title}`,
        reason: decision.summary,
        payload: { submissionId: id, requirementId: req.id, checks: decision.checks as any },
        reversible: false,
      },
    })
    return NextResponse.json(
      {
        error: {
          code: 'AWARD_BLOCKED',
          message: decision.summary,
          checks: decision.checks.filter(c => c.outcome === 'BLOCK'),
        },
      },
      { status: 409 }
    )
  }

  // The time limit, read above with the rest: BLOCK where the client's
  // rule blocks; WARN takes a reason and goes ahead, the reason kept on
  // the award's record.
  if (past?.outcome === 'BLOCK') {
    return NextResponse.json({ error: { code: 'TIME_LIMIT', message: past.says } }, { status: 422 })
  }
  const limitReason = typeof body.limitReason === 'string' ? body.limitReason.trim() : ''
  if (past?.outcome === 'WARN' && !limitReason) {
    return NextResponse.json(
      { error: { code: 'TIME_LIMIT_REASON', message: `${past.says} Give a reason to go ahead.`, field: 'limitReason' } },
      { status: 422 }
    )
  }

  // Who gets the invoice.
  //
  // The company they submitted to — not the company that wrote the role
  // down. On a client requisition those are the same. On a vendor's own
  // record of somebody else's advert they are not, and using the second
  // produced a contract where Tecwyn sold to Tecwyn: no counterparty,
  // no approver, nothing to bill.
  const payerId = submission.toCompanyId

  if (payerId === submission.fromCompanyId) {
    return NextResponse.json(
      {
        error: {
          code: 'NO_COUNTERPARTY',
          message:
            'This was submitted to your own company, so there is nobody to bill. Send it on to the client first, or record the job against the company paying for it.',
        },
      },
      { status: 409 }
    )
  }

  const terms = resolveBillingTerms({
    company: {
      name: vendorCompany?.name ?? 'your company',
      paymentTermsDays: vendorCompany?.defaultPaymentTerms ?? null,
      currency: vendorCompany?.currency ?? null,
    },
    agreement: agreement
      ? {
          paymentTermsDays: agreement.paymentTerms,
          currency: agreement.currency,
          counterpartyName: agreement.client.name,
        }
      : null,
    contract: null,
  })

  // ── Something to bill under ──
  //
  // An invoice is raised per engagement, and an engagement is the piece
  // of work several people and several contracts sit under. An award
  // created neither, so work done through the platform could never be
  // invoiced — the money chain simply stopped.
  //
  // **What this used to do, and why it stopped, 2026-09-19.** Where the
  // two firms had no master agreement, the award wrote one: a DRAFT row
  // with `signedAt: null`, so that the contract had a parent. That was
  // worse than a blank. Nobody proposed it, nobody negotiated it, and on
  // the agreements page it reads as a thing somebody started — an
  // agreement invented by the system to satisfy a foreign key.
  //
  // The founder settled it the same morning as the header and the lines:
  // *"we don't need a master contract if there is no budget profile."*
  // The agreement is the legal umbrella where one exists and the order
  // is what authorizes the spend either way, so a client that sends one
  // purchase order and one contractor is never made to paper an
  // agreement first. `SellContract.msaId` and `Engagement.msaId` are
  // both nullable, and a reader that needs the two firms reads them off
  // the order or the contracts below.
  //
  // Read beside the two other facts the lines need — the hop below, and
  // the client's site — rather than after them: none of the three waits
  // on another.
  const [foundEngagement, suppliedBy, site] = await Promise.all([
    prisma.engagement.findFirst({
      where: agreement
        ? { msaId: agreement.id, title: req.title }
        // No agreement, so no `msaId` to scope by, and a title on its
        // own would match another client's engagement of the same name.
        // The contracts underneath are what say which two firms this is
        // between — the same place the schema says to read them.
        : {
            msaId: null,
            title: req.title,
            sellContracts: {
              some: { companyId: submission.fromCompanyId, clientCompanyId: payerId },
            },
          },
      select: { id: true },
    }),
    // The hop below, where there is one. A submission that was forwarded
    // to us came from somebody, and that somebody is who this firm buys
    // from — at what they asked for.
    submission.parentSubmissionId
      ? prisma.submission.findUnique({
          where: { id: submission.parentSubmissionId },
          select: { id: true, fromCompanyId: true, rate: true, requirementId: true },
        })
      : Promise.resolve(null),
    // Where the work is: the job's own site where it names one (founder,
    // 2026-10-28, the Sites drawing), else the client's primary site, as
    // before. A holiday marked for another country on either calendar
    // does not move this site's dates.
    req.locationId
      ? prisma.companyLocation.findUnique({ where: { id: req.locationId }, select: { id: true, country: true } })
      : prisma.companyLocation.findFirst({
          where: { companyId: payerId },
          orderBy: [{ isPrimary: 'desc' }],
          select: { id: true, country: true },
        }),
  ])
  const engagement =
    foundEngagement ??
    (await prisma.engagement.create({
      data: { msaId: agreement?.id ?? null, title: req.title, invoiceCycle: 'BIWEEKLY' },
      select: { id: true },
    }))

  // Hop 0 — the firm pays the person — where nobody below sold them to it.
  const isHopZero = !suppliedBy || suppliedBy.fromCompanyId === submission.fromCompanyId

  // Their contract, where the hop below has already been awarded. Either
  // order happens in practice — a client can award before its prime has
  // settled with the sub, or after — so the edge is written from
  // whichever end arrives second. See lib/work-chain.
  //
  // Both calendars, so a due date lands on nobody's holiday. Loaded
  // before the transaction: it is a read, and it needs the years.
  //
  // And at hop 0, whether this firm employs the person, and the terms it
  // stated on its own live listing of them, where they agreed them there.
  // Read only on the awarded firm's own listing: another firm's listing
  // is another firm's terms. Stated and not agreed is her move, and the
  // award writes nothing. All four at once.
  const [supplierContract, holidays, employedCount, listing] = await Promise.all([
    suppliedBy
      ? prisma.sellContract.findFirst({
          where: {
            companyId: suppliedBy.fromCompanyId,
            personId: submission.personId,
            requirementId: suppliedBy.requirementId,
          },
          select: { id: true },
        })
      : Promise.resolve(null),
    end
      ? loadContractHolidays(submission.fromCompanyId, payerId, start.getFullYear(), end.getFullYear(), site?.country ?? null)
      : Promise.resolve(new Set<string>()),
    isHopZero
      ? prisma.context.count({
          where: { personId: submission.personId, companyId: submission.fromCompanyId, type: 'EMPLOYEE', revokedAt: null },
        })
      : Promise.resolve(0),
    isHopZero
      ? prisma.benchListing.findFirst({
          where: {
            consultant: { personId: submission.personId },
            companyId: submission.fromCompanyId,
            state: 'GRANTED',
            revokedAt: null,
          },
          select: {
            termsEngagementType: true, termsPayRateCents: true,
            termsStatedAt: true, termsStatedById: true, termsAgreedAt: true,
          },
        })
      : Promise.resolve(null),
  ])

  // ── The header this line goes on ────────────────────────────────────
  //
  // A purchase order is a header and its lines. The header is the
  // commitment to a counterparty — who, how much, over what dates, on
  // what terms; the line is one person at one rate at one site, and
  // `SellContract` is that line. Until this was written the award made
  // the line and never the header, so `WorkOrder` had zero rows for the
  // life of the product: no ceiling for an invoice to match against, no
  // milestones, and `cron/auto-approve` reading the client's own term
  // off a row that did not exist, which is why it had approved nothing
  // since the day it was written. CLAUDE.md, 2026-09-18.
  //
  // Who is who on it, and why the award may raise it at all: the client
  // is the buyer and the supplier is the seller, the awarding company
  // recorded it, and the permission that got this far is
  // `requirements.write` rather than `invoices.issue` — because this is
  // not somebody raising an order from the purchase orders screen. It is
  // the paper consequence of the award they just made, and the ceiling
  // on it is the one their own approval chain already signed.
  //
  // The buy side is decided here too, one screen earlier than it used
  // to be, because whether there is a sub-vendor below decides whether
  // there is a second header at all. It is pure arithmetic over facts
  // already read.
  //
  // Hop 0 — the firm pays the person — is written only where the
  // person's own terms are already on record: an employee of this firm,
  // at the pay they are on today, or terms the firm stated on its bench
  // listing and the person agreed there. A bench listing alone is consent to be
  // marketed, never consent to be employed, so for anybody else the
  // award writes no pay line and the placement reads "Awarded, terms
  // pending" until the firm states the terms and the person agrees them
  // (`lib/award/hire-terms`, the terms page beside this route).
  const employedHere = employedCount > 0
  // The firm's own W2 pay for the person, as its record shows it: a line
  // running today, else the one that ended last (an employee between
  // projects), read by `employeePayOnRecord` so an INTERNAL award writes
  // the employment line with no order rather than leaving the placement
  // with "No buy line behind this placement".
  const currentPay = employedHere
    ? employeePayOnRecord((await prisma.buyContractCandidate.findMany({
        where: {
          personId: submission.personId,
          payRate: { gt: 0 },
          state: { in: ['ACTIVE', 'ENDED'] },
          buyContract: {
            companyId: submission.fromCompanyId,
            vendorCompanyId: null,
            contractType: 'W2',
            state: { in: ['IN_PROGRESS', 'BENCH_PAID', 'INTERNAL', 'TRAINING', 'PAUSED', 'ENDED'] },
          },
        },
        orderBy: { startDate: 'desc' },
        take: 20,
        select: { payRate: true, state: true, startDate: true, endDate: true, buyContract: { select: { state: true } } },
      })).map((c) => ({ payRateCents: c.payRate, lineState: c.buyContract.state, candidateState: c.state, startDate: c.startDate, endDate: c.endDate })))
    : null

  const onListing = listing
    ? listingTerms({
        engagementType: listing.termsEngagementType,
        payRateCents: listing.termsPayRateCents,
        statedAt: listing.termsStatedAt,
        statedById: listing.termsStatedById,
        agreedAt: listing.termsAgreedAt,
        personName: submission.person.name,
        firmName: submission.fromCompany.name,
        ownCompany: submission.person.consultant?.ownCompany ?? null,
      })
    : null
  const agreedOnListing = onListing?.state === 'AGREED' ? onListing : null

  const buy = buySide({
    awardedCompanyId: submission.fromCompanyId,
    suppliedByCompanyId: suppliedBy?.fromCompanyId ?? null,
    suppliedRateCents: suppliedBy?.rate ?? null,
    employedByAwardedFirm: employedHere,
    currentPayCents: currentPay?.cents ?? null,
    payFromLineEndedOn: currentPay?.endedOn ?? null,
    agreedOnListing: agreedOnListing
      ? {
          contractType: agreedOnListing.terms.contractType,
          vendorCompanyId: agreedOnListing.terms.vendorCompanyId,
          payRateCents: agreedOnListing.terms.payRateCents,
          says: agreedOnListing.says,
        }
      : null,
  })

  // What the client's order may authorize in total. The requisition's
  // own approved value, extended over its term and rounded up to the
  // thousand — the rule and the arithmetic are in `lib/award`, and the
  // arithmetic is `annualValue`, which is the same function that decided
  // who had to approve the requisition in the first place. Null where
  // nothing supports a figure, and then no order is raised: a ceiling
  // nobody can stand behind is worse than none, because an invoice would
  // be matched against a number nobody chose.
  const ceiling = orderCeiling({
    budgetCents: req.budgetCents,
    billMaxCents: req.billMax,
    headcount: req.headcount,
    months: req.months,
    hoursPerWeek: req.hoursPerWeek,
    awardedRateCents: awardedRate,
    annualValue,
  })

  // The agreement under our own order to a sub-vendor, where there is
  // one. Read, never created: papering our relationship with a supplier
  // is the supplier desk's act, not a side effect of a client's award.
  const buyAgreement = buy.vendorCompanyId && !buy.hopZero
    ? await prisma.masterAgreement.findFirst({
        where: { vendorId: buy.vendorCompanyId, clientId: submission.fromCompanyId },
        select: { id: true, paymentTerms: true, currency: true },
      })
    : null

  // What we pay down the chain, valued the same way. The client's
  // ceiling is what the client authorized; ours to a sub-vendor is our
  // own money and is never the client's number.
  // Not at hop 0: a person paid through their own company is paid on the
  // terms they agreed, not on a purchase order raised to them.
  const buyCeiling = buy.write && buy.vendorCompanyId && !buy.hopZero
    ? orderCeiling({
        budgetCents: null,
        billMaxCents: buy.payRateCents,
        headcount: 1,
        months: req.months,
        hoursPerWeek: req.hoursPerWeek,
        awardedRateCents: buy.payRateCents,
        annualValue,
      })
    : null

  const result = await prisma.$transaction(async (tx) => {
    // One open order per buyer-and-seller pair: found, or raised with
    // this line. `order-header.ts`, beside this route, because the
    // convert path creates the same pair and a second implementation of
    // this rule would quietly raise a second document.

    // The client's order to the supplier. Raised only where a ceiling
    // could be stated at all.
    const sellHeader = ceiling
      ? await headerFor(tx, {
          buyerId: payerId,
          sellerId: submission.fromCompanyId,
          // Whoever awarded typed it in. Ordinarily the buyer; on a
          // three-party placement the company that raised the
          // requisition, which the column exists to record.
          recordedById: desk?.companyId ?? payerId,
          title: `Contingent staffing — ${submission.fromCompany.name}`,
          amountDollars: ceiling.dollars,
          currency: terms.currency.value,
          paymentTerms: terms.paymentTermsDays.value,
          msaId: agreement?.id ?? null,
          engagementId: engagement.id,
          shipToId: site?.id ?? null,
          start, end,
        })
      : null

    // The line takes its rhythm and its terms from the header it is on,
    // but only where this award raised that header. Joining an order
    // somebody else raised is not license to rewrite a term they agreed:
    // where the two differ, the line keeps what the agreement cascade
    // gave it and the difference is written down below, in words, rather
    // than silently resolved in favor of whichever row was read last.
    const lineTerms = lineTermsFrom(sellHeader, terms.paymentTermsDays.value)

    // The contract carries the demand-side coding forward. This is the
    // whole point: an invoice raised in four months matches a purchase
    // order because the award attached one, not because somebody
    // remembered to.
    const contract = await tx.sellContract.create({
      data: {
        companyId: submission.fromCompanyId,   // the vendor supplying
        clientCompanyId: payerId,              // who gets the invoice
        // Where the work actually is, when anybody knows. Null means the
        // payer's own site; it used to be set to the payer unconditionally,
        // which made every three-party placement look direct.
        endClientCompanyId: req.endClientCompanyId,
        // The placement is at the job's site, so its week follows that
        // site's days off and time zone and the region reads it under its
        // own. Null where the job names none, as every older job does.
        workLocationId: req.locationId ?? null,
        engagementId: engagement.id,
        // Null where the two firms have no agreement, which is ordinary:
        // the order authorizes the spend and the line carries the rate.
        msaId: agreement?.id ?? null,
        personId: submission.personId,
        requirementId: req.id,
        hiringManagerId: req.raisedById,
        orgUnitId: req.orgUnitId,
        billRate: awardedRate,
        // Copied from the role, not read through it. A contract carries
        // its rate; it carries its overtime terms the same way, so
        // editing the requisition later cannot reprice a live week.
        overtimeAfterHours: req.overtimeAfterHours ?? null,
        overtimeMultiplierBps: req.overtimeMultiplierBps ?? 15_000,
        billCurrency: terms.currency.value,
        // ── The line, on its header ──────────────────────────────────
        //
        // Four of the six fields that sit on both rows, written from the
        // order this line hangs on so they cannot disagree on the day
        // they are made. The other two are the dates, which are not
        // copies: a header covers several lines and outlives each of
        // them, so the line's dates sit inside the header's window
        // rather than equalling it.
        ...lineTerms,
        workOrderId: sellHeader?.id ?? null,
        state: 'DRAFT',
        startDate: start,
        endDate: end,
      },
    })

    // ── The other half of the deal ──────────────────────────────────
    //
    // Awarding created a sell contract and nothing else, so every
    // placement had a price and no cost. Profitability then read the
    // missing pay rate as zero and reported a hundred per cent margin
    // on the whole book — confidently wrong, and it looks like good
    // news, which is the kind nobody audits.
    //
    // You cannot place somebody without knowing what you pay them, so
    // the buy side is raised here. Where the submission came from
    // another firm, what they asked for IS the cost — that is the whole
    // arrangement, and defaulting to it is right rather than lazy.
    //
    // `buy` is decided above the transaction now, because whether there
    // is a sub-vendor below is what decides whether this firm's own
    // order to that sub-vendor exists at all.

    // ── Our own order to the sub-vendor, where there is one ──────────
    //
    // Only where we buy from another firm. A W2 line hangs on no order:
    // you do not raise a purchase order to your own employee, which is
    // the reason `BuyContract.workOrderId` is nullable and why
    // `POST /api/contracts` refuses a W2 carrying one. An employee is
    // not a supplier, and an order is a thing you raise to a supplier.
    //
    // Null too where nobody has said what we pay yet: an order needs a
    // ceiling, and a ceiling over a pay rate nobody has agreed is a
    // number invented on the way past. The supplier desk raises it from
    // the purchase orders screen when the rate is settled.
    const buyHeader = buy.write && buy.vendorCompanyId && buyCeiling
      ? await headerFor(tx, {
          buyerId: submission.fromCompanyId,
          sellerId: buy.vendorCompanyId,
          // Our own order, recorded by us. The client that awarded has
          // no part in what we pay below us and never sees this row.
          recordedById: submission.fromCompanyId,
          title: `Subcontract — ${req.title}`,
          amountDollars: buyCeiling.dollars,
          currency: terms.currency.value,
          // Our agreement with that supplier where we have one, and the
          // client's terms otherwise — never a third number.
          paymentTerms: buyAgreement?.paymentTerms ?? terms.paymentTermsDays.value,
          msaId: buyAgreement?.id ?? null,
          // The engagement above is the client's deal, not this one.
          engagementId: null,
          shipToId: site?.id ?? null,
          start, end,
        })
      : null

    // No line at all where the award has no rate to write — never a $0
    // line standing in for one (see `buySide`).
    const buyContract = buy.write
      ? await tx.buyContract.create({
          data: {
            companyId: submission.fromCompanyId,
            // Null where we employ them ourselves; the supplier where we do
            // not. The model has meant this from the first commit.
            vendorCompanyId: buy.vendorCompanyId,
            payCurrency: terms.currency.value,
            contractType: buy.contractType,
            // DRAFT until somebody confirms the rate. A placement whose cost
            // nobody has agreed is not ready to pay against, and pretending
            // otherwise is how the wrong number reaches a payroll file.
            state: 'DRAFT',
            // The rung below, so the hours this firm bills for can be found
            // at all. Null on a W2 placement, where there is no rung below.
            supplierSellContractId: supplierContract?.id ?? null,
            // The header this line hangs on: our order to the sub-vendor,
            // and null for our own employee.
            workOrderId: buyHeader?.id ?? null,
            startDate: start,
            endDate: end,
          },
        })
      : null

    if (buyContract && buy.write) {
      await tx.buyContractCandidate.create({
        data: {
          buyContractId: buyContract.id,
          personId: submission.personId,
          payRate: buy.payRateCents,
          payCurrency: terms.currency.value,
          startDate: start,
          endDate: end,
        },
      })

      // The join that makes margin readable. It has existed in the schema
      // from the start and nothing ever created one.
      await tx.contractLink.create({
        data: {
          sellContractId: contract.id,
          buyContractId: buyContract.id,
          effectiveFrom: start,
          effectiveTo: end,
        },
      })

      // Terms agreed on the bench listing: the same paper the terms page
      // writes, signed on the days the two of them actually said it — the
      // firm when it stated the terms, the person when she agreed. The
      // paper holds who agreed and when; the line holds what.
      if (buy.fromListing && agreedOnListing) {
        const template =
          (await tx.docTemplate.findFirst({ where: { companyId: submission.fromCompanyId, name: TERMS_PAPER }, select: { id: true } })) ??
          (await tx.docTemplate.create({
            data: { companyId: submission.fromCompanyId, name: TERMS_PAPER, audience: 'CANDIDATE', needsSignature: true },
            select: { id: true },
          }))
        await tx.docInstance.create({
          data: {
            templateId: template.id,
            buyContractId: buyContract.id,
            subjectType: 'BUY_CONTRACT',
            subjectId: buyContract.id,
            status: 'SIGNED',
            sentAt: agreedOnListing.statedAt,
            countersignedAt: agreedOnListing.statedAt,
            countersignedById: agreedOnListing.statedById,
            signedAt: agreedOnListing.agreedAt,
            signedById: submission.personId,
            note: agreedOnListing.says,
          },
        })
      }
    }

    // Its due dates. The contract-creating route wrote them and this
    // one did not, so a placement made the way a client actually makes
    // one — by awarding — had no hours due, no pay day and no invoice
    // date, and its thread read "no cycles have been generated". Same
    // helper the seeds use; no end date, no cycles, which is the rule.
    const cycles = await writeCyclesFor(tx, {
      sell: { id: contract.id, startDate: start, endDate: end },
      // No buy line yet means no pay or vendor-bill dates yet: they are
      // written when the terms are, from the terms page.
      buy: buyContract && buy.write
        ? { id: buyContract.id, contractType: buy.contractType, vendorCompanyId: buy.vendorCompanyId }
        : null,
      packId: submission.fromCompany.templatePack ?? 'US_IT',
      holidays,
      // A start marked as already under way lies behind the award; its
      // dates do not. Nothing falls due before the award day, and the
      // week that ended just before it still gets its reminder.
      noneDueBefore: noneDueBeforeAward(awardedAt),
    })

    // The other direction. This award has just created a sell contract
    // for a firm that somebody above may already have raised a buy
    // contract against — the client awarded first and the prime settled
    // with its sub afterwards, which is the ordinary order of events.
    // The edge is completed here rather than left null, because a null
    // there means "we employ them" and this is the case where we do not.
    const above = await tx.submission.findMany({
      where: { parentSubmissionId: id, status: 'PLACED' },
      select: { fromCompanyId: true, requirementId: true },
    })
    for (const hop of above) {
      const theirSell = await tx.sellContract.findFirst({
        where: {
          companyId: hop.fromCompanyId,
          personId: submission.personId,
          requirementId: hop.requirementId,
        },
        select: { buyLinks: { select: { buyContractId: true } } },
      })
      for (const link of theirSell?.buyLinks ?? []) {
        await tx.buyContract.updateMany({
          where: { id: link.buyContractId, supplierSellContractId: null },
          data: { supplierSellContractId: contract.id },
        })
      }
    }

    // Cost coding, so spend reconciles against the budget that approved it.
    if (req.costCenterId) {
      await tx.contractCostAllocation.create({
        data: { sellContractId: contract.id, costCenterId: req.costCenterId, shareBps: 10_000 },
      })
    }

    // Stamped here, not inferred later. How long a client takes to decide
    // is the number a supplier cares about most.
    await tx.submission.update({ where: { id }, data: { status: 'PLACED', decidedAt: new Date() } })

    let standDown = 0
    let passedOver = 0

    // The last seat closes the requisition, and everyone still working it is
    // stood down rather than left guessing.
    if (decision.fillsRequisition) {
      // Filled is a placement's word; the requirement is put away with
      // that as its reason, and found under Archived — not under a tab
      // of its own.
      await tx.requirement.update({ where: { id: req.id }, data: { status: 'FILLED', archivedAt: new Date() } })

      const others = await tx.submission.updateMany({
        where: { requirementId: req.id, status: { notIn: ['PLACED', 'REJECTED', 'WITHDRAWN', 'NOT_SELECTED'] } },
        // Being stood down is a decision too, and the slowest ones are
        // exactly the cases a supplier wants counted. It carries its
        // reason as a code, like every other ending: somebody else got
        // the seat, which does not count against the supplier's bar.
        data: {
          status: 'NOT_SELECTED',
          decidedAt: new Date(),
          rejectReason: STOOD_DOWN_REASON,
          rejectNote: `${submission.person.name} was placed on ${req.title}.`,
          rejectedAt: new Date(),
        },
      })
      passedOver = others.count

      const stood = await tx.requirementInvitation.updateMany({
        where: { requirementId: req.id, status: { in: ['SENT', 'ACCEPTED'] } },
        data: { status: 'CLOSED' },
      })
      standDown = stood.count
    }

    // Whether the line and the header it landed on say the same thing.
    //
    // Four fields, not six: the rhythm and the net days are the
    // document's and the dates are the line's (ratified 2026-09-19), so
    // a line ending before its order is ordinary and a line running
    // past it is reported rather than trimmed. Both sides are read
    // through money's one door, which translates the two vocabularies —
    // a header saying CONTRACT_START beside a line saying CONTRACT is
    // one answer, not two.
    //
    // Empty where this award raised the header, because both came from
    // one computation; a sentence each where the line joined an order
    // somebody else raised on other terms, so the difference is said out
    // loud instead of being discovered on an invoice.
    const lineCheck = lineAgreesWithHeader('SELL', sellHeader, {
      billFrequency: contract.billFrequency,
      billAnchor: contract.billAnchor,
      billStraddle: contract.billStraddle,
      paymentTerms: contract.paymentTerms,
      paymentTermsFrom: contract.paymentTermsFrom,
      startDate: contract.startDate,
      endDate: contract.endDate,
    })

    // The interviews this award makes pointless. The placed person's own
    // open rounds always; everybody else's once the job is filled. Called
    // off in the same transaction as the award, so no reader ever sees a
    // filled job with rounds still "in all three diaries".
    const rounds = await tx.interview.findMany({
      where: { submission: { requirementId: req.id }, state: { in: [...OPEN_ROUND_STATES] } },
      select: { id: true, submissionId: true, state: true },
    })
    const calledOff: RoundToCallOff[] = roundsToCallOff(rounds, {
      placedSubmissionId: id,
      placedName: submission.person.name,
      roleTitle: req.title,
      fills: decision.fillsRequisition,
    })
    for (const r of calledOff) {
      await tx.interview.update({
        where: { id: r.id },
        data: { state: 'CANCELLED', cancelledAt: new Date(), cancelledReason: r.reason },
      })
    }

    return { contract, buyContract, standDown, passedOver, cycles, sellHeader, buyHeader, lineCheck, calledOff }
  })

  // The firm's default commissions on the two lines the award wrote
  // (CLAUDE.md, "Commission is an object on the sell line and on the buy
  // line"): recruiting on the buy line, earned by whoever put the person
  // forward; sales on the sell line, earned by the job's owner or the
  // account manager on the client relationship. The shipped default is
  // none, so most awards write nothing; a missing person or rate is said
  // in the result below and never refuses the award.
  const commissions = await awardCommissions({
    sellingFirmId: submission.fromCompanyId,
    clientFirmId: submission.toCompanyId,
    sellContractId: result.contract.id,
    buyContractId: result.buyContract?.id ?? null,
    startDate: start,
    submittedById: submission.submittedById ?? null,
    job: { ownerId: req.ownerId ?? null, raisedById: req.raisedById ?? null },
    setById: caller.person.id,
  })

  // Everybody who was going to be in each room, on their own channel —
  // the supplier's desks in the app, the candidate by email — in the
  // same words the round now carries. Recorded on the award's own log
  // row below: calling the rounds off is part of the person's award, not
  // something the system decided by itself.
  for (const r of result.calledOff) void tell('CANCELLED', r.id, { reason: r.reason })
  // The supplier of a candidate who never reached an interview is told
  // too, that the job was filled (`lib/notify/not-chosen`).
  void tellNotChosen(id)

  // ── The cost object ─────────────────────────────────────────────────
  //
  // Opened here so both sides of the deal land on the same order from the
  // first day. A requisition for six people is one piece of work with six
  // consultants on it — the case the old spreadsheet could not add up,
  // because the customer lived inside the consultant's name.
  //
  // ── After the commit, every independent step at once ────────────────
  //
  // The cost object, the holds going back, the rounds held, the terms on
  // record, the supplier's seats, whether this rung was sent on, the
  // chain below and the site the person works at: none waits on another,
  // and each was awaited in turn (simulation, 2026-10-20: the award was
  // the heaviest press, p95 2.34s at a hundred placements).
  const seatsAt = (companyId: string) =>
    prisma.context.findMany({
      where: { companyId, revokedAt: null, type: 'EMPLOYEE' },
      select: {
        personId: true,
        person: { select: { name: true } },
        role: { select: { name: true, permissions: true } },
      },
    })
  const [orderId, , roundsHeld, termsByContract, seats, onward, below, personSite] = await Promise.all([
    orderFor(result.contract.id),
    // The hold has done its job. Ending it matters as much as taking it:
    // a placed consultant who is still held cannot be put forward by
    // anybody for a second role at the same client, including by the
    // agency that placed them under a different listing.
    //
    // Everybody who was holding them here, not only the winner — the
    // ones who lost have plainly stopped trying.
    releaseAllAt({
      personId: submission.personId,
      clientCompanyId: clientOf(req),
      reason: 'They were placed at this client, so every hold here went back.',
    }),
    // Whether anybody met the person before placing them. The founder has
    // not decided whether placing without an interview is allowed with a
    // record or refused (decision 4 of the 2026-10-05 audit), so nothing
    // is refused here — but the record is kept on the award's own row,
    // where the answer will be read from either way.
    prisma.interview.count({ where: { submissionId: id, state: 'DONE' } }),
    // The one status every screen reads, for the line just written.
    termsOnRecordFor([result.contract.id]),
    seatsAt(submission.fromCompanyId),
    prisma.submission.count({ where: { parentSubmissionId: id } }),
    chainBelow(submission.parentSubmissionId),
    prisma.company.findUnique({
      where: { id: req.endClientCompanyId ?? req.companyId },
      select: { name: true },
    }),
  ])
  if (orderId && result.buyContract) {
    await prisma.buyContract.update({
      where: { id: result.buyContract.id },
      // The project order, which is what orderFor opens and returns.
      //
      // Written to internalOrderId, which is the *client's* own coding
      // and a different table entirely, this violated the foreign key
      // and threw — after the transaction above had already committed.
      // So every award through this route returned a 500 to the person
      // who pressed the button while quietly having placed somebody.
      data: { projectOrderId: orderId },
    })
  }

  await prisma.automationLog.create({
    data: {
      companyId: req.companyId,
      action: 'CANDIDATE_AWARDED',
      summary: `${submission.person.name} placed on ${req.title} at $${Math.round(awardedRate / 100)}/hr via ${submission.fromCompany.name}`,
      reason: past ? `${decision.summary} ${past.says} Reason given: ${limitReason}` : decision.summary,
      payload: {
        submissionId: id,
        // Booked past the time limit on a warning, with the reason given.
        ...(past ? { timeLimit: { says: past.says, reason: limitReason } } : {}),
        requirementId: req.id,
        contractId: result.contract.id,
        rate: awardedRate,
        checks: decision.checks as any,
        seatsAfter: decision.seatsAfter,
        costCenter: req.costCenter?.code ?? null,
        cycles: { sell: result.cycles.sell, buy: result.cycles.buy },
        // The paper the award raised, and the number on it. A ceiling is
        // money, so it carries where it came from — never a bare figure.
        order: result.sellHeader
          ? {
              workOrderId: result.sellHeader.id,
              number: result.sellHeader.number,
              raised: result.sellHeader.raised,
              ceilingDollars: ceiling?.dollars ?? null,
              ceilingBasis: ceiling?.basis ?? null,
              says: ceiling?.says ?? null,
            }
          : null,
        // Never the prime's order to its sub: this row is in the client's
        // log, and a sub-vendor's order, like its name, is the prime's to
        // keep. The prime reads its own order in its own log, below.
        lineDisagreesWithOrder: result.lineCheck.differences,
        lineOutsideOrderWindow: result.lineCheck.outsideOrderWindow,
        // The rounds the award called off, each with the sentence every
        // party in it was told. A called-off round is not put back; a
        // new one can be proposed.
        interviewsCalledOff: result.calledOff as any,
        candidatesStoodDown: { count: result.passedOver, reason: STOOD_DOWN_REASON },
        // No interview held is kept as a fact, never as a refusal yet.
        interviews: { held: roundsHeld, placedWithoutInterview: roundsHeld === 0 },
        // A start before the award, with the awarder's own reason.
        startedBeforeAward: begins.underWay,
        // The pay line, or why there is none: a person's own terms are
        // theirs to agree, never the award's to invent.
        payLine: buy.write
          ? { written: true, says: buy.says }
          : { written: false, says: buy.says },
      },
      // Reversible only until the person actually starts.
      reversible: true,
    },
  })

  // ── The order is paper, so it is logged as paper ────────────────────
  //
  // Its own line in the client's automation log, in the words an AP desk
  // uses: a number, a ceiling and who it authorizes. The award above is
  // about a person; this is about money, and somebody auditing the
  // ceiling should not have to read a placement record to find it.
  if (result.sellHeader?.raised && ceiling) {
    await prisma.automationLog.create({
      data: {
        companyId: payerId,
        action: 'PURCHASE_ORDER_RAISED',
        summary:
          `${result.sellHeader.number} — $${ceiling.dollars.toLocaleString()} authorized to ` +
          `${submission.fromCompany.name}, with ${submission.person.name} as its first line`,
        reason: ceiling.says,
        payload: {
          workOrderId: result.sellHeader.id,
          number: result.sellHeader.number,
          supplierId: submission.fromCompanyId,
          amount: ceiling.dollars,
          basis: ceiling.basis,
          requirementId: req.id,
          contractId: result.contract.id,
        },
        reversible: true,
      },
    })

    void emit({
      type: 'purchase_order.raised',
      companyId: payerId,
      subjectType: 'WorkOrder',
      subjectId: result.sellHeader.id,
      actorPersonId: caller.person.id,
      payload: {
        number: result.sellHeader.number,
        supplierCompanyId: submission.fromCompanyId,
        supplierName: submission.fromCompany.name,
        amount: ceiling.dollars,
        currency: terms.currency.value,
        startDate: result.sellHeader.startDate.toISOString(),
        endDate: result.sellHeader.endDate?.toISOString() ?? null,
        contractsAttached: 1,
        raisedByAward: true,
        ceilingBasis: ceiling.basis,
      },
    })
  }

  // A line that joined an open order whose dates do not cover it: said,
  // never a second order (the Tapin walk, 2026-10-29). The client's own
  // order in its own log; the order below in the firm that raised it,
  // never the client's, because what a prime buys below is not the
  // client's to read.
  for (const [header, companyId, below] of [
    [result.sellHeader, payerId, false],
    [result.buyHeader, submission.fromCompanyId, true],
  ] as const) {
    // The client's own order is in its award row above; it is said again
    // only where the line runs outside it. The prime's order to its sub is
    // in no row the client reads, so the prime is told of every line the
    // award adds to it, here, in its own log.
    if (!header || header.raised || (!header.outside && !below)) continue
    await prisma.automationLog.create({
      data: {
        companyId,
        action: 'PURCHASE_ORDER_CHANGED',
        summary: `${header.number} — a line for ${submission.person.name} added by the award`,
        reason: header.outside ?? header.says,
        payload: { workOrderId: header.id, number: header.number, requirementId: req.id, outsideOrderWindow: Boolean(header.outside) },
        reversible: true,
      },
    })
  }

  // The order below, where this firm bought from a sub-vendor. Logged
  // against the firm that raised it, never against the client — what a
  // prime pays its sub is not the client's to read.
  if (result.buyHeader?.raised && buyCeiling) {
    await prisma.automationLog.create({
      data: {
        companyId: submission.fromCompanyId,
        action: 'PURCHASE_ORDER_RAISED',
        summary:
          `${result.buyHeader.number} — $${buyCeiling.dollars.toLocaleString()} authorized to the supplier of ` +
          `${submission.person.name}`,
        reason: buyCeiling.says,
        payload: {
          workOrderId: result.buyHeader.id,
          number: result.buyHeader.number,
          supplierId: buy.vendorCompanyId,
          amount: buyCeiling.dollars,
          basis: buyCeiling.basis,
          buyContractId: result.buyContract?.id ?? null,
        },
        reversible: true,
      },
    })
  }

  void emit({
    type: 'submission.awarded',
    companyId: req.companyId,
    subjectType: 'Submission',
    subjectId: id,
    actorPersonId: caller.person.id,
    payload: {
      requirementId: req.id,
      contractId: result.contract.id,
      personId: submission.personId,
      personName: submission.person.name,
      vendorCompanyId: submission.fromCompanyId,
      rateCents: awardedRate,
      seatsAfter: decision.seatsAfter,
      costCenterCode: req.costCenter?.code ?? null,
      paymentTermsDays: terms.paymentTermsDays.value,
      // Where the terms came from, so a query about an invoice due date
      // names the level to fix rather than the invoice.
      paymentTermsFrom: terms.paymentTermsDays.source,
      currency: terms.currency.value,
    },
  })

  void emit({
    type: 'contract.created',
    companyId: req.companyId,
    subjectType: 'SellContract',
    subjectId: result.contract.id,
    actorPersonId: caller.person.id,
    payload: {
      fromSubmissionId: id,
      requirementId: req.id,
      personId: submission.personId,
      rateCents: awardedRate,
    },
  })

  // Tell whoever raised it, and the vendor who won it.
  if (req.raisedById) {
    notify({
      personId: req.raisedById,
      companyId: req.companyId,
      type: 'SYSTEM',
      title: `${submission.person.name} placed on ${req.title}`,
      body: decision.fillsRequisition
        ? 'This fills the job. The other vendors have been stood down.'
        : `${decision.seatsAfter} position${decision.seatsAfter === 1 ? '' : 's'} still open.`,
      entityId: req.id,
      data: { requirementId: req.id, contractId: result.contract.id },
    })
  }

  // ── The chain under this award ──────────────────────────────────────
  //
  // Every submission below this one, nearest first (`chainBelow`, read
  // above): the firm that sent the person to the awarded firm, the firm
  // that sent them to that one, and so on to the firm that holds the
  // person. Used three times — who is told the client chose, which firm
  // the person hears from, and where the person's own terms are agreed.
  // The submission at the bottom: the firm that holds the person, and the
  // page their own terms are agreed on.
  const bottom = below.length > 0 ? below[below.length - 1] : { id, fromName: submission.fromCompany.name }
  const termsHref = `/dashboard/submissions/${bottom.id}/terms`

  // The one status every screen reads, for the line just written.
  const termsNow = termsByContract.get(result.contract.id)
  const status = placementStatus(
    { state: result.contract.state, startDate: start, endDate: end, termsOnRecord: termsNow?.onRecord ?? false },
    new Date()
  )

  // ── The baton passes ────────────────────────────────────────────────
  //
  // The founder's question: "how will the placed transition to contract
  // from account manager to contract manager, and at what point?" Here,
  // and nowhere else. `company-defaults` already separates the desks —
  // an Account Manager submits and cannot write a contract; a Contract
  // Manager writes contracts and cannot submit — and until now the award
  // told neither. It told the client's own requisition raiser and left a
  // DRAFT contract on nobody's desk at the supplier.
  //
  // So the supplier's seats are read and split by what they may actually
  // do: whoever can paper it is asked to, by email as well as in the app,
  // and whoever sells is told it was won and who has it now. Nobody is
  // handed a job they would be refused on arrival. src/lib/papering.ts
  //
  // Told first, and awaited, because the notice travels down the chain
  // in order: the awarded firm, then each firm below it, then the person.
  // The supplier's seats were read above, with the rest.
  // The awarding firm's own order, joined though its dates do not cover
  // the line: said on the screen beside the other notes. The order below
  // is never said here, because the client reads this answer.
  const orderNotes: string[] = result.sellHeader?.outside ? [result.sellHeader.outside] : []

  const handoff = awardHandoff(
    {
      personName: submission.person.name,
      clientName: submission.toCompany.name,
      roleTitle: req.title,
      rateCents: awardedRate,
      currency: terms.currency.value,
      startDate: start,
      // This firm pays the person and nothing is on record: its contract
      // desk states the terms before anything else.
      termsHref: buy.hopZero && !buy.write ? termsHref : null,
    },
    seats.map((s) => ({
      personId: s.personId,
      personName: s.person.name,
      roleName: s.role?.name ?? null,
      permissions: s.role?.permissions ?? [],
    }))
  )

  // Each group in one statement (`notifyBulk`, the same row each), the
  // groups in order: the awarded firm, then each firm below it, then the
  // person.
  for (const notice of [handoff.toPaper, handoff.toSell]) {
    if (!notice) continue
    await notifyBulk(notice.personIds.map((personId) => ({
        personId,
        companyId: submission.fromCompanyId,
        type: 'CONTRACT',
        // Email as well as in the app. A desk that only hears when it
        // happens to open the app is a desk that hears late.
        channel: 'EMAIL',
        title: notice.title,
        body: notice.body,
        entityId: result.contract.id,
        data: {
          contractId: result.contract.id, requirementId: req.id,
          href: buy.hopZero && !buy.write ? termsHref : '/dashboard/contracts',
        },
      })))
  }

  // ── Down the chain, one hop at a time ───────────────────────────────
  //
  // Only from the top — the rung nobody sent any further, which is the
  // client's decision. Each firm below hears that its candidate was
  // chosen, for the job as it knows it, from the firm it sold to, at the
  // rate it asked; never the client's bill rate and never another rung's.
  // The selling and papering desks both hear: it is news to one and the
  // next thing to do for the other.
  const sentOnward = onward > 0
  const isTop = awardTellsThePerson({ sentOnward })
  if (isTop) {
    // Every hop's seats in one go; the hops still told in order.
    const hopSeats = await Promise.all(below.map((hop) => seatsAt(hop.fromCompanyId)))
    for (const [n, hop] of below.entries()) {
      const told = tellSelected({
        personName: submission.person.name,
        roleTitle: hop.title,
        buyerName: hop.toName,
        rateCents: hop.rate,
        currency: terms.currency.value,
      })
      const desks = hopSeats[n].filter((s) => {
        const held = s.role?.permissions ?? []
        return held.includes('*') || held.includes('submissions.create') || held.includes('assignments.write')
      })
      // One statement per hop, the hops still told in order.
      await notifyBulk(desks.map((d) => ({
        personId: d.personId,
        companyId: hop.fromCompanyId,
        type: 'SUBMISSION',
        channel: 'EMAIL',
        title: told.title,
        body: told.body,
        entityId: hop.id,
        data: { submissionId: hop.id, href: '/dashboard/submissions' },
      })))
    }
  }

  // ── The person ──────────────────────────────────────────────────────
  //
  // Told last, after every firm between them and the client. Only where
  // this is the top of the chain — the rung nobody sent any further —
  // because the award of a rung below is a prime settling with its
  // sub-vendor, and the client may not have decided yet
  // (`awardTellsThePerson`). They are told by the firm nearest them, at
  // the bottom of the chain, which is who will call, and at the site they
  // will work at, which is the end client where there is one. No rate:
  // see `tellPlaced`. Where their own terms are not on record, they are
  // told nothing starts until they agree them.
  if (isTop) {
    const placed = tellPlaced({
      siteName: personSite?.name ?? submission.toCompany.name,
      supplierName: bottom.fromName,
      roleTitle: req.title,
      termsHref: termsNow?.onRecord ? null : termsHref,
    })
    await notify({
      personId: submission.personId,
      type: 'CONTRACT',
      channel: 'EMAIL',
      title: placed.title,
      body: placed.body,
      entityId: result.contract.id,
      data: { contractId: result.contract.id, requirementId: req.id, ...(termsNow?.onRecord ? {} : { href: termsHref }) },
    })
  }

  return NextResponse.json(
    {
      data: {
        contractId: result.contract.id,
        person: submission.person,
        vendor: submission.fromCompany,
        rate: awardedRate / 100,
        startDate: start.toISOString().slice(0, 10),
        // One word for the placement, the same one every screen reads.
        placement: { status: status.status, word: status.word },
        // The person's own terms: on record, or what is missing and where
        // it is agreed.
        terms: {
          onRecord: termsNow?.onRecord ?? false,
          says: termsNow?.says ?? buy.says,
          href: termsNow?.onRecord ? null : termsHref,
        },
        startedBeforeAward: begins.underWay,
        seatsAfter: decision.seatsAfter,
        requisitionFilled: decision.fillsRequisition,
        vendorsStoodDown: result.standDown,
        candidatesPassedOver: result.passedOver,
        costCenter: req.costCenter?.code ?? null,
        // ── The paper the award raised ─────────────────────────────────
        //
        // The client reads this row as its purchase order and the
        // supplier reads the same row as its sales order, which is why
        // both numbers are here and neither is called a "work order" on
        // a screen (`lib/order-naming` decides which word each reader
        // sees). The ceiling carries its basis, because a figure nobody
        // can stand behind is worse than a blank.
        order: result.sellHeader
          ? {
              id: result.sellHeader.id,
              number: result.sellHeader.number,
              raised: result.sellHeader.raised,
              says: result.sellHeader.says,
              ceiling: ceiling
                ? { amount: ceiling.dollars, currency: terms.currency.value, basis: ceiling.basis, because: ceiling.says }
                : null,
              // Said out loud rather than resolved behind somebody's
              // back. Empty on an order this award raised.
              differsFromLine: result.lineCheck.differences,
              // The line runs outside the window of the order that
              // authorizes it. Reported, never trimmed.
              outsideOrderWindow: result.lineCheck.outsideOrderWindow,
            }
          : {
              id: null,
              raised: false,
              says:
                'No ceiling could be stated — the job request carries no budget, no rate ceiling and no rate ' +
                'on the award — so no purchase order was raised. Raise one from the purchase orders screen.',
              ceiling: null,
              differsFromLine: [],
              outsideOrderWindow: false,
            },
        // Not just the number — where it came from. "Net 60, from your
        // agreement with Talvern Medical" names the document to read when
        // somebody queries a due date.
        paymentTerms: {
          days: terms.paymentTermsDays.value,
          from: terms.paymentTermsDays.source,
          because: terms.paymentTermsDays.because,
        },
        currency: terms.currency.value,
        checks: decision.checks,
        notes: [...decision.checks.filter(c => c.outcome === 'WARN').map(c => c.reason), ...orderNotes],
        interviewsCalledOff: result.calledOff.length,
        // The default commission rows written on the two lines, and a
        // sentence for each default that could not be (nobody named, no
        // buy line). Never a refusal.
        commissions,
        // Where it went next, in the supplier's own words. The award is
        // the handoff, and saying so is how a person learns the rule
        // without being trained on it.
        handoff: {
          desk: handoff.deskPhrase,
          told: (handoff.toPaper?.personIds.length ?? 0) + (handoff.toSell?.personIds.length ?? 0),
          says: handoff.says,
        },
        // The whole outcome in one paragraph, each thing once — the
        // notes are inside it, so a screen prints this and nothing more.
        message: awardSaid({
          personName: submission.person.name,
          fills: decision.fillsRequisition,
          seatsAfter: decision.seatsAfter,
          notes: [...decision.checks.filter(c => c.outcome === 'WARN').map(c => c.reason), ...orderNotes],
          passedOver: result.passedOver,
          roundsCalledOff: result.calledOff.length,
        }),
      },
    },
    { status: 201 }
  )
}

/**
 * Every submission below this one, nearest first: the firm that sent the
 * person to the awarded firm, the firm that sent them to that one, and so
 * on to the firm that holds the person. Eight hops at most — deeper is a
 * data fault, not a chain.
 */
async function chainBelow(
  parentSubmissionId: string | null
): Promise<{ id: string; fromCompanyId: string; fromName: string; toName: string; rate: number; title: string }[]> {
  const below: { id: string; fromCompanyId: string; fromName: string; toName: string; rate: number; title: string }[] = []
  let down = parentSubmissionId
  for (let hop = 0; down && hop < 8; hop++) {
    const s = await prisma.submission.findUnique({
      where: { id: down },
      select: {
        id: true, parentSubmissionId: true, fromCompanyId: true, rate: true,
        fromCompany: { select: { name: true } },
        toCompany: { select: { name: true } },
        requirement: { select: { title: true } },
      },
    })
    if (!s) break
    below.push({
      id: s.id, fromCompanyId: s.fromCompanyId, fromName: s.fromCompany.name,
      toName: s.toCompany.name, rate: s.rate, title: s.requirement.title,
    })
    down = s.parentSubmissionId
  }
  return below
}

/** The buying firm's own currency, which an accepted offer must match to carry its rate. */
async function currencyOf(companyId: string): Promise<string | null> {
  return (await prisma.company.findUnique({ where: { id: companyId }, select: { homeCurrency: true } }))?.homeCurrency ?? null
}
