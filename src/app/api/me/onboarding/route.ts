import { NextRequest, NextResponse } from 'next/server'
import { reportingErrors } from '@/lib/alerts'
import { getSessionEmail } from '@/lib/api-context'
import { prisma } from '@/lib/db'
import {
  herOnboarding, mergeEducation, ownEducationLines, profileBody,
} from '@/lib/candidate-onboarding/onboarding-request'
import {
  certificateDrafts, certificateProof, experienceDrafts, linkedinInText,
} from '@/lib/candidate-onboarding/profile-entries'

/**
 * GET   /api/me/onboarding — who asked for her onboarding, and her profile
 * POST  /api/me/onboarding — { accept: true }: her own yes to the request
 *                            { resumeReadYes: boolean }: her own yes, or no, to
 *                            the firm's AI reading her résumé (decision 211, item 2)
 * PATCH /api/me/onboarding — her profile: name, title, phone, work
 *                             authorization, location, skills, education,
 *                             certifications, experience, time zone,
 *                             relocation, work type, LinkedIn
 *
 * Decision 211 addition 2 item 1. Her own session only: no firm's seat
 * reaches this route, so no firm accepts for her or writes her profile.
 */

async function me() {
  const email = await getSessionEmail()
  if (!email) return null
  return prisma.person.findUnique({ where: { primaryEmail: email }, select: { id: true, name: true, timezone: true } })
}

const unauthenticated = () =>
  NextResponse.json({ error: { code: 'UNAUTHORIZED', message: 'Sign in to answer for your own profile.' } }, { status: 401 })

async function read(personId: string, name: string, timezone: string | null) {
  const p = await prisma.consultantProfile.findUnique({
    where: { personId },
    select: {
      headline: true, phone: true, workAuth: true, location: true, skills: true,
      education: true, certifications: true, experience: true, resumeReadYesAt: true,
      openToRelocation: true, workType: true, linkedinUrl: true,
      onboardingAsks: { select: { id: true, companyId: true, askedAt: true, acceptedAt: true } },
    },
  })
  // One open ask at a time, the oldest first; her Accept answers the one named.
  const hers = herOnboarding(p?.onboardingAsks ?? [])
  const askedBy = hers.open
    ? (await prisma.company.findUnique({ where: { id: hers.open.companyId }, select: { name: true } }))?.name ?? null
    : null
  const resume = await prisma.resume.findFirst({
    where: { personId }, orderBy: { createdAt: 'desc' }, select: { id: true, fileName: true, textExtract: true },
  }).catch(() => null)
  // Her own certification papers, so each typed certificate says whether its proof is on file.
  const papers = await prisma.verification.findMany({
    where: { personId, type: 'CERTIFICATION' }, select: { provider: true, status: true },
  })
  const proofs = papers.map((v) => ({ issuer: v.provider, status: v.status }))
  return {
    state: hers.state,
    accepted: hers.accepted,
    askedBy,
    openAskId: hers.open?.id ?? null,
    profile: {
      name,
      headline: p?.headline ?? '',
      phone: p?.phone ?? '',
      workAuth: p?.workAuth ?? '',
      location: p?.location ?? '',
      skills: p?.skills ?? [],
      education: ownEducationLines(p?.education),
      certifications: certificateDrafts(p?.certifications).map((c) => ({ ...c, proof: certificateProof(c, proofs) })),
      experience: experienceDrafts(p?.experience),
      timezone: timezone ?? '',
      relocation: p?.openToRelocation == null ? '' : p.openToRelocation ? 'yes' : 'no',
      workType: p?.workType ?? '',
      linkedinUrl: p?.linkedinUrl ?? '',
    },
    // Offered, never saved for her: she presses Save to keep one.
    suggested: { linkedinUrl: p?.linkedinUrl ? null : linkedinInText(resume?.textExtract) },
    resume: resume ? { id: resume.id, fileName: resume.fileName } : null,
    resumeReadYes: p?.resumeReadYesAt != null,
  }
}

export const GET = reportingErrors('me/onboarding GET', async (_request: NextRequest) => {
  const person = await me()
  if (!person) return unauthenticated()
  return NextResponse.json({ data: await read(person.id, person.name, person.timezone) })
})

export const POST = reportingErrors('me/onboarding POST', async (request: NextRequest) => {
  const person = await me()
  if (!person) return unauthenticated()
  const body = (await request.json().catch(() => null)) as { accept?: unknown; resumeReadYes?: unknown } | null
  if (body && typeof body.resumeReadYes === 'boolean') {
    const at = body.resumeReadYes ? new Date() : null
    await prisma.consultantProfile.upsert({
      where: { personId: person.id }, update: { resumeReadYesAt: at }, create: { personId: person.id, resumeReadYesAt: at },
    })
    return NextResponse.json({
      data: {
        ...(await read(person.id, person.name, person.timezone)),
        message: body.resumeReadYes ? 'Yes saved. Your firm may read your résumé with AI into your profile.' : 'Turned off. Nothing of yours is read by AI.',
      },
    })
  }
  if (!body || body.accept !== true) {
    return NextResponse.json({ error: { code: 'VALIDATION', message: 'Press Accept to start your onboarding.', field: 'accept' } }, { status: 422 })
  }
  const now = await read(person.id, person.name, person.timezone)
  if (!now.openAskId && !now.accepted) {
    return NextResponse.json({ error: { code: 'NOT_ASKED', message: 'No firm has asked you to onboard. You can still fill in your profile.' } }, { status: 409 })
  }
  if (now.openAskId) {
    // Her yes to the one firm named on her screen, and to no other.
    const ask = await prisma.onboardingAsk.update({ where: { id: now.openAskId }, data: { acceptedAt: new Date() }, select: { consultantId: true, companyId: true } })
    await prisma.notification.updateMany({
      where: { personId: person.id, entityId: ask.consultantId, companyId: ask.companyId, status: 'UNREAD', title: 'Complete your onboarding' },
      data: { status: 'READ', readAt: new Date() },
    })
  }
  return NextResponse.json({ data: { ...(await read(person.id, person.name, person.timezone)), message: 'Onboarding accepted. Fill in your profile below.' } })
})

export const PATCH = reportingErrors('me/onboarding PATCH', async (request: NextRequest) => {
  const person = await me()
  if (!person) return unauthenticated()
  const parsed = profileBody((await request.json().catch(() => null)) as Record<string, unknown> | null)
  if (!parsed.ok) {
    return NextResponse.json({ error: { code: 'VALIDATION', message: parsed.says, field: parsed.field } }, { status: 422 })
  }
  const d = parsed.data
  const current = await prisma.consultantProfile.findUnique({ where: { personId: person.id }, select: { id: true, education: true } })
  const profileData: Record<string, unknown> = {}
  for (const k of ['headline', 'phone', 'workAuth', 'location', 'skills', 'workType', 'linkedinUrl'] as const) if (k in d) profileData[k] = d[k]
  if ('relocation' in d) profileData.openToRelocation = d.relocation ?? null
  if (d.education) profileData.education = mergeEducation(current?.education, d.education, new Date().toISOString().slice(0, 10))
  if ('certifications' in d) profileData.certifications = d.certifications ?? undefined
  if ('experience' in d) profileData.experience = d.experience ?? undefined
  // A cleared list is stored as no list.
  for (const k of ['certifications', 'experience'] as const) if (k in d && d[k] == null) profileData[k] = null as any

  await prisma.$transaction(async (tx) => {
    if (d.name && d.name !== person.name) await tx.person.update({ where: { id: person.id }, data: { name: d.name } })
    if ('timezone' in d && (d.timezone ?? null) !== person.timezone) await tx.person.update({ where: { id: person.id }, data: { timezone: d.timezone ?? null } })
    if (Object.keys(profileData).length) {
      await tx.consultantProfile.upsert({
        where: { personId: person.id },
        update: profileData as any,
        create: { personId: person.id, ...(profileData as any) },
      })
    }
  })
  return NextResponse.json({ data: { ...(await read(person.id, d.name ?? person.name, 'timezone' in d ? d.timezone ?? null : person.timezone)), message: 'Your profile is saved.' } })
})
