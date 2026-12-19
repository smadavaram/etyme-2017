import { hopGate, hopUsed } from '@/lib/hop-approval'
import { hopNumber, recordHop, candidateSignoff } from '@/lib/hop-record'
import { NextRequest, NextResponse } from 'next/server'
import { nonSolicitOnCreate } from '@/lib/non-solicit'
import { getCallerContext } from '@/lib/api-context'
import { prisma } from '@/lib/db'
import { emit } from '@/lib/events'
import { notify } from '@/lib/notify'
import { mayForward, onwardRate, mirrorRole, type Via } from '@/lib/forwarding'
import { clientOf, takeHold } from '@/lib/holds'
import { whyNotOpen } from '../../words'
import { landingFor } from './landing'
import { actingDesk } from '@/lib/program-seat'
import { sendOnActor } from '../../row-doors'
import { recordRefusal } from '@/lib/access-log'
import { mayBePutForwardTo, readsNotClassified, NO_COMPANY_BY_THAT_ID, PUTS_FORWARD_TO } from '@/lib/supplier-list'
import { dealsWith } from '@/app/api/suppliers/direct'
import { isMine } from '@/lib/counterparty'
import { standingWith } from '@/app/api/companies/positions'

/**
 * POST /api/submissions/:id/forward
 *
 * Send a candidate onward to the client, or to the next party up the
 * chain.
 *
 * This is the state 2017 called client_submission and this build was
 * missing entirely. Without it nobody can answer the question every
 * consultant asks — have they actually submitted me, or am I sitting in a
 * spreadsheet — and the sub-vendor who put them forward cannot tell
 * whether the prime forwarded them or sat on them.
 *
 * Three ways, exactly as 2017 had them:
 *
 *   ONWARD  the next party is on Etyme, so the hop becomes a real
 *           submission with its own rate and its own decision
 *   EMAIL   they are not, so it is recorded as emailed, to whom and when
 *   neither refused loudly — "No valid client email found" — because a
 *           candidate lost in a queue nobody is watching is worse than an
 *           error somebody has to read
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
  const via: Via = body.via === 'EMAIL' ? 'EMAIL' : 'ONWARD'

  const submission = await prisma.submission.findUnique({
    where: { id },
    select: {
      id: true, fromCompanyId: true, toCompanyId: true, status: true,
      rate: true, forwardedAt: true, personId: true, requirementId: true,
      kind: true, contractType: true,
      person: { select: { name: true } },
      fromCompany: { select: { name: true } },
      requirement: {
        select: {
          id: true, title: true, companyId: true, endClientCompanyId: true,
          openingId: true, skills: true, location: true, locationId: true, mirroredFromId: true,
        },
      },
    },
  })

  if (!submission) {
    return NextResponse.json(
      { error: { code: 'NOT_FOUND', message: 'No submission by that id.' } },
      { status: 404 }
    )
  }

  // The actor the list route judges "Send on" by too (`sendOnActor`),
  // so the button and this refusal cannot disagree; the kind and name
  // let a refusal say who at that firm may send a candidate on.
  const verdict = mayForward(
    sendOnActor({
      companyId: desk?.companyId,
      companyName: desk?.companyName ?? caller.company?.name ?? null,
      permissions: deskPermissions,
      kind: desk?.seat ? desk.seat.clientCompany.kind : caller.company?.kind ?? null,
    }),
    {
      id: submission.id,
      fromCompanyId: submission.fromCompanyId,
      toCompanyId: submission.toCompanyId,
      status: submission.status,
      rateCents: submission.rate,
      forwardedAt: submission.forwardedAt,
    },
    { via, companyId: body.toCompanyId ?? null, email: body.email ?? null, rateCents: body.rate ?? null }
  )

  if (!verdict.ok) {
    return NextResponse.json(
      { error: { code: verdict.code, message: verdict.message } },
      { status: verdict.code === 'NO_PERMISSION' || verdict.code === 'NOT_YOURS' ? 403 : 409 }
    )
  }

  const rate = onwardRate(
    { ...submission, rateCents: submission.rate } as never,
    { via, rateCents: body.rate ?? null }
  )
  // ── Her yes to this hop (decision 215, release 2) ──
  // One named next firm, one job, not run out. Without it she is asked
  // and nothing is sent; her own employer staffing her is the exception,
  // the employment being that consent. Asked only once the hop would
  // otherwise go, so she is never asked about a send that is refused
  // for another reason. `lib/hop-approval`.
  let hopId: string | null = null
  let herEmployer = false
  const herYesToThisHop = async (next: { id: string | null; name: string }): Promise<NextResponse | null> => {
    const employsHer = await prisma.context.findFirst({
      where: {
        personId: submission.personId, companyId: desk!.companyId, type: 'EMPLOYEE', revokedAt: null, suspendedAt: null,
        OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
      },
      select: { id: true },
    })
    if (employsHer) { herEmployer = true; return null }
    const gate = await hopGate({
      personId: submission.personId,
      fromCompanyId: desk!.companyId,
      toCompanyId: next.id,
      toEmail: next.id ? null : String(body.email ?? ''),
      requirementId: submission.requirementId,
      askedById: caller.person.id,
      names: { person: submission.person.name, fromFirm: desk!.companyName, nextFirm: next.name, job: submission.requirement.title },
    })
    if (gate.ok) { hopId = gate.id; return null }
    await recordRefusal([{ personId: submission.personId }], {
      actorPersonId: caller.person.id,
      actorCompanyId: desk!.companyId,
      action: 'SUBMIT',
      reason: gate.message,
    })
    return NextResponse.json({ error: { code: gate.code, message: gate.message } }, { status: 409 })
  }
  if (via === 'EMAIL') {
    const stop = await herYesToThisHop({ id: null, name: String(body.email ?? '') })
    if (stop) return stop
  }

  const now = new Date()
  let childId: string | null = null
  let toName = body.email as string | null

  if (via === 'ONWARD') {
    const destination = await prisma.company.findUnique({
      where: { id: body.toCompanyId },
      select: { id: true, name: true, kind: true, claimedAt: true, listedById: true },
    })
    if (!destination) {
      // Logged as the refusal of a firm with no dealing is, so the two
      // read alike in the log as on the screen.
      await recordRefusal([{ companyId: desk!.companyId }], {
        actorPersonId: caller.person.id,
        actorCompanyId: desk!.companyId,
        action: 'CONTRACT_VIEW',
        reason: `Refused to send ${submission.person.name} on to a company id that is not on Etyme: ${NO_COMPANY_BY_THAT_ID}`,
      })
      return NextResponse.json(
        { error: { code: 'NOWHERE_TO_SEND', message: NO_COMPANY_BY_THAT_ID } },
        { status: 404 }
      )
    }

    // ── Only up to a firm this firm deals with ─────────────────────────
    //
    // Review, 2026-11-13: sending on writes on the destination's books (a
    // submission, and where it sent nothing a copy of the role, open and
    // approved) and tells its people the candidate's name. So a person
    // goes up only to a firm that sent this firm the job, or that this
    // firm deals with (`dealsWith`: its own register as a client, prime or
    // MSP, an agreement, the firm's register naming it, an order, a
    // contract, or a job either way). Any other firm on Etyme is answered
    // exactly as an id that is not there, logged before the reply. A
    // company this firm recorded itself is its own list's to decide, below.
    if (!isMine(destination, desk!.companyId)) {
      const dealt = await dealsWith(desk!.companyId, [destination.id], PUTS_FORWARD_TO)
      if (!dealt.has(destination.id)) {
        await recordRefusal([{ companyId: destination.id }], {
          actorPersonId: caller.person.id,
          actorCompanyId: desk!.companyId,
          action: 'CONTRACT_VIEW',
          reason: `Refused to send ${submission.person.name} on to ${destination.name}, a firm ${desk!.companyName} does not deal with: answered as no company by that id.`,
        })
        return NextResponse.json(
          { error: { code: 'NOWHERE_TO_SEND', message: NO_COMPANY_BY_THAT_ID } },
          { status: 404 }
        )
      }
    }

    // Never a company holding no position with this firm (the neutral
    // Company, 2026-11-12): a person goes up only to a firm extended to
    // Customer on this firm's register. Decided from the register, never
    // from the Kind: a record given a Kind and no position is still not a
    // customer (review, 2026-11-13). Another firm's record is never named.
    const held = await standingWith(desk!.companyId, destination)
    if (readsNotClassified(destination, held)) {
      const rows = await prisma.counterparty.findMany({
        where: { companyId: desk!.companyId, otherCompanyId: destination.id },
        select: { relationship: true },
      })
      const may = mayBePutForwardTo(destination, rows.map((r) => r.relationship), held)
      if (!may.ok) {
        const says =
          destination.listedById === desk!.companyId
            ? may.says
            : 'That company is not on your Companies list. Add it there first.'
        await recordRefusal([{ companyId: destination.id }], {
          actorPersonId: caller.person.id,
          actorCompanyId: desk!.companyId,
          action: 'CONTRACT_VIEW',
          reason: `Refused to send ${submission.person.name} on to ${destination.name}: ${says}`,
        })
        return NextResponse.json({ error: { code: 'NOT_CLASSIFIED', message: says, field: 'toCompanyId' } }, { status: 403 })
      }
    }
    toName = destination.name

    // ── Which of the destination's roles it lands on ──────────────────
    //
    // The role the destination actually sent this firm, where there is
    // one — the requisition it raised, had approved and released to us.
    // It used to be a fresh copy of our own record written onto the
    // destination's books every time, so a prime's candidate never
    // reached the client's requisition: it sat on a role the client had
    // not raised, beside the one it had. `landing.ts` says why, in order.
    const ancestors: Array<{ id: string; companyId: string }> = []
    let up = submission.requirement.mirroredFromId
    for (let hop = 0; up && hop < 5; hop++) {
      const r = await prisma.requirement.findUnique({
        where: { id: up },
        select: { id: true, companyId: true, mirroredFromId: true },
      })
      if (!r) break
      ancestors.push({ id: r.id, companyId: r.companyId })
      up = r.mirroredFromId
    }
    // Every role the destination sent us that we have not turned down.
    // A closed or expired invitation still names the role — landing there
    // and being told it is filled beats a copy nobody will ever read.
    const sent = await prisma.requirementInvitation.findMany({
      where: {
        toCompanyId: desk!.companyId,
        status: { not: 'DECLINED' },
        requirement: { companyId: destination.id },
      },
      select: { requirementId: true, requirement: { select: { title: true } } },
      orderBy: { createdAt: 'desc' },
    })
    const landing = landingFor({
      destinationName: destination.name,
      destinationId: destination.id,
      source: { id: submission.requirement.id, title: submission.requirement.title },
      ancestors,
      sent: sent.map((i) => ({ requirementId: i.requirementId, title: i.requirement.title })),
      requested: typeof body.requirementId === 'string' ? body.requirementId : null,
    })
    if (landing.kind === 'REFUSE') {
      return NextResponse.json(
        { error: { code: 'NOT_SENT_TO_YOU', message: landing.says } },
        { status: 403 }
      )
    }
    if (landing.kind === 'CHOOSE') {
      return NextResponse.json(
        {
          error: {
            code: 'WHICH_ROLE',
            message: landing.says,
            field: 'requirementId',
            options: landing.options,
          },
        },
        { status: 409 }
      )
    }

    let role: { id: string }
    if (landing.kind === 'REQUISITION') {
      // The destination's own requisition, so its own door applies: open,
      // not paused, and one name once. The same words POST
      // /api/submissions uses, because it is the same door reached from
      // one rung down.
      const target = await prisma.requirement.findUniqueOrThrow({
        where: { id: landing.requirementId },
        select: {
          id: true, title: true, status: true, approvalState: true, cancelReason: true,
          company: { select: { name: true } },
        },
      })
      const shut = whyNotOpen({
        title: target.title,
        status: target.status,
        approvalState: target.approvalState,
        buyerName: target.company.name,
        cancelReason: target.cancelReason,
      })
      if (shut) return NextResponse.json({ error: shut }, { status: 409 })
      if (target.approvalState === 'PENDING_APPROVAL') {
        return NextResponse.json(
          {
            error: {
              code: 'PAUSED',
              message:
                `${target.title} is paused while ${target.company.name} re-approves the money. ` +
                'You will be told when it is open again.',
            },
          },
          { status: 409 }
        )
      }
      // First in wins, and it is news rather than a fault: the same person
      // already reached this role, from us or from somebody else.
      const already = await prisma.submission.findFirst({
        where: { requirementId: target.id, personId: submission.personId },
        select: { fromCompanyId: true },
      })
      if (already) {
        return NextResponse.json(
          {
            error: {
              code: 'ALREADY_SUBMITTED',
              message:
                already.fromCompanyId === desk!.companyId
                  ? `You already put ${submission.person.name} forward for ${target.title}.`
                  : `${submission.person.name} has already been put forward for ${target.title} by another firm. First in wins.`,
            },
          },
          { status: 409 }
        )
      }
      const stop = await herYesToThisHop({ id: destination.id, name: destination.name })
      if (stop) return stop
      role = { id: target.id }
      // Answering a role accepts the invitation, as submitting does.
      await prisma.requirementInvitation.updateMany({
        where: { requirementId: target.id, toCompanyId: desk!.companyId, status: 'SENT' },
        data: { status: 'ACCEPTED' },
      })
    } else {
      const stop = await herYesToThisHop({ id: destination.id, name: destination.name })
      if (stop) return stop
      // Nothing on the destination's books was ever sent to us, so the
      // role is written there as a copy of ours — the case the copy was
      // built for. The end client travels with it: it was read and then
      // not passed, so every copy said "direct placement".
      const mirrored = mirrorRole(
        {
          id: submission.requirement.id,
          title: submission.requirement.title,
          skills: submission.requirement.skills,
          location: submission.requirement.location,
          endClientCompanyId: submission.requirement.endClientCompanyId,
          companyId: submission.requirement.companyId,
        },
        destination.id
      )

      role =
        (await prisma.requirement.findFirst({
          where: { companyId: destination.id, mirroredFromId: submission.requirementId },
          select: { id: true },
        })) ??
        (await prisma.requirement.create({
          data: {
            companyId: mirrored.companyId,
            title: mirrored.title,
            skills: mirrored.skills,
            location: mirrored.location,
            // The client's site, carried like the end client: every rung's
            // line is at the same place, so each award writes it.
            locationId: submission.requirement.locationId,
            // Carried, not inferred. Dropping it here made every forwarded
            // role look like a direct placement one hop down, and tenure
            // then aggregated against the prime instead of the client.
            endClientCompanyId: mirrored.endClientCompanyId,
            status: 'OPEN',
            // Nobody approves a role that arrives from a supplier — the
            // budget was signed off wherever the demand started, not here.
            //
            // Left at the default of DRAFT, which is what happened, the
            // award route's own approval gate then refused every single
            // forwarded candidate with "Requisition is draft — nobody can
            // be placed against it yet". So a chain could be built all the
            // way to the client and then never closed. The manual
            // requirement path already sets this and says why; the
            // forwarding path is the same case and was missed.
            approvalState: 'AUTO_APPROVED',
            source: 'NETWORK',
            mirroredFromId: mirrored.mirroredFromRequirementId,
            openingId: submission.requirement.openingId,
          },
          select: { id: true },
        }))
    }

    // The hop is a submission of its own. Same person, a new sender, a new
    // rate, the destination's role — and a link back, so the chain can be
    // read from either end.
    const child = await prisma.submission.create({
      data: {
        requirementId: role.id,
        personId: submission.personId,
        fromCompanyId: desk!.companyId,
        toCompanyId: destination.id,
        kind: submission.kind,
        rate,
        contractType: submission.contractType,
        status: 'SUBMITTED',
        parentSubmissionId: submission.id,
        // The hop up a layer carries the non-solicit unless the firm it goes
        // to already holds her (decision 215, release 2).
        ...(await nonSolicitOnCreate(prisma, { fromCompanyId: desk!.companyId, toCompanyId: destination.id, personId: submission.personId })),
        // The seat that sent the person on: the hop is this firm's own
        // put-forward, and its recruiter is who earns its commission.
        submittedById: caller.person.id,
      },
      select: { id: true },
    })
    childId = child.id

    // Whoever now holds it should hear about it the way they hear about
    // anything else arriving.
    const receivers = await prisma.context.findMany({
      where: {
        companyId: destination.id,
        revokedAt: null,
        role: { permissions: { hasSome: ['submissions.read', '*'] } },
      },
      select: { personId: true },
      take: 5,
    })
    for (const r of receivers) {
      void notify({
        personId: r.personId,
        companyId: destination.id,
        type: 'SUBMISSION',
        title: `${submission.person.name} for ${submission.requirement.title}`,
        body: `${desk!.companyName} put ${submission.person.name} forward for ${submission.requirement.title}.`,
        entityId: child.id,
      })
    }
  }

  // Her yes is written with the hop it let through.
  if (hopId) await hopUsed([hopId], childId ?? submission.id, now)

  // The hop approves on the record (Pax, 2026-12-14): the seat that sent it,
  // and her yes or her employer. An email forward is a hop of its own,
  // written on the submission it went out from. `lib/hop-record`.
  {
    const at = childId
      ? { submissionId: childId, hop: await hopNumber(childId), fromCompanyId: desk!.companyId, toCompanyId: body.toCompanyId as string }
      : { submissionId: submission.id, hop: (await hopNumber(submission.id)) + 1, fromCompanyId: desk!.companyId, toEmail: via === 'EMAIL' ? String(body.email ?? '') : null }
    const hers = await candidateSignoff(at, hopId, herEmployer)
    await recordHop([
      { ...at, party: 'SENDER', via: 'PERSON', companyId: desk!.companyId, approvedById: caller.person.id, approvedAt: now },
      ...(hers ? [hers] : []),
    ])
  }

  await prisma.submission.update({
    where: { id: submission.id },
    data: {
      forwardedAt: now,
      forwardedVia: via,
      forwardedToEmail: via === 'EMAIL' ? body.email : null,
      forwardedById: caller.person.id,
    },
  })

  // The hold was taken when the candidate was first submitted, on the
  // strength of it reaching a client. This is the moment it actually did,
  // so a seat with no hold yet gets one now.
  if (submission.requirement.openingId || submission.requirement.companyId) {
    await takeHold({
      personId: submission.personId,
      companyId: submission.fromCompanyId,
      clientCompanyId: clientOf(submission.requirement),
      requirementId: submission.requirementId,
    }).catch(() => null)
  }

  void emit({
    type: 'submission.forwarded',
    companyId: desk!.companyId,
    subjectType: 'Submission',
    subjectId: submission.id,
    actorPersonId: caller.person.id,
    payload: { via, toCompanyId: body.toCompanyId ?? null, childId, rateCents: rate },
  })

  // The person it is about, told plainly. This is the answer to the
  // question they have been asking their agency for a fortnight.
  void notify({
    personId: submission.personId,
    type: 'SUBMISSION',
    title: `You were sent on to ${toName ?? 'the client'}`,
    body: `${desk!.companyName} sent you on to ${toName ?? 'the client'} for ${submission.requirement.title}. ${submission.fromCompany.name} put you forward to them originally.`,
    entityId: submission.id,
  })

  // And the sub-vendor who submitted them, who is owed the fact and not
  // the price.
  const senders = await prisma.context.findMany({
    where: {
      companyId: submission.fromCompanyId,
      revokedAt: null,
      role: { permissions: { hasSome: ['submissions.read', '*'] } },
    },
    select: { personId: true },
    take: 5,
  })
  for (const s of senders) {
    void notify({
      personId: s.personId,
      companyId: submission.fromCompanyId,
      type: 'SUBMISSION',
      title: `${submission.person.name} went on to ${toName ?? 'the client'}`,
      body: `${desk!.companyName} sent ${submission.person.name} on for ${submission.requirement.title}. What they are charging is theirs, and is not shown here.`,
      entityId: submission.id,
    })
  }

  return NextResponse.json({
    data: {
      id: submission.id,
      forwardedAt: now.toISOString(),
      via,
      to: toName,
      childSubmissionId: childId,
      warning: verdict.warning,
      message: verdict.note,
    },
  })
}
