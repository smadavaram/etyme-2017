import { NextRequest, NextResponse } from 'next/server'
import { reportingErrors } from '@/lib/alerts'
import { getSessionEmail } from '@/lib/api-context'
import { prisma } from '@/lib/db'
import { ensureOwnPage, suggestFreeAddress } from '@/lib/portfolio-data'
import { herNoToPublic, herYesToPublic, publicLinkPath, publicLinkState } from '@/lib/public-profile-link'

/**
 * GET  /api/me/public-profile — whether her public link is on, and who asked
 * POST /api/me/public-profile — { yes: true | false }, her one-tap answer
 *
 * Decision 211 addition 3, read with decision 170: her own session only.
 * No firm's seat reaches this route, so no firm can turn her link on.
 */

async function me() {
  const email = await getSessionEmail()
  if (!email) return null
  return prisma.person.findUnique({ where: { primaryEmail: email }, select: { id: true, name: true } })
}

const unauthenticated = () =>
  NextResponse.json({ error: { code: 'UNAUTHORIZED', message: 'Sign in to answer for your own profile.' } }, { status: 401 })

async function read(personId: string) {
  const p = await prisma.consultantProfile.findUnique({
    where: { personId },
    select: { slug: true, pageLiveAt: true, publicAskedAt: true, publicAskedByCompanyId: true },
  })
  const facts = { slug: p?.slug ?? null, pageLiveAt: p?.pageLiveAt ?? null, publicAskedAt: p?.publicAskedAt ?? null }
  const askedBy = p?.publicAskedByCompanyId
    ? (await prisma.company.findUnique({ where: { id: p.publicAskedByCompanyId }, select: { name: true } }))?.name ?? null
    : null
  return { state: publicLinkState(facts), url: publicLinkPath(facts), askedBy }
}

export const GET = reportingErrors('me/public-profile GET', async (_request: NextRequest) => {
  const person = await me()
  if (!person) return unauthenticated()
  return NextResponse.json({ data: await read(person.id) })
})

export const POST = reportingErrors('me/public-profile POST', async (request: NextRequest) => {
  const person = await me()
  if (!person) return unauthenticated()
  const body = (await request.json().catch(() => null)) as { yes?: unknown } | null
  if (!body || typeof body.yes !== 'boolean') {
    return NextResponse.json({ error: { code: 'VALIDATION', message: 'Say yes or no.', field: 'yes' } }, { status: 422 })
  }
  const made = await ensureOwnPage(person.id)
  if ('refused' in made) {
    return NextResponse.json({ error: { code: 'NOT_YOUR_PAGE', message: made.refused.says } }, { status: 403 })
  }
  const current = await prisma.consultantProfile.findUniqueOrThrow({
    where: { id: made.id },
    select: {
      slug: true, showSkillsAt: true, showCompletionsAt: true, showPlacementsAt: true,
      showEducationAt: true, showCertificationsAt: true,
    },
  })
  const data = body.yes
    ? herYesToPublic(current, current.slug ?? (await suggestFreeAddress(person.name, made.id)), new Date())
    : herNoToPublic()
  await prisma.consultantProfile.update({ where: { id: made.id }, data })
  await prisma.notification.updateMany({
    where: { personId: person.id, entityId: made.id, status: 'UNREAD', title: 'Make your profile public?' },
    data: { status: 'READ', readAt: new Date() },
  })
  const out = await read(person.id)
  return NextResponse.json({
    data: {
      ...out,
      message: body.yes ? `Your profile is public at ${out.url}.` : 'Your profile is private. Nobody outside your firms can see it.',
    },
  })
})
