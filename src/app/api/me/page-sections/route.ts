import { NextRequest, NextResponse } from 'next/server'
import { getSessionEmail } from '@/lib/api-context'
import { prisma } from '@/lib/db'
import { ensureOwnPage } from '@/lib/portfolio-data'
import {
  RESUME_SECTIONS, RESUME_SECTION_LABEL, consentFieldOf, isResumeSection, sectionsShown,
} from '@/lib/public-site/three-doors'

/**
 * GET   /api/me/page-sections — which sections of her own page are shown
 * PATCH /api/me/page-sections — { section: 'skills' | 'completions' | 'placements' | 'education' | 'certifications', on }
 *
 * Decision 170, the resume portal: each section is hers to turn on or off,
 * and every section starts private. Authenticated by session, never by a
 * firm's seat: a firm cannot change what her page shows. The first change
 * makes her page on her own person record (`ensureOwnPage`), never a
 * second one, so claiming a profile never duplicates a person.
 */

async function me() {
  const email = await getSessionEmail()
  if (!email) return null
  return prisma.person.findUnique({ where: { primaryEmail: email }, select: { id: true } })
}

const unauthenticated = () =>
  NextResponse.json({ error: { code: 'UNAUTHORIZED', message: 'Sign in to change your own page.' } }, { status: 401 })

async function read(personId: string) {
  const p = await prisma.consultantProfile.findUnique({
    where: { personId },
    select: { slug: true, pageLiveAt: true, showSkillsAt: true, showCompletionsAt: true, showPlacementsAt: true, showEducationAt: true, showCertificationsAt: true },
  })
  const shown = p ? sectionsShown(p) : []
  return {
    url: p?.slug ? `/c/${p.slug}` : null,
    on: Boolean(p?.pageLiveAt),
    sections: RESUME_SECTIONS.map((s) => ({ section: s, label: RESUME_SECTION_LABEL[s], on: shown.includes(s) })),
  }
}

export async function GET(_request: NextRequest) {
  const person = await me()
  if (!person) return unauthenticated()
  return NextResponse.json({ data: await read(person.id) })
}

export async function PATCH(request: NextRequest) {
  const person = await me()
  if (!person) return unauthenticated()
  let body: Record<string, unknown>
  try {
    body = (await request.json()) as Record<string, unknown>
  } catch {
    return NextResponse.json({ error: { code: 'BAD_BODY', message: 'Nothing readable arrived.' } }, { status: 400 })
  }
  if (!isResumeSection(body.section)) {
    return NextResponse.json({ error: { code: 'VALIDATION', message: 'Say which section: skills, courses, experience, education or certifications.', field: 'section' } }, { status: 422 })
  }
  if (typeof body.on !== 'boolean') {
    return NextResponse.json({ error: { code: 'VALIDATION', message: 'Say whether the section is on or off.', field: 'on' } }, { status: 422 })
  }
  const made = await ensureOwnPage(person.id)
  if ('refused' in made) {
    return NextResponse.json({ error: { code: 'NOT_YOUR_PAGE', message: made.refused.says } }, { status: 403 })
  }
  // A page turned on before section consent showed every section. The
  // first change writes all three as they read now, so only the one she
  // touched moves.
  const now = new Date()
  const current = await prisma.consultantProfile.findUniqueOrThrow({
    where: { id: made.id },
    select: { pageLiveAt: true, showSkillsAt: true, showCompletionsAt: true, showPlacementsAt: true, showEducationAt: true, showCertificationsAt: true },
  })
  const shown = sectionsShown(current)
  const data: Record<string, Date | null> = {}
  for (const s of RESUME_SECTIONS) data[consentFieldOf(s)] = shown.includes(s) ? (current[consentFieldOf(s)] ?? now) : null
  data[consentFieldOf(body.section)] = body.on ? now : null
  await prisma.consultantProfile.update({ where: { id: made.id }, data })
  const label = RESUME_SECTION_LABEL[body.section]
  return NextResponse.json({
    data: { ...(await read(person.id)), message: body.on ? `${label} now shows on your page.` : `${label} is private now.` },
  })
}
