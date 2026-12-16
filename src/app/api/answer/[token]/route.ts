import { NextRequest, NextResponse } from 'next/server'
import { resumeLinkUntilFrom } from '@/lib/resume-link'
import { nonSolicitOnCreate } from '@/lib/non-solicit'
import { recordHop, candidateSignoff } from '@/lib/hop-record'
import { askHerFirst, hopUsed, NEED_HER_EMAIL_SAYS } from '@/lib/hop-approval'
import { mayClaimRecorded } from '@/lib/counterparty'
import { prisma } from '@/lib/db'
import { readCv, cvSentence } from '@/lib/cv-reader'
import { holdExpiry } from '@/lib/representation'
import { sponsorshipLine } from '@/lib/answers'
import { recordResumeEducation } from '@/lib/consultant-portfolio/education-write'

/**
 * GET  /api/answer/:token — the role, for somebody with no account
 * POST /api/answer/:token — send a CV back, still with no account
 *
 * The single most important thing about a network product: it has to be
 * worth something when only one party has joined.
 *
 * A client lists twelve suppliers. Eleven of them will never create an
 * account, and until now that meant eleven of them could not answer a
 * role — so the client's screening surfaces sat in front of an empty
 * pile and the product they were sold did not exist.
 *
 * This is the same pattern as `/packet/:token`, which already lets a
 * consultant supply documents without signing up. Moved one surface
 * across: the supplier gets an email, clicks, pastes a CV, and is done.
 * They can take the account later, or never.
 *
 * ── What the token is and is not ─────────────────────────────────────
 *
 * It is the supplier's invitation token — the same one that claims the
 * company. It proves the client sent them something. It does not prove
 * who is holding it, so this surface may only ever do the one thing a
 * forwarded link should be able to do: put a candidate forward.
 *
 * It cannot read the pile, see another supplier, see a rate band it was
 * not given, or learn anything about the client beyond the role itself.
 */

const DAY = 86_400_000

async function invited(token: string) {
  return prisma.supplierInvite.findUnique({
    where: { token },
    include: {
      company: { select: { id: true, name: true, claimedAt: true, kind: true } },
      by: { select: { id: true, name: true } },
    },
  })
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params
  const invite = await invited(token)

  if (!invite || invite.state === 'REVOKED') {
    return NextResponse.json(
      { error: { code: 'NOT_FOUND', message: 'That link is not valid any more.' } },
      { status: 404 }
    )
  }

  // Roles this supplier may answer, with the band they personally were
  // given. Never another supplier's band — that is the one number on
  // this screen that would do real damage if it leaked.
  const invitations = await prisma.requirementInvitation.findMany({
    where: {
      toCompanyId: invite.companyId,
      status: { in: ['SENT', 'ACCEPTED'] },
      requirement: { status: 'OPEN' },
    },
    select: {
      id: true, payMin: true, payMax: true, message: true, expiresAt: true,
      requirement: {
        select: {
          id: true, title: true, skills: true, location: true,
          startDate: true, months: true, workAuthRequired: true, workAuthCite: true,
        },
      },
    },
    orderBy: { createdAt: 'desc' },
  })

  // What they have already sent, so a second visit does not read as if
  // nothing happened.
  const sent = await prisma.submission.groupBy({
    by: ['requirementId'],
    where: { fromCompanyId: invite.companyId },
    _count: { _all: true },
  })
  const sentFor = new Map(sent.map((s) => [s.requirementId, s._count._all]))

  return NextResponse.json({
    data: {
      supplier: invite.company.name,
      client: invite.by.name,
      contactName: invite.contactName,
      claimed: invite.company.claimedAt != null,
      roles: invitations.map((i) => ({
        invitationId: i.id,
        title: i.requirement.title,
        skills: i.requirement.skills,
        location: i.requirement.location,
        startDate: i.requirement.startDate,
        months: i.requirement.months,
        // In words, never the column (the second screen walk, 2026-11-03).
        sponsorship: sponsorshipLine(i.requirement),
        // Their own band, and only theirs.
        band: { min: i.payMin, max: i.payMax },
        message: i.message,
        closesAt: i.expiresAt,
        alreadySent: sentFor.get(i.requirement.id) ?? 0,
      })),
      says:
        invitations.length === 0
          ? `${invite.by.name} has not sent ${invite.company.name} a job yet.`
          : invitations.length === 1
            ? `${invite.by.name} sent you one job.`
            : `${invite.by.name} sent you ${invitations.length} jobs.`,
    },
  })
}

/**
 * POST — one CV, no account.
 *
 * Does everything the signed-in route does: the person, the profile, the
 * bench listing that makes them submittable, the CV as a real resume
 * version, the right to represent, and the submission. The only
 * difference is who is asking, and that difference is recorded rather
 * than hidden.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params
  const now = new Date()
  const invite = await invited(token)

  if (!invite || invite.state === 'REVOKED') {
    return NextResponse.json(
      { error: { code: 'NOT_FOUND', message: 'That link is not valid any more.' } },
      { status: 404 }
    )
  }

  const body = await request.json().catch(() => ({}))
  const invitationId = String(body?.invitationId ?? '')

  // Scoped to invitations addressed to this supplier. A token holder
  // guessing another company's invitation id gets nothing.
  const invitation = await prisma.requirementInvitation.findFirst({
    where: { id: invitationId, toCompanyId: invite.companyId },
    include: {
      requirement: {
        select: {
          id: true, title: true, status: true,
          companyId: true, payerCompanyId: true,
        },
      },
    },
  })

  if (!invitation) {
    return NextResponse.json(
      { error: { code: 'NOT_FOUND', message: 'No job by that id was sent to you.' } },
      { status: 404 }
    )
  }

  if (invitation.requirement.status !== 'OPEN') {
    return NextResponse.json(
      {
        error: {
          code: 'CLOSED',
          message: 'That job is closed. Nothing sent now would be read.',
        },
      },
      { status: 409 }
    )
  }

  const cvText = String(body?.cv ?? '').trim()
  if (cvText.length < 60) {
    return NextResponse.json(
      { error: { code: 'NO_CV', message: 'Paste the CV — the client reads it, not the row.' } },
      { status: 422 }
    )
  }

  const read = readCv(cvText)
  const name = String(body?.name ?? read.name ?? '').trim()
  const email = String(body?.email ?? read.email ?? '').trim().toLowerCase()
  const rate = Number.isFinite(Number(body?.rateCents)) ? Number(body.rateCents) : null
  const workAuth = body?.workAuth ? String(body.workAuth) : null
  const skills: string[] = Array.isArray(body?.skills) ? body.skills : read.skills

  if (!name) {
    return NextResponse.json(
      { error: { code: 'NO_NAME', message: 'The CV did not give a name. Type it in.', field: 'name' } },
      { status: 422 }
    )
  }

  if (rate == null || rate <= 0) {
    return NextResponse.json(
      {
        error: {
          code: 'NO_RATE',
          message: 'Say what you are asking per hour. A submission with no rate does not get read.',
          field: 'rateCents',
        },
      },
      { status: 422 }
    )
  }

  if (!body?.mayRepresent) {
    return NextResponse.json(
      {
        error: {
          code: 'NO_RIGHT_TO_REPRESENT',
          message:
            'Confirm you have this person’s permission to put them forward. ' +
            'Being submitted blind is what makes consultants stop answering.',
          field: 'mayRepresent',
        },
      },
      { status: 422 }
    )
  }
  // She is asked before anything goes in her name (Pax, 2026-12-15), and
  // her email is how she is asked: without it, nothing can go.
  if (!email) {
    return NextResponse.json(
      { error: { code: 'NEED_HER_EMAIL', message: NEED_HER_EMAIL_SAYS(name), field: 'email' } },
      { status: 422 }
    )
  }


  const person = email
    ? ((await prisma.person.findUnique({ where: { primaryEmail: email }, select: { id: true, name: true } })) ??
      (await prisma.person.create({ data: { name, primaryEmail: email } })))
    : await prisma.person.create({
        data: { name, primaryEmail: `${slugOf(name)}.${Date.now().toString(36)}@no-email.local` },
      })

  // ── Her yes to this hop, first (Pax, 2026-12-15) ─────────────────────
  //
  // The firm saying it may represent her is not her yes. She is asked, by
  // email and on her own page, for this firm, this client and this job;
  // nothing is sent until she says yes, and her no means it never goes.
  // Her own employer is the exception. `lib/hop-approval`.
  const answerClientId = invitation.requirement.payerCompanyId ?? invitation.requirement.companyId
  const answerClient = await prisma.company.findUnique({ where: { id: answerClientId }, select: { name: true } })
  const herYes = await askHerFirst({
    personId: person.id, fromCompanyId: invite.companyId, toCompanyId: answerClientId,
    requirementId: invitation.requirementId, askedById: null,
    names: { person: person.name, fromFirm: invite.company.name, nextFirm: answerClient?.name ?? 'the client', job: invitation.requirement.title },
  })
  if (!herYes.ok) {
    return NextResponse.json({ error: { code: herYes.code, message: herYes.message } }, { status: 409 })
  }

  const profile =
    (await prisma.consultantProfile.findFirst({ where: { personId: person.id }, select: { id: true } })) ??
    (await prisma.consultantProfile.create({
      data: {
        personId: person.id,
        headline: read.headline,
        skills,
        location: read.location,
        workAuth,
        rateFloor: rate,
        visibility: 'INTERNAL',
      },
      select: { id: true },
    }))
  // The résumé's education lines land on the person's profile, through
  // the one write every reader of a résumé calls (supply's).
  await recordResumeEducation(profile.id, read.education)

  await prisma.benchListing.upsert({
    where: { consultantId_companyId: { consultantId: profile.id, companyId: invite.companyId } },
    create: {
      consultantId: profile.id,
      companyId: invite.companyId,
      tier: 'MARKETING',
      rateMin: rate,
      rateMax: rate,
    },
    update: { revokedAt: null },
  })

  const resume = await prisma.resume.create({
    data: {
      personId: person.id,
      label: `Pasted ${now.toISOString().slice(0, 10)}`,
      fileName: `${slugOf(name)}.txt`,
      contentType: 'text/plain',
      sizeBytes: Buffer.byteLength(cvText, 'utf8'),
      storage: 'DB',
      bytes: Buffer.from(cvText, 'utf8'),
      textExtract: cvText,
      uploadedByCompanyId: invite.companyId,
    },
    select: { id: true },
  })

  const clientId = invitation.requirement.payerCompanyId ?? invitation.requirement.companyId

  await prisma.representation.upsert({
    where: {
      personId_holdKey: {
        personId: person.id,
        holdKey: `${invite.companyId}:${invitation.requirementId}`,
      },
    },
    create: {
      personId: person.id,
      companyId: invite.companyId,
      clientCompanyId: clientId,
      requirementId: invitation.requirementId,
      state: 'HELD',
      consentedAt: now,
      // Asserted by a supplier answering from a link, which is weaker
      // than a supplier answering from an account and weaker still than
      // the consultant replying. Recorded as what it is.
      consentVia: 'VENDOR_ASSERTED_BY_LINK',
      expiresAt: holdExpiry(now),
      holdKey: `${invite.companyId}:${invitation.requirementId}`,
    },
    update: { consentedAt: now, state: 'HELD' },
  })

  const already = await prisma.submission.findFirst({
    where: { requirementId: invitation.requirementId, personId: person.id },
    select: { id: true, fromCompanyId: true },
  })

  if (already) {
    return NextResponse.json(
      {
        error: {
          code: 'ALREADY_SUBMITTED',
          message:
            already.fromCompanyId === invite.companyId
              ? `You already put ${name} forward for this one.`
              : `${name} has already been put forward for this job by somebody else. First in wins.`,
        },
      },
      { status: 409 }
    )
  }

  const submission = await prisma.submission.create({
    data: {
      requirementId: invitation.requirementId,
      personId: person.id,
      fromCompanyId: invite.companyId,
      toCompanyId: clientId,
      kind: 'BENCH',
      rate,
      resumeId: resume.id,
      resumeLinkUntil: resumeLinkUntilFrom(now),
      ...(await nonSolicitOnCreate(prisma, { fromCompanyId: invite.companyId, toCompanyId: clientId, personId: person.id })),
      status: 'SUBMITTED',
      submittedAt: now,
      checkState: 'DRAFT',
    },
    select: { id: true },
  })

  // The hop approves on the record (Pax, 2026-12-14): the firm that sent
  // her, and her yes (or her employer). `lib/hop-record`.
  if (herYes.hopApprovalId) await hopUsed([herYes.hopApprovalId], submission.id, now)
  const hersHere = await candidateSignoff(
    { submissionId: submission.id, hop: 1, fromCompanyId: invite.companyId, toCompanyId: clientId },
    herYes.hopApprovalId, herYes.employed,
  )
  await recordHop([...(hersHere ? [hersHere] : []), {
    submissionId: submission.id, hop: 1, party: 'SENDER', via: 'SIGNED_LINK',
    companyId: invite.companyId, approvedById: null, toCompanyId: clientId, approvedAt: now,
  }])

  if (invitation.status === 'SENT') {
    await prisma.requirementInvitation.update({
      where: { id: invitation.id },
      data: { status: 'ACCEPTED' },
    })
  }

  return NextResponse.json({
    data: {
      submissionId: submission.id,
      name,
      read: cvSentence(read),
      says:
        `${name} is with ${invitation.requirement.title}. ` +
        `${invite.by.name} will see them in their next screening.`,
      // The nudge that is worth making now and never before: they have
      // done the work, so an account is a smaller ask than it was.
      // Never for a company nobody has said the kind of: the claim would refuse it.
      takeAccount: invite.company.claimedAt == null && mayClaimRecorded(invite.company).ok,
    },
  })
}

function slugOf(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'consultant'
}
