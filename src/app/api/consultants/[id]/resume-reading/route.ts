import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { reportingErrors } from '@/lib/alerts'
import { accessActor, logAccess, recordRefusal } from '@/lib/access-log'
import { modelOnFor, modelSetUpHere } from '@/lib/model-boundary'
import { callModel } from '@/lib/model-gateway/call'
import {
  confirmedBody, mayReadResume, parseReading, RESUME_READ_SYSTEM, RESUME_READING_TASK,
} from '@/lib/candidate-onboarding/resume-reading'
import { firmViewPatch, hasOwnAccount, profileEditPlan } from '@/lib/consultant-portfolio/firm-view'
import { firmDoor, refuseBeforeHerYes } from '../firm-door'

/**
 * POST  /api/consultants/:id/resume-reading — read her newest résumé
 * PATCH /api/consultants/:id/resume-reading — { confirmed } — write what a person ticked
 *
 * Decision 211 addition 2 item 2. The model reads her own paper only on her
 * yes, with the company's model switch on, and Lane C reaches no model
 * (`mayReadResume`). The reading writes nothing: it comes back as a card,
 * and only the lines a person confirms are written.
 *
 * Where they are written is the rule every firm edit follows
 * (`profileEditPlan`): her own record only while it is the firm's to keep;
 * for a person with an account of her own, onto the firm's own listing.
 * A firm she has not answered yet reads and writes nothing here.
 */

type Ctx = { params: Promise<{ id: string }> }

const DOOR = {
  doing: 'reading a résumé',
  refusedSays: 'Reading a résumé into a profile is for the recruiters, HR or the owner. Ask one of them.',
}
const ASK_HER_SAYS = 'Her résumé is read only after she says yes.'

export const POST = reportingErrors('consultants/resume-reading POST', async (request: NextRequest, { params }: Ctx) => {
  const { id } = await params
  const d = await firmDoor(request, id, DOOR)
  if ('error' in d) return d.error
  if (d.standing === 'BEFORE_HER_YES') return refuseBeforeHerYes(d, 'reading a résumé')
  const { caller, companyId, name } = d
  const profile = await prisma.consultantProfile.findUniqueOrThrow({ where: { id: d.profile.id }, select: { id: true, personId: true, resumeReadYesAt: true } })

  const resume = await prisma.resume.findFirst({
    where: { personId: profile.personId }, orderBy: { createdAt: 'desc' }, select: { id: true, textExtract: true },
  })
  if (!resume) return NextResponse.json({ error: { code: 'NO_RESUME', message: `Upload ${name}’s résumé first.` } }, { status: 409 })

  const verdict = mayReadResume({
    herYes: profile.resumeReadYesAt != null,
    companyModelOn: await modelOnFor(companyId),
    modelSetUp: modelSetUpHere(),
    documentType: 'RESUME',
    text: resume.textExtract ?? '',
  })
  if (verdict.kind !== 'READ') return NextResponse.json({ data: { state: verdict.kind, says: verdict.says, proposal: {} } })
  if (!resume.textExtract) return NextResponse.json({ data: { state: 'NO_TEXT', says: 'The text of this résumé could not be read out. Fill the profile by hand.', proposal: {} } })

  const out = await callModel({
    companyId, personId: caller.person.id, skillKey: 'document.read', purpose: 'Read her résumé into her profile, for a person to confirm',
    system: RESUME_READ_SYSTEM, prompt: resume.textExtract, documentType: 'RESUME', taskKind: RESUME_READING_TASK,
    record: { recordType: 'CONSULTANT', recordId: profile.id }, maxTokens: 800,
  })
  logAccess({ subjectId: profile.personId, ...accessActor(caller), action: 'PROFILE_VIEW', allowed: true, reason: 'Read her résumé with the AI model, on her yes' })
  if (!out.ok) {
    const waiting = out.status === 'NOT_CONFIGURED'
    return NextResponse.json({ data: { state: waiting ? 'WAITING' : 'FAILED', says: waiting ? 'Reading is waiting for the AI model to be set up. The profile can be filled by hand.' : out.says, proposal: {} } })
  }
  const proposal = parseReading(out.text)
  return NextResponse.json({ data: { state: 'READ', says: verdict.says, proposal } })
})

export const PATCH = reportingErrors('consultants/resume-reading PATCH', async (request: NextRequest, { params }: Ctx) => {
  const { id } = await params
  const d = await firmDoor(request, id, DOOR)
  if ('error' in d) return d.error
  if (d.standing === 'BEFORE_HER_YES') return refuseBeforeHerYes(d, 'saving a résumé reading')
  const { caller, companyId, firm, name } = d

  const profile = await prisma.consultantProfile.findUniqueOrThrow({
    where: { id: d.profile.id },
    select: {
      id: true, personId: true, resumeReadYesAt: true,
      person: { select: { passwordHash: true, _count: { select: { credentials: true, contexts: { where: { type: 'CONSULTANT', companyId: null } } } } } },
      _count: { select: { listings: { where: { companyId: { not: companyId } } } } },
    },
  })
  // Her yes is asked again at the save: a yes she took back stops the write.
  if (!profile.resumeReadYesAt) {
    await recordRefusal([profile.personId], { ...accessActor(caller), action: 'PROFILE_VIEW', reason: 'Refused saving a résumé reading: she has not said yes to the reading.' })
    return NextResponse.json({ error: { code: 'ASK_HER', message: ASK_HER_SAYS } }, { status: 409 })
  }
  const parsed = confirmedBody(await request.json().catch(() => null))
  if (!parsed.ok) return NextResponse.json({ error: { code: 'VALIDATION', message: parsed.says, field: 'confirmed' } }, { status: 422 })

  const plan = profileEditPlan({
    isSubject: caller.person.id === profile.personId,
    ownAccount: hasOwnAccount({
      passwordSet: Boolean(profile.person.passwordHash),
      signIns: profile.person._count.credentials,
      ownSeats: profile.person._count.contexts,
    }),
    otherFirms: profile._count.listings,
    hasListing: d.listingId != null,
    name,
    firm,
    fields: Object.keys(parsed.data),
  })
  if (!plan.ok) {
    await recordRefusal([profile.personId], { ...accessActor(caller), action: 'PROFILE_VIEW', reason: `Refused saving a résumé reading: ${plan.says}` })
    return NextResponse.json({ error: { code: plan.code, message: plan.says, field: plan.field } }, { status: 403 })
  }
  await prisma.$transaction([
    ...(plan.profile ? [prisma.consultantProfile.update({ where: { id: profile.id }, data: parsed.data })] : []),
    ...(plan.listing && d.listingId ? [prisma.benchListing.update({ where: { id: d.listingId }, data: firmViewPatch(parsed.data) })] : []),
  ])
  logAccess({ subjectId: profile.personId, ...accessActor(caller), action: 'PROFILE_VIEW', allowed: true, reason: 'Saved the résumé reading a person confirmed' })
  return NextResponse.json({ data: { saved: Object.keys(parsed.data), message: plan.says } })
})
