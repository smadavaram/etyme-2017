import { NextRequest, NextResponse } from 'next/server'
import { reportingErrors } from '@/lib/alerts'
import { prisma } from '@/lib/db'
import { accessActor, logAccess } from '@/lib/access-log'
import { mailLeaves } from '@/lib/notify/mail-leaves'
import { sendEmailNow } from '@/lib/notify/send-now'
import { mailedBase } from '@/lib/app-url'
import {
  factsOfAsk, mayRequestOnboarding, onboardingLetter, onboardingRequestedSays, onboardingState, ONBOARDING_BADGE,
} from '@/lib/candidate-onboarding/onboarding-request'
import { firmDoor } from '../firm-door'

/**
 * POST /api/consultants/:id/onboarding — "Request onboarding".
 *
 * Decision 211 addition 2 item 1: the firm asks from its record. The ask is
 * stamped, she is told in the app, and her invitation is emailed only where
 * email can leave; the sentence says it was emailed only when the send says
 * it left. Only her own Accept on her page starts her part.
 *
 * Each firm's ask is its own row (`OnboardingAsk`): this route reads and
 * writes only the caller's firm's, so a second firm's request never touches
 * the first firm's, and no answer here moves with another firm's ask.
 */
export const POST = reportingErrors('consultants/onboarding POST', async (request: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params
  const d = await firmDoor(request, id, {
    doing: 'an onboarding request',
    refusedSays: 'Requesting onboarding is for the recruiters, HR or the owner. Ask one of them.',
  })
  if ('error' in d) return d.error
  const { caller, companyId, firm, name, profile } = d

  const own = await prisma.onboardingAsk.findUnique({
    where: { consultantId_companyId: { consultantId: profile.id, companyId } },
    select: { companyId: true, askedAt: true, acceptedAt: true },
  })
  const may = mayRequestOnboarding(factsOfAsk(own), name)
  if (!may.ok) return NextResponse.json({ error: { code: 'ALREADY', message: may.says } }, { status: 409 })

  const now = new Date()
  await prisma.$transaction([
    prisma.onboardingAsk.upsert({
      where: { consultantId_companyId: { consultantId: profile.id, companyId } },
      update: {},
      create: { consultantId: profile.id, companyId, askedAt: now },
    }),
    prisma.notification.create({
      data: {
        personId: profile.personId,
        companyId,
        type: 'BENCH',
        title: 'Complete your onboarding',
        body: `${firm} asks you to complete your onboarding: accept, then fill in your profile on your page.`,
        entityId: profile.id,
        data: { kind: 'ONBOARDING_ASK', href: '/dashboard/my-page' },
      },
    }),
  ])
  logAccess({ subjectId: profile.personId, ...accessActor(caller), action: 'PROFILE_VIEW', allowed: true, reason: 'Requested her onboarding' })

  // The letter goes to her own address and greets her by her own name; the
  // firm's sentence names her as the firm reads her.
  let mail: 'SENT' | 'NOT_SENT' | 'NO_MAIL' = 'NO_MAIL'
  const her = await prisma.person.findUnique({ where: { id: profile.personId }, select: { name: true, primaryEmail: true } })
  if (mailLeaves() && her?.primaryEmail) {
    const letter = onboardingLetter({ firm, name: her.name, signInUrl: `${mailedBase()}/login?next=/dashboard/my-page` })
    const sent = await sendEmailNow({
      to: her.primaryEmail, ...letter, companyId, personId: profile.personId,
      about: { template: 'onboarding-request', companyId, actorPersonId: caller.person.id, recordType: 'ConsultantProfile', recordId: profile.id },
    }).catch(() => null)
    mail = sent?.state === 'SENT' ? 'SENT' : 'NOT_SENT'
  }

  const state = onboardingState({ onboardingAskedAt: now, onboardingAcceptedAt: null })
  return NextResponse.json({
    data: { state, badge: ONBOARDING_BADGE[state].label, mail, message: onboardingRequestedSays(name, mail) },
  })
})
