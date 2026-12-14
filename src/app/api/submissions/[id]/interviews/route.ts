import { NextRequest, NextResponse } from 'next/server'
import { namesFor } from '@/lib/non-solicit'
import { getCallerContext } from '@/lib/api-context'
import { prisma } from '@/lib/db'
import { staffOnly } from '@/lib/seat'
import { hasPermission } from '@/lib/permissions'
import {
  headline, stillValid, shapeRow as shape, rowToInterview as asInterview, type Slot,
} from '@/lib/interviews'
import { tell } from '@/lib/interview-notices'
import { actingDesk } from '@/lib/program-seat'
import { reportError } from '@/lib/alerts'
import { askForNdaAtInterview } from './nda'
import { permitRefusal } from './permit'
import { recordRefusal } from '@/lib/access-log'
import { jobWorkCountry } from '@/lib/work-country'

/**
 * GET  /api/submissions/:id/interviews — the rounds so far
 * POST /api/submissions/:id/interviews — ask for one
 *
 * Both sides read this route. The client sees what they proposed; the
 * supplier sees what they have been asked to confirm. Same rows, and the
 * scoping is the whole security boundary: either party to the
 * submission, and nobody else.
 */

/** Decided, one way or the other. Nothing more is proposed on these. */
const CLOSED = ['PLACED', 'REJECTED', 'WITHDRAWN', 'NOT_SELECTED']

function party(companyId: string, sub: { toCompanyId: string | null; fromCompanyId: string }) {
  if (sub.toCompanyId === companyId) return 'CLIENT' as const
  if (sub.fromCompanyId === companyId) return 'VENDOR' as const
  return null
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error

  const notStaff = staffOnly(caller, 'Interviews')
  if (notStaff) return notStaff

  const { id } = await params
  const companyId = caller.company!.id

  const submission = await prisma.submission.findFirst({
    where: { id, OR: [{ toCompanyId: companyId }, { fromCompanyId: companyId }] },
    select: {
      id: true, toCompanyId: true, fromCompanyId: true, nonSolicitRequired: true, nonSolicitAcceptedAt: true,
      person: { select: { name: true } },
      fromCompany: { select: { name: true } },
      toCompany: { select: { name: true } },
      interviews: { orderBy: { round: 'asc' } },
    },
  })

  if (!submission) {
    return NextResponse.json(
      { error: { code: 'NOT_FOUND', message: 'No submission by that id.' } },
      { status: 404 }
    )
  }

  const now = new Date()
  const names = {
    vendor: submission.fromCompany.name,
    client: submission.toCompany?.name ?? 'the client',
    // Masked to the firm she was sent up to across a layer until it
    // accepts the non-solicit, and again once the chain ends (decision 215).
    consultant: (await namesFor(companyId, [submission]))(submission, submission.person.name, submission.fromCompany.name),
  }

  return NextResponse.json({
    data: {
      you: party(companyId, submission),
      names,
      rounds: submission.interviews.map((row) => ({
        ...shape(row),
        says: headline(asInterview(row), now, names, caller.person.timezone),
      })),
    },
  })
}

/**
 * POST — ask for an interview.
 *
 * Only the side that received the submission may ask for one. A supplier
 * booking an interview into their client's diary is not a thing that
 * happens, and building it would be building the wrong product.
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

  const notStaff = staffOnly(caller, 'Interviews')
  if (notStaff) return notStaff

  // Asking for a round is for whoever is hiring — the permission that
  // raises a requisition. Northbend's AP clerk is a party to the program
  // and saw the button; a clerk booking interviews is not a thing that
  // happens, and the refusal says who does.
  if (!hasPermission(deskPermissions, 'requirements.write')) {
    return NextResponse.json(
      {
        error: {
          code: 'NOT_HIRING',
          message:
            `Setting up an interview is for whoever is hiring at ${desk!.companyName} — ` +
            'a hiring or program manager.',
        },
      },
      { status: 403 }
    )
  }

  const { id } = await params
  const companyId = desk!.companyId
  const now = new Date()

  const submission = await prisma.submission.findFirst({
    where: { id, toCompanyId: companyId },
    select: {
      id: true, fromCompanyId: true, toCompanyId: true, screenState: true, status: true, personId: true,
      requirementId: true, nonSolicitRequired: true, nonSolicitAcceptedAt: true,
      person: { select: { name: true } },
      fromCompany: { select: { name: true } },
      requirement: { select: { workAuthRequired: true, workAuthBasis: true, workAuthCite: true } },
      interviews: { select: { round: true, state: true, outcome: true } },
    },
  })

  if (!submission) {
    return NextResponse.json(
      { error: { code: 'NOT_FOUND', message: 'No submission by that id.' } },
      { status: 404 }
    )
  }
  // How the client names her: masked until it accepts the non-solicit,
  // and again once the chain ends (decision 215). The letters to her use her name.
  const who = (await namesFor(companyId, [submission]))(submission, submission.person.name, submission.fromCompany.name)

  // Nobody gets another round once they are out of the running. The
  // list still shows them, and without this the button on a rejected
  // row books a meeting the client has already decided against.
  if (CLOSED.includes(submission.status)) {
    return NextResponse.json(
      {
        error: {
          code: 'SUBMISSION_CLOSED',
          message: `${who} is no longer in the running here.`,
        },
      },
      { status: 409 }
    )
  }

  // One round at a time. Two open rounds is two panels asking the same
  // supplier for the same person's time, and neither knows about the
  // other. A round that was called off or missed is not ahead of
  // anybody, so it does not hold the next one up.
  const open = submission.interviews.filter(
    (i) => !i.outcome && (i.state === 'PROPOSED' || i.state === 'CONFIRMED')
  )

  if (open.length > 0) {
    const ahead = Math.max(...open.map((i) => i.round))
    return NextResponse.json(
      {
        error: {
          code: 'ROUND_STILL_OPEN',
          message: `Round ${ahead} is still ahead of you. Record how it went before proposing the next.`,
        },
      },
      { status: 409 }
    )
  }

  // A round is never booked past a refusal on the permit: the same
  // sentence the put-forward and screening say (`./permit`).
  const [work, profile] = await Promise.all([
    jobWorkCountry(submission.requirementId, prisma, { personId: submission.personId }),
    prisma.consultantProfile.findUnique({
      where: { personId: submission.personId },
      select: { workAuth: true, needsSponsorship: true, needsSponsorshipSaidAt: true, needsSponsorshipQuote: true },
    }),
  ])
  const permit = permitRefusal({
    personName: who,
    workAuth: profile?.workAuth ?? null,
    needsSponsorship: profile?.needsSponsorship ?? null,
    saidAt: profile?.needsSponsorshipSaidAt ?? null,
    quote: profile?.needsSponsorshipQuote ?? null,
    job: submission.requirement,
    work,
  })
  if (permit) {
    // The permit was read to refuse, so the refusal is on the record
    // before it is sent (lib/access-log).
    await recordRefusal([submission.personId], {
      actorPersonId: caller.person.id,
      actorCompanyId: companyId,
      action: 'COMPLIANCE_CHECK',
      reason: `PERMIT_REFUSED: ${permit}`,
    })
    return NextResponse.json({ error: { code: 'PERMIT_REFUSED', message: permit } }, { status: 409 })
  }

  const body = await request.json().catch(() => ({}))

  const slots: Slot[] = (Array.isArray(body?.slots) ? body.slots : [])
    .map((s: any) => ({ start: new Date(s.start), end: new Date(s.end) }))
    .filter((s: Slot) => !isNaN(s.start.getTime()) && !isNaN(s.end.getTime()))

  // A proposal with no future slots is a message, not a booking, and
  // confirming one later produces a meeting nobody attends.
  const usable = slots.filter((s) => stillValid(s, now))

  if (usable.length === 0) {
    return NextResponse.json(
      {
        error: {
          code: 'NO_SLOTS',
          message:
            slots.length === 0
              ? 'Offer at least one time. Nobody can confirm an interview with no time on it.'
              : 'Every time you offered has already passed.',
          field: 'slots',
        },
      },
      { status: 422 }
    )
  }

  const round = Math.max(0, ...submission.interviews.map((i) => i.round)) + 1

  const created = await prisma.interview.create({
    data: {
      submissionId: submission.id,
      companyId,
      vendorId: submission.fromCompanyId,
      round,
      stage: typeof body?.stage === 'string' ? body.stage : 'TECHNICAL',
      mode: ['PHONE', 'VIDEO', 'ONSITE'].includes(body?.mode) ? body.mode : 'VIDEO',
      proposedSlots: usable.map((s) => ({ start: s.start.toISOString(), end: s.end.toISOString() })),
      durationMins: Number.isFinite(Number(body?.durationMins)) ? Number(body.durationMins) : 60,
      location: typeof body?.location === 'string' ? body.location : null,
      requestedById: caller.person.id,
      interviewers: Array.isArray(body?.interviewers) ? body.interviewers : [],
      // The side that asked has said yes by asking. Making them confirm
      // their own proposal is a click that teaches people to click.
      clientConfirmedAt: now,
    },
  })

  // Asking for an interview is the client saying this one is live. The
  // status lifecycle has named INTERVIEW since the list was written and
  // nothing ever set it, so every candidate being interviewed still read
  // as "awaiting review" to the supplier watching the same row.
  if (submission.status === 'SUBMITTED' || submission.status === 'SHORTLISTED') {
    await prisma.submission.update({
      where: { id: submission.id },
      data: { status: 'INTERVIEW' },
    })
  }

  // The supplier and the consultant have to hear about it, on whichever
  // channel is theirs. Fire-and-forget: a slow bell must not hold up the
  // booking that rang it.
  void tell('PROPOSED', created.id)

  // ── The client's NDA, where its orders ask for one ─────────────────
  //
  // Asked when the round is booked, because the interview is where the
  // candidate first hears the client's business (`./nda`). The round
  // stands whatever happens to the paper; a failure is reported and said.
  let nda: string | null = null
  try {
    nda = await askForNdaAtInterview({
      clientCompanyId: companyId,
      clientName: desk!.companyName,
      supplierCompanyId: submission.fromCompanyId,
      personId: submission.personId,
      personName: submission.person.name,
    })
  } catch (err) {
    void reportError('Asking for the NDA at interview failed', err)
    nda = `The non-disclosure agreement ${desk!.companyName}'s orders require could not be sent to ${who}. Ask for it from Paperwork.`
  }

  return NextResponse.json({
    data: {
      ...shape(created),
      nda,
      says:
        `Round ${round} proposed for ${who}. ` +
        `Waiting on the supplier and the consultant.` +
        (nda ? ` ${nda}` : ''),
    },
  })
}
