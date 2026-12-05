import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { reportError } from '@/lib/alerts'
import { sendEmailNow } from '@/lib/notify/send-now'
import { mailLeaves } from '@/lib/notify/mail-leaves'
import {
  COURSE_DOOR_SOURCE,
  CONSENT_WORDS,
  LEDGER,
  LEARNER_COOKIE,
  LEARNER_COOKIE_DAYS,
  PLACES_FULL_SAYS,
  checkCourseDoorAsk,
  confirmationLetter,
  freePlaces,
  learnerToken,
  thanksSays,
  unsubscribeToken,
} from '@/lib/public-site/course-door'
import { doorAnswerForTrack, trackKeyFor } from '@/lib/public-site/course-door-page'
import { learnerFrom, learnersSoFar } from '@/lib/public-site/course-door-read'
import { learnTenant } from '@/lib/training/learn-read'
import { trackIsOpen } from '@/lib/training/courses/opening'
import { sequenceState } from '@/lib/notify/learner-sequence-run'
import { trackOf } from '@/lib/training/courses/index'
import { placeFrom, readAnswers } from '@/lib/public-site/placement-check'

/**
 * The free course door's lead capture. Called by Etyme's own /learnai page.
 *
 * Open to the public, shaped like `/api/market/leads` (a hidden field, a
 * clock, one row per address) and for the same reason: no account before
 * a question. Contract for the page: docs/course-door-lead-contract.md.
 *
 * No yes, no row. The one confirmation is claimed on the ledger before it
 * is sent, so two requests at once cannot send two. An unsubscribe is
 * read from the ledger too, so the lead row needs no column for it.
 */

const PATH = '/api/market/course-door'

export async function POST(request: NextRequest) {
  let body: Record<string, unknown>
  try {
    body = (await request.json()) as Record<string, unknown>
  } catch {
    return NextResponse.json({ error: { code: 'BAD_BODY', message: 'Nothing readable arrived.' } }, { status: 400 })
  }

  body = body && typeof body === 'object' ? body : {}

  // Starting a track (decision 158, item 2): the track page's email box
  // sends the track and the firm; the answer to "What are you?" follows
  // from the track, so the visitor is not asked it twice.
  const startTrack = typeof body.startTrack === 'string' ? body.startTrack : null
  let site: Awaited<ReturnType<typeof learnTenant>> = null
  if (startTrack !== null) {
    const answer = doorAnswerForTrack(startTrack)
    site = typeof body.tenant === 'string' ? await learnTenant(body.tenant).catch(() => null) : null
    if (!answer || !trackIsOpen(startTrack) || !site) {
      return NextResponse.json({ error: { code: 'TRACK_NOT_OPEN', message: 'This track is not open here, so nothing was saved.' } }, { status: 400 })
    }
    body = { ...body, leadType: answer.who, worksInIT: answer.inIT }
  }

  const verdict = checkCourseDoorAsk(body)
  if (!verdict.ok) {
    return NextResponse.json({ error: { code: verdict.code, message: verdict.says } }, { status: 400 })
  }
  const { email, leadType, track, guardian, worksInIT } = verdict.value
  const now = new Date()

  // "Where are you starting?", if she answered it: kept only here, with the
  // lead she said yes to, and worked out again from the answers (decision 151).
  const placed = body.placementAnswers && typeof body.placementAnswers === 'object' ? placementFor(leadType, worksInIT, body.placementAnswers) : null

  const asked =
    `Free course · ${leadType} · ${track} · works in IT: ${worksInIT ? 'yes' : 'no'}` +
    (guardian ? ' · parent or guardian address' : '')

  // A person already on file from another door keeps that row as it was.
  let lead = await prisma.marketingLead.findUnique({ where: { email }, select: { id: true } })
  if (!lead) {
    lead = await prisma.marketingLead.create({
      data: { email, source: COURSE_DOOR_SOURCE, asked, consentAt: now },
      select: { id: true },
    })
  }

  // A place on the course is held by the browser that took it, never
  // looked up by the address, so the reply is the same for every address.
  // The count and the claim run under one database lock (Pax, 2026-12-05,
  // record 158): two starts at the same moment queue at the lock, so they
  // cannot both read 99 and both take the last free place.
  const holder = startTrack !== null ? await learnerFrom(request.cookies.get(LEARNER_COOKIE)?.value) : null
  const started = await prisma.$transaction(async (tx: any) => {
    let took = false
    if (startTrack !== null) {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'course-door-places'}))`
      took = holder === lead!.id || !freePlaces(await learnersSoFar(tx)).full
    }
    const already = took && (await tx.automationLog.findMany({ where: { action: LEDGER.lead }, select: { payload: true } }))
      .some((r: any) => r.payload?.leadId === lead!.id && r.payload?.startedTrack === startTrack)
    if (!already) {
      await tx.automationLog.create({
        data: {
          ...(site ? { companyId: site.id } : {}),
          action: 'COURSE_DOOR_LEAD',
          summary: took
            ? `A ${leadType} gave an email and started ${track} on the free course`
            : `A ${leadType} asked at the free course door and was routed to ${track}`,
          reason: 'The visitor ticked the yes and sent the form; the track follows the one table in lib/public-site/course-door',
          payload: {
            leadId: lead!.id, leadType, track, worksInIT, guardian, consentAt: now.toISOString(), consentWords: CONSENT_WORDS,
            ...(placed ? { placement: placed } : {}),
            ...(took ? { startedTrack: startTrack, tenantSlug: site!.slug } : {}),
          },
          reversible: false,
        },
      })
    }
    return took
  })

  // Nothing is sent before the learner letters are approved as a pack (record 151).
  const approved = (await sequenceState().catch(() => null))?.approved ?? false
  if (approved) await confirmOnce(lead.id, email, leadType)

  if (startTrack !== null && !started) return NextResponse.json({ data: { says: PLACES_FULL_SAYS, started: false } })
  const res = NextResponse.json({ data: { says: thanksSays(mailLeaves(), approved), ...(startTrack !== null ? { started: true } : {}) } })
  const secret = process.env.NEXTAUTH_SECRET ?? ''
  if (started && secret) {
    res.cookies.set(LEARNER_COOKIE, learnerToken(lead.id, secret), {
      httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: LEARNER_COOKIE_DAYS * 86400,
    })
  }
  return res
}

function placementFor(leadType: Parameters<typeof trackKeyFor>[0], worksInIT: boolean, raw: unknown) {
  const track = trackOf(trackKeyFor(leadType, worksInIT))
  if (!track) return null
  const answers = readAnswers(track, raw)
  const p = placeFrom(track, answers)
  return { track: track.key, answers, level: p.level, firstLessonKey: p.firstLessonKey }
}

async function confirmOnce(leadId: string, email: string, leadType: Parameters<typeof confirmationLetter>[0]['leadType']) {
  const secret = process.env.NEXTAUTH_SECRET ?? ''
  if (!mailLeaves() || !secret) return

  const logs = await prisma.automationLog.findMany({
    where: { action: { in: [LEDGER.confirmation, LEDGER.confirmationFailed, LEDGER.unsubscribed] } },
    select: { payload: true },
  })
  if (logs.some((r: any) => r.payload?.leadId === leadId)) return

  // Claimed first, so a second request that arrives now finds it.
  await prisma.automationLog.create({
    data: {
      action: 'COURSE_DOOR_CONFIRMATION',
      summary: 'The one confirmation email for the free course door was sent',
      reason: 'One confirmation per address, ever; it carries the link that ends it',
      payload: { leadId },
      reversible: false,
    },
  })

  const origin = process.env.NEXT_PUBLIC_APP_URL || process.env.NEXTAUTH_URL || 'http://localhost:3000'
  const url = `${origin.replace(/\/$/, '')}${PATH}/unsubscribe?email=${encodeURIComponent(email)}&token=${unsubscribeToken(email, secret)}`
  const letter = confirmationLetter({ leadType, unsubscribeUrl: url })
  // One attempt only, through the one mail door; it never throws.
  const sent = await sendEmailNow({
    to: email,
    subject: letter.subject,
    body: letter.body,
    about: { template: 'course-door-confirmation', recordType: 'MarketingLead', recordId: leadId },
  })
  if (sent.left) return
  await prisma.automationLog.create({
    data: {
      action: 'COURSE_DOOR_CONFIRMATION_FAILED',
      summary: 'The free course door confirmation could not be sent, and is not tried again',
      reason: 'One attempt only, so a failing sender cannot send twice',
      payload: { leadId },
      reversible: false,
    },
  })
  // A made-up address is skipped by the door on purpose and is no fault; only a real failure alerts staff.
  if (sent.state === 'FAILED') await reportError('A course door confirmation did not leave', new Error(sent.note), { path: PATH })
}
