import { learnOpen } from '@/lib/training/learn-gate'
import { pluginHref } from '@/lib/plugin-registry'
import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { readInvite } from '@/lib/bench-invite'
import { answer, awaitingAnswer, whatYesMeans, ASK_FIRST_CHOICE, type State } from '@/lib/bench-consent'
import { tellTheFirm } from '@/lib/bench-invite'
import { STAY_CHOICES, readStay, renewFields, stayFields, staySays } from '@/lib/bench-stay'
import { renewStay } from '@/lib/bench-stay-record'
import { agreeingTerms } from '@/lib/bench-filter'
import { inviteTerms, inviteRange } from './terms'
import { getSessionIdentity } from '@/lib/api-context'
import { afterYes } from '@/lib/consultant-portfolio'
import { mayRecordAnswer } from '@/lib/training'
import { firmReadsAt } from '@/lib/consultant-portfolio/before-her-yes'

/**
 * GET  /api/bench-invite/:token — what is being asked, and the pay
 *                                  terms the firm stated, if any
 * POST /api/bench-invite/:token — the consultant's answer
 *        { said, stayDays?, showInMatches?, askFirst?, note?,
 *          termsSeen?: { engagementType, payRateCents } }
 *
 * A yes agrees the firm's stated terms only when it carries the terms
 * this page printed (`termsSeen`, checked by `agreeingTerms` in
 * lib/bench-filter) — the same rule as the person's own page. Terms
 * changed between reading and answering are refused in a sentence and
 * the listing stays unanswered. A listing with no terms agrees only the
 * marketing.
 *
 * No sign-in. A consultant on a vendor's bench has no seat, and their
 * answer is now required before anybody can be submitted, so the
 * invitation has to carry its own authority — the same shape as
 * `/packet` and `/reply`.
 *
 * The split matters: mail security scanners open every link in a message
 * before the person does, and a GET that accepted on their behalf would
 * be fake consent produced by a spam filter. GET only reads.
 */

/**
 * What comes after a yes (onboarding walk, 2026-10-27): her own page in
 * one click where she has no sign-in, signing in where she has one, in
 * supply's words (`afterYes`). Reads only whether she has a way to sign
 * in, and her own address to fill the sign-up with.
 */
async function nextAfterYes(personId: string, firm: string) {
  const person = await prisma.person.findUnique({
    where: { id: personId },
    select: { primaryEmail: true, passwordHash: true, _count: { select: { credentials: true } } },
  })
  const hasAccount = Boolean(person?.passwordHash) || (person?._count.credentials ?? 0) > 0
  return afterYes({ firm, email: person?.primaryEmail ?? null, hasAccount })
}

async function load(token: string) {
  const t = readInvite(token)
  if (!t) return null
  const listing = await prisma.benchListing.findUnique({
    where: { id: t.listingId },
    include: {
      company: { select: { id: true, name: true, slug: true, pluginsOn: true, homeCurrency: true } },
      consultant: { select: { id: true, personId: true, rateFloor: true, person: { select: { name: true, primaryEmail: true } } } },
    },
  })
  return listing
}

/**
 * Whether the person reading is the person asked: signed in, on the
 * address her record is found by. The firm holds this link too (Copy link
 * on Bench), so the link alone never shows anything of her own record.
 * A session that cannot be read is nobody. Reads only her own record.
 */
async function readerIsHer(email: string): Promise<boolean> {
  try {
    const me = await getSessionIdentity()
    return !!me && me.email.trim().toLowerCase() === email.trim().toLowerCase()
  } catch {
    return false
  }
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const listing = await load(token)

  if (!listing) {
    return NextResponse.json(
      { error: { code: 'NOT_FOUND', message: 'This link is not valid. It may have been retyped or altered.' } },
      { status: 404 }
    )
  }

  const now = new Date()
  return NextResponse.json({
    data: {
      name: listing.consultant.person.name.trim().split(/\s+/)[0],
      // In the vendor's name, never ours.
      vendor: listing.company.name,
      awaiting: awaitingAnswer({ state: listing.state as State, revokedAt: listing.revokedAt }),
      state: listing.state,
      says:
        listing.state === 'GRANTED'
          ? `You already said yes to ${listing.company.name}.`
          : listing.state === 'DECLINED'
            ? `You already said no to ${listing.company.name}. They have not been able to put you forward.`
            : `${listing.company.name} would like to put you forward for contract jobs.`,
      // How long they stay, chosen with the yes (`lib/bench-stay`).
      stayChoices: STAY_CHOICES,
      stayDays: listing.stayDays,
      stay: listing.state === 'GRANTED' ? staySays(listing, listing.company.name, now) : null,
      // A stay with an end, not taken back by the person: one tap renews it.
      mayRenew: listing.state === 'GRANTED' && renewFields(listing, now).ok,
      showInMatches: listing.showInMatches,
      // What a yes lets them do, read off the setting the listing will
      // carry — never a promise the setting does not keep.
      askFirst: listing.askFirst,
      askFirstChoice: ASK_FIRST_CHOICE,
      yesMeans: whatYesMeans({ vendor: listing.company.name, askFirst: listing.askFirst }),
      yesMeansIfAsked: whatYesMeans({ vendor: listing.company.name, askFirst: true }),
      // The pay terms the firm stated, in the words their own page uses,
      // and what the yes sends back to agree them (2026-10-06).
      terms: inviteTerms(listing, listing.company),
      // The rate range the firm saved, read before the yes (2026-11-16).
      // Her lowest rate is compared only where she is the one reading;
      // nothing about it reaches the firm, which holds this link too.
      // While she has not answered: the firm's onboarding course, as a plain link out to its learning
      // site, only while that site is open (Pax, 2026-12-12; record 134: the core links, never draws).
      learnHref: listing.state === 'INVITED' && !listing.revokedAt && learnOpen(listing.company) ? pluginHref('TRAIN_TO_BENCH', `/${listing.company.slug}`) : null,
      range: inviteRange(
        listing,
        listing.company,
        (await readerIsHer(listing.consultant.person.primaryEmail)) ? listing.consultant.rateFloor : null
      ),
    },
  })
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const body = await request.json().catch(() => ({}))
  const said = String(body.said ?? '').toUpperCase()

  if (said !== 'ACCEPT' && said !== 'DECLINE' && said !== 'RENEW') {
    return NextResponse.json(
      { error: { code: 'VALIDATION', message: 'said must be ACCEPT, DECLINE or RENEW', field: 'said' } },
      { status: 422 }
    )
  }

  const listing = await load(token)
  if (!listing) {
    return NextResponse.json({ error: { code: 'NOT_FOUND', message: 'This link is not valid.' } }, { status: 404 })
  }

  const now = new Date()

  // Renew, from the reminder letter: one tap, the same stay again.
  if (said === 'RENEW') {
    const renewed = await renewStay(listing.id, 'LINK', now)
    if (!renewed.ok) {
      return NextResponse.json({ error: { code: renewed.code, message: renewed.says } }, { status: 409 })
    }
    return NextResponse.json({ data: { state: 'GRANTED', says: renewed.says, after: await nextAfterYes(listing.consultant.personId, listing.company.name) } })
  }

  // How long they stay, chosen in the same step as the yes. Nothing
  // chosen is until they cancel — never a second question.
  const stay = readStay(body.stayDays)
  if (said === 'ACCEPT' && !stay.ok) {
    return NextResponse.json({ error: { code: 'VALIDATION', message: stay.says, field: 'stayDays' } }, { status: 422 })
  }

  const outcome = answer(
    { state: listing.state as State, revokedAt: listing.revokedAt },
    said,
    now,
    body.note ? String(body.note) : null,
    body.askFirst
  )

  if (!outcome.ok) {
    return NextResponse.json({ error: { code: 'INVALID_STATE', message: outcome.reason } }, { status: 409 })
  }

  // What the yes agrees about pay. A no agrees nothing and needs no check.
  const terms = said === 'ACCEPT' ? agreeingTerms(listing, body.termsSeen, listing.company, now) : null
  if (terms && !terms.ok) {
    return NextResponse.json({ error: { code: 'TERMS_NOT_SEEN', message: terms.says, field: 'termsSeen' } }, { status: 409 })
  }
  const agreed = terms && terms.ok ? terms : null
  const agreedNow = !!agreed && 'termsAgreedAt' in agreed.data

  const chosen = said === 'ACCEPT' && stay.ok ? stayFields(stay.days, now) : null

  // The name the firm reads her as. A no is not a yes: where the firm
  // reads only what it typed, its log and the notice it gets name her as
  // it typed her, never by the name on her own record (`firmReadsAt`,
  // lib/consultant-portfolio/before-her-yes; batch five, 2026-11-16). A
  // yes shares her record with the firm, so it reads her own name.
  const firmCalls = said === 'DECLINE'
    ? (await firmReadsAt({ companyId: listing.company.id, callerPersonId: '', consultantIds: [listing.consultant.id] }))
        .get(listing.consultant.id)?.typed?.name ?? listing.consultant.person.name
    : listing.consultant.person.name
  const data = chosen
    ? { ...outcome.data!, ...chosen, showInMatches: body.showInMatches === true, ...(agreed?.data ?? {}) }
    : outcome.data!

  // Where the firm asked her after a course (record 120), her answer is
  // written once on that ask: YES or NO, when, and by which door. An ask
  // already answered is never written again.
  const lastAsk = await prisma.benchAsk.findFirst({ where: { benchListingId: listing.id }, orderBy: { askedAt: 'desc' }, select: { id: true, answer: true, method: true } })
  const openAsk = lastAsk && mayRecordAnswer(lastAsk).ok ? lastAsk : null

  await prisma.$transaction([
    ...(openAsk
      ? [prisma.benchAsk.updateMany({
          where: { id: openAsk.id, answer: null },
          data: { answer: said === 'ACCEPT' ? 'YES' : 'NO', answeredAt: now, answeredVia: 'EMAIL_LINK' },
        })]
      : []),
    prisma.benchListing.update({ where: { id: listing.id }, data }),
    prisma.automationLog.create({
      data: {
        companyId: listing.company.id,
        action: said === 'ACCEPT' ? 'BENCH_CONSENT_GIVEN' : 'BENCH_CONSENT_DECLINED',
        summary:
          `${firmCalls} ${said === 'ACCEPT' ? 'agreed to' : 'declined'} being marketed by ${listing.company.name}` +
          (agreedNow ? ', and agreed the pay terms stated with the listing' : ''),
        reason: 'The consultant answered the invitation themselves, from the link they were sent.',
        payload: {
          listingId: listing.id, said, via: 'LINK', stayDays: chosen?.stayDays ?? null,
          ...(agreedNow
            ? { termsAgreed: { engagementType: listing.termsEngagementType, payRateCents: listing.termsPayRateCents, payCurrency: listing.termsPayCurrency ?? listing.company.homeCurrency } }
            : {}),
        },
        // Their own answer about their own representation.
        reversible: false,
      },
    }),
  ])

  // The firm that asked hears the answer, in the app and by email — it
  // was written to the consultant's own inbox (tester, 2026-09-30).
  void tellTheFirm({
    listingId: listing.id,
    companyId: listing.company.id,
    subjectPersonId: listing.consultant.personId,
    personName: firmCalls,
    said,
    note: said === 'DECLINE' && body.note ? String(body.note) : null,
    askFirst: typeof body.askFirst === 'boolean' ? body.askFirst : null,
    stayDays: chosen?.stayDays ?? null,
  })

  return NextResponse.json({
    data: {
      state: said === 'ACCEPT' ? 'GRANTED' : 'DECLINED',
      termsAgreed: agreed?.agreed ?? false,
      ...(said === 'ACCEPT' ? { after: await nextAfterYes(listing.consultant.personId, listing.company.name) } : {}),
      says: chosen
        ? `${outcome.reason} ${staySays(chosen, listing.company.name, now)}${agreed ? ` ${agreed.says}` : ''}`
        : outcome.reason,
    },
  })
}
