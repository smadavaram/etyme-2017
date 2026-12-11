import { NextRequest, NextResponse } from 'next/server'
import { reportingErrors } from '@/lib/alerts'
import { prisma } from '@/lib/db'
import { accessActor, logAccess } from '@/lib/access-log'
import { mayAskPublic, publicLinkPath, publicLinkState, PUBLIC_LINK_BADGE } from '@/lib/public-profile-link'
import { firmDoor, refuseBeforeHerYes } from '../firm-door'

/**
 * POST /api/consultants/:id/public-link — "Ask to make public".
 *
 * Decision 211 addition 3, read with decision 170: the firm asks from its
 * record, and only her own yes on her own page turns /c on. This route
 * never turns the link on. It stamps the ask and tells her in the app.
 *
 * A firm she has not answered yet is refused before her page is read, so
 * no answer here moves with her page or with another firm's ask.
 */
export const POST = reportingErrors('consultants/public-link POST', async (request: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params
  const d = await firmDoor(request, id, {
    doing: 'an ask to make the profile public',
    refusedSays: 'Asking a consultant to make her profile public is for the recruiters, HR or the owner. Ask one of them.',
  })
  if ('error' in d) return d.error
  if (d.standing === 'BEFORE_HER_YES') return refuseBeforeHerYes(d, 'an ask to make the profile public')
  const { caller, companyId, firm, name } = d

  const profile = await prisma.consultantProfile.findUniqueOrThrow({
    where: { id: d.profile.id },
    select: { id: true, personId: true, slug: true, pageLiveAt: true, publicAskedAt: true },
  })
  const may = mayAskPublic(profile, name)
  if (!may.ok) return NextResponse.json({ error: { code: 'ALREADY', message: may.says } }, { status: 409 })

  const now = new Date()
  await prisma.$transaction([
    prisma.consultantProfile.update({ where: { id: profile.id }, data: { publicAskedAt: now, publicAskedByCompanyId: companyId } }),
    prisma.notification.create({
      data: {
        personId: profile.personId,
        companyId,
        type: 'BENCH',
        title: 'Make your profile public?',
        body: `${firm} asks to share your profile by a public link: name, title, skills, experience, education and certifications. Never your rate, phone, email or work authorization. Say yes or no on your page.`,
        entityId: profile.id,
        data: { kind: 'PUBLIC_PROFILE_ASK', href: '/dashboard/my-page' },
      },
    }),
  ])
  logAccess({
    subjectId: profile.personId,
    ...accessActor(caller),
    action: 'PROFILE_VIEW',
    allowed: true,
    reason: 'Asked her to make her profile public',
  })

  const facts = { slug: profile.slug, pageLiveAt: profile.pageLiveAt, publicAskedAt: now }
  const state = publicLinkState(facts)
  return NextResponse.json({
    data: {
      state,
      badge: PUBLIC_LINK_BADGE[state].label,
      url: publicLinkPath(facts),
      message: `${name} was asked. Her profile stays private until her yes.`,
    },
  })
})
