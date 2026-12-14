import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { recordAccess } from '@/lib/access-log'
import { checkShare } from '@/lib/document-share'
import { clientOf } from '@/lib/holds'
import { CANDIDATE_PROFILE, consentStands, profileForClient, type ClientProfile } from '@/lib/candidate-to-client'

/**
 * GET /api/shared/:token
 *
 * The recipient's side. Deliberately unauthenticated: a lawyer asked to
 * create an account will ask you to email the files instead, and then the
 * files are in an inbox forever with no record of anything.
 *
 * The token is the credential. That is only acceptable because a share
 * always expires, can be killed instantly, and records every open — for the
 * person whose documents these are, not just for the company.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params

  const share = await prisma.documentShare.findUnique({
    where: { token },
    include: {
      items: { select: { id: true, kind: true, refId: true, label: true } },
      company: { select: { name: true } },
      subjectPerson: { select: { name: true } },
    },
  })

  // An unknown token and a revoked one look the same from outside, so a
  // withdrawn link cannot be told apart from a guess.
  if (!share) {
    return NextResponse.json(
      { error: { code: 'NOT_FOUND', message: 'This link is not valid.' } },
      { status: 404 }
    )
  }

  const verdict = checkShare(
    { expiresAt: share.expiresAt, revokedAt: share.revokedAt },
    new Date()
  )

  if (!verdict.readable) {
    return NextResponse.json(
      { error: { code: verdict.state, message: verdict.message } },
      { status: 410 }
    )
  }

  // Duet package 2: a candidate sent to a client off Etyme. Her yes to
  // being put forward at this client is the whole basis for the link
  // (Pax, 2026-12-12), so it is checked again at every open. Once it no
  // longer stands (she declined, the hold was released, it ran out), the
  // link closes for good and reads as withdrawn; nothing of hers is shown.
  // Only the six NDA-safe fields are read (lib/candidate-to-client).
  const now = new Date()
  const profileItem = share.items.find((i) => i.kind === CANDIDATE_PROFILE)
  let profile: ClientProfile | null = null
  if (profileItem) {
    const sub = await prisma.submission.findUnique({
      where: { id: profileItem.refId },
      select: {
        personId: true,
        fromCompanyId: true,
        requirement: { select: { companyId: true, endClientCompanyId: true } },
        person: {
          select: {
            name: true,
            consultant: { select: { headline: true, skills: true, experience: true, education: true, certifications: true } },
          },
        },
      },
    })
    const rep = sub && sub.personId === share.subjectPersonId
      ? await prisma.representation.findFirst({
          where: { personId: sub.personId, companyId: sub.fromCompanyId, clientCompanyId: clientOf(sub.requirement) },
          orderBy: { takenAt: 'desc' },
          select: { consentedAt: true, endedAt: true, expiresAt: true, state: true },
        })
      : null
    if (!sub || !consentStands(rep, now)) {
      await prisma.documentShare.update({ where: { id: share.id }, data: { revokedAt: now } })
      const closed = checkShare({ expiresAt: share.expiresAt, revokedAt: now }, now)
      return NextResponse.json({ error: { code: closed.state, message: closed.message } }, { status: 410 })
    }
    const c = sub.person.consultant
    profile = profileForClient({
      name: sub.person.name,
      headline: c?.headline ?? null,
      skills: c?.skills ?? [],
      experience: c?.experience ?? null,
      education: c?.education ?? null,
      certifications: c?.certifications ?? null,
    })
  }

  // Record the open before returning anything.
  await prisma.documentShareAccess.create({
    data: {
      shareId: share.id,
      ipAddress: request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null,
      userAgent: request.headers.get('user-agent')?.slice(0, 200) ?? null,
    },
  })

  // And on the subject's own record, where they can see it.
  if (share.subjectPersonId) {
    // Awaited, and a write that fails stops the request, as it did when this
    // row was written by hand: the share is logged through lib/access-log
    // so every access-log row in the product has one door.
    await recordAccess([share.subjectPersonId], {
      actorCompanyId: share.companyId,
      action: 'SHARED_DOCUMENTS_OPENED',
      reason: `Opened by ${share.recipientEmail} — ${share.purpose}`,
    })
  }

  return NextResponse.json({
    data: {
      profile,
      from: share.company.name,
      purpose: share.purpose,
      about: share.subjectPerson?.name ?? null,
      expiresAt: share.expiresAt.toISOString().slice(0, 10),
      documents: share.items.filter(i => i.kind !== CANDIDATE_PROFILE).map(i => ({
        id: i.id,
        label: i.label,
        kind: i.kind,
        // The file itself is fetched per document, so opening one is
        // recorded separately from opening the index.
        href: `/api/shared/${token}/document/${i.id}`,
      })),
      notice: 'Whoever sent this can see when you opened it, and can withdraw the link at any time.',
    },
  })
}
