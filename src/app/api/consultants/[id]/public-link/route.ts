import { NextRequest, NextResponse } from 'next/server'
import { reportingErrors } from '@/lib/alerts'
import { prisma } from '@/lib/db'
import { accessActor, logAccess } from '@/lib/access-log'
import { mailLeaves } from '@/lib/notify/mail-leaves'
import { sendEmailNow } from '@/lib/notify/send-now'
import { mailedBase } from '@/lib/app-url'
import { mayAskPublic, publicAskClaim, publicAskedSays, publicLinkPath, publicLinkState, publicProfileLetter, PUBLIC_LINK_BADGE, type PublicAskMail } from '@/lib/public-profile-link'
import { firmDoor, refuseBeforeHerYes } from '../firm-door'

/**
 * POST /api/consultants/:id/public-link — "Ask to make public".
 *
 * Decision 211 addition 3, read with decision 170: the firm asks from its
 * record, and only her own yes on her own page turns /c on. This route
 * never turns the link on. It stamps the ask and tells her in the app.
 *
 * Pax's ruling 3 (2026-12-11): where email can leave (`mailLeaves`), she
 * is also sent one email, beside the in-app notice. One per ask and never
 * a reminder: a second ask is refused while the first waits. The sentence
 * says she was emailed only when the send returned SENT.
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

  // One conditional write takes the ask. A second click at the same moment
  // matches nothing, is refused, and sends no notice and no email.
  const now = new Date()
  const asked = await prisma.$transaction(async (tx) => {
    const claimed = await tx.consultantProfile.updateMany({ where: publicAskClaim(profile.id), data: { publicAskedAt: now, publicAskedByCompanyId: companyId } })
    if (claimed.count === 0) return false
    await tx.notification.create({
      data: {
        personId: profile.personId,
        companyId,
        type: 'BENCH',
        title: 'Make your profile public?',
        body: `${firm} asks to share your profile by a public link: name, title, skills, experience, education and certifications. Never your rate, phone, email or work authorization. Say yes or no on your page.`,
        entityId: profile.id,
        data: { kind: 'PUBLIC_PROFILE_ASK', href: '/dashboard/my-page' },
      },
    })
    return true
  })
  if (!asked) return NextResponse.json({ error: { code: 'ALREADY', message: `${name} was asked already. It waits on her yes.` } }, { status: 409 })
  logAccess({
    subjectId: profile.personId,
    ...accessActor(caller),
    action: 'PROFILE_VIEW',
    allowed: true,
    reason: 'Asked her to make her profile public',
  })

  // The letter goes to her own address and greets her by her own name.
  let mail: PublicAskMail = mailLeaves() ? 'NO_ADDRESS' : 'NO_MAIL'
  const her = await prisma.person.findUnique({ where: { id: profile.personId }, select: { name: true, primaryEmail: true } })
  if (mailLeaves() && her?.primaryEmail) {
    const letter = publicProfileLetter({ firm, name: her.name, signInUrl: `${mailedBase()}/login?next=/dashboard/my-page` })
    const sent = await sendEmailNow({
      to: her.primaryEmail, ...letter, companyId, personId: profile.personId,
      about: { template: 'public-profile-request', companyId, actorPersonId: caller.person.id, recordType: 'ConsultantProfile', recordId: profile.id },
    }).catch(() => null)
    mail = sent?.state === 'SENT' ? 'SENT' : 'NOT_SENT'
  }

  const facts = { slug: profile.slug, pageLiveAt: profile.pageLiveAt, publicAskedAt: now }
  const state = publicLinkState(facts)
  return NextResponse.json({
    data: {
      state,
      badge: PUBLIC_LINK_BADGE[state].label,
      url: publicLinkPath(facts),
      mail,
      message: publicAskedSays(name, mail),
    },
  })
})
