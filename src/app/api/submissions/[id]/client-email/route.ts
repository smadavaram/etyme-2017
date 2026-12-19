import { NextRequest, NextResponse } from 'next/server'
import { getCallerContext } from '@/lib/api-context'
import { prisma } from '@/lib/db'
import { hasPermission } from '@/lib/permissions'
import { recordAccess, recordRefusal } from '@/lib/access-log'
import { hopNumber, recordHop } from '@/lib/hop-record'
import { reportingErrors } from '@/lib/alerts'
import { appUrl } from '@/lib/app-url'
import { clientOf } from '@/lib/holds'
import { newToken } from '@/lib/document-share'
import { mailLeaves, NO_MAIL_HERE } from '@/lib/notify/mail-leaves'
import { sendMail } from '@/lib/notify/mail-door'
import {
  BAD_ADDRESS_SAYS, CANDIDATE_PROFILE, CLIENT_FIELDS, CLIENT_LINK_DAYS, NO_CONSENT_SAYS, ON_ETYME_SAYS,
  clientAddress, clientEmail, consentStands, profileForClient,
} from '@/lib/candidate-to-client'

/**
 * POST /api/submissions/:id/client-email
 *   { action: 'draft' }                  — the email as it would go, nothing made or sent
 *   { action: 'send', email }            — one person's yes: make the private link and send
 *
 * Duet package 2 (decisions 214 and 215). The firm that put the candidate
 * forward emails a client that is not on Etyme. What leaves is the
 * NDA-safe profile behind a private link that expires, can be withdrawn
 * (POST /api/document-shares/:id/revoke) and logs every open on her own
 * record. The résumé file never leaves. Her yes to being put forward at
 * this client comes first, and nothing is made where no email can leave.
 *
 * Another firm's submission is answered as one that does not exist.
 */

type Body = { action?: unknown; email?: unknown }

const fail = (status: number, code: string, message: string, field?: string) =>
  NextResponse.json({ error: { code, message, ...(field ? { field } : {}) } }, { status })

export const POST = reportingErrors('Candidate to a client off Etyme', async function post(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  const { id } = await params
  const body = ((await request.json().catch(() => ({}))) ?? {}) as Body
  const action = body.action === 'send' ? 'send' : 'draft'

  const sub = await prisma.submission.findUnique({
    where: { id },
    select: {
      id: true, personId: true, fromCompanyId: true,
      fromCompany: { select: { name: true } },
      toCompany: { select: { id: true, name: true, claimedAt: true } },
      requirement: { select: { title: true, companyId: true, endClientCompanyId: true } },
      person: {
        select: {
          name: true,
          consultant: { select: { headline: true, skills: true, experience: true, education: true, certifications: true } },
        },
      },
    },
  })

  if (!sub || !caller.company || sub.fromCompanyId !== caller.company.id) {
    if (sub && caller.company) {
      await recordRefusal([sub.personId], {
        actorPersonId: caller.person.id,
        actorCompanyId: caller.company.id,
        action: 'DOCUMENTS_SHARED_EXTERNALLY',
        reason: 'Refused to email a candidate to a client: the submission is another firm’s.',
      })
    }
    return fail(404, 'NOT_FOUND', 'Submission not found')
  }
  if (!hasPermission(caller.permissions, 'submissions.create')) {
    return fail(403, 'FORBIDDEN', 'Your role cannot put candidates forward. Ask whoever submits candidates at your company.')
  }

  const client = sub.toCompany
  if (client.claimedAt) return fail(409, 'ON_ETYME', ON_ETYME_SAYS(client.name))

  const now = new Date()
  const rep = await prisma.representation.findFirst({
    where: { personId: sub.personId, companyId: sub.fromCompanyId, clientCompanyId: clientOf(sub.requirement) },
    orderBy: { takenAt: 'desc' },
    select: { consentedAt: true, endedAt: true, expiresAt: true, state: true },
  })
  if (!consentStands(rep, now)) return fail(409, 'NO_CONSENT', NO_CONSENT_SAYS(sub.person.name, client.name))

  const c = sub.person.consultant
  const profile = profileForClient({
    name: sub.person.name,
    headline: c?.headline ?? null,
    skills: c?.skills ?? [],
    experience: c?.experience ?? null,
    education: c?.education ?? null,
    certifications: c?.certifications ?? null,
  })

  const expiresAt = new Date(now.getTime() + CLIENT_LINK_DAYS * 86_400_000)
  const words = {
    candidateName: sub.person.name,
    title: profile.title,
    jobTitle: sub.requirement.title,
    clientName: client.name,
    firmName: sub.fromCompany.name,
    senderName: caller.person.name,
    expiresAt,
  }

  if (action === 'draft') {
    return NextResponse.json({
      data: {
        ...clientEmail({ ...words, link: null }),
        fields: CLIENT_FIELDS,
        profile,
        mailCanLeave: mailLeaves(),
        message: mailLeaves() ? null : `${NO_MAIL_HERE}, so this cannot be sent yet.`,
      },
    })
  }

  const to = clientAddress(body.email)
  if (!to) return fail(422, 'VALIDATION', BAD_ADDRESS_SAYS, 'email')
  if (!mailLeaves()) return fail(409, 'NO_MAIL', `${NO_MAIL_HERE}. Nothing was made or sent.`)

  const share = await prisma.documentShare.create({
    data: {
      companyId: sub.fromCompanyId,
      recipientEmail: to,
      recipientRole: `At ${client.name}`,
      purpose: `${sub.person.name} for ${sub.requirement.title}`,
      subjectPersonId: sub.personId,
      token: newToken(),
      expiresAt,
      createdById: caller.person.id,
      items: { create: [{ kind: CANDIDATE_PROFILE, refId: sub.id, label: `${sub.person.name}: profile` }] },
    },
    select: { id: true, token: true },
  })

  // Written before the mail goes, so a send is never off her record.
  await recordAccess([sub.personId], {
    actorPersonId: caller.person.id,
    actorCompanyId: sub.fromCompanyId,
    action: 'DOCUMENTS_SHARED_EXTERNALLY',
    reason: `Profile (${CLIENT_FIELDS.join(', ')}) sent to ${to} at ${client.name} for ${sub.requirement.title}, by private link until ${expiresAt.toISOString().slice(0, 10)}`,
  })

  const letter = clientEmail({ ...words, link: `${appUrl()}/shared/${share.token}` })
  const sent = await sendMail({
    to,
    subject: letter.subject,
    text: letter.text,
    replyTo: caller.person.primaryEmail,
    about: {
      companyId: sub.fromCompanyId,
      actorPersonId: caller.person.id,
      recordType: 'Submission',
      recordId: sub.id,
      template: 'candidate-to-client',
    },
  })

  if (!sent.left) {
    // A link nobody was sent is withdrawn at once, so none is left open.
    await prisma.documentShare.update({ where: { id: share.id }, data: { revokedAt: new Date(), revokedById: caller.person.id } })
    return fail(502, sent.outcome, `${sent.note} The private link was withdrawn, so nothing is open.`)
  }

  await prisma.submission.update({
    where: { id: sub.id },
    data: { forwardedAt: now, forwardedVia: 'EMAIL', forwardedToEmail: to, forwardedById: caller.person.id },
  })

  // The hop to the client approves on the record (Pax, 2026-12-14): the
  // seat that sent it and her yes to being put forward there. `lib/hop-record`.
  const at = { submissionId: sub.id, hop: (await hopNumber(sub.id)) + 1, toEmail: to }
  await recordHop([
    { ...at, party: 'SENDER', via: 'PERSON', companyId: caller.company.id, approvedById: caller.person.id, approvedAt: now },
    { ...at, party: 'CANDIDATE', via: 'REPRESENTATION', approvedById: sub.personId, approvedAt: rep!.consentedAt ?? now },
  ])

  return NextResponse.json({
    data: {
      shareId: share.id,
      to,
      expiresAt: expiresAt.toISOString().slice(0, 10),
      message: `Sent to ${to}. The link works until ${expiresAt.toISOString().slice(0, 10)}, and you can withdraw it at any time.`,
    },
  })
})
