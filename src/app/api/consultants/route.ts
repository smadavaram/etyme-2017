import { mailLeaves } from '@/lib/notify/mail-leaves'
import { publicLinkOnCard } from '@/lib/public-profile-link'
import { factsOfAsk, onboardingOnCard } from '@/lib/candidate-onboarding/onboarding-request'
import { consentOf, docsOnCard } from '@/lib/candidate-onboarding/her-documents'
import { paperOnCard } from '@/lib/candidate-onboarding/onboarding-papers'
import { KEPT_BY_HOLDER } from '@/lib/document-request'
import { NextRequest, NextResponse } from 'next/server'
import { reportError } from '@/lib/alerts'
import { prisma } from '@/lib/db'
import type { Prisma } from '@prisma/client'
import { educationShown } from '@/lib/consultant-portfolio/education'
import { addedSays, benchClosedSays, notAtACompany, benchStanding, consultantsReadBench } from '@/lib/bench-filter'
import { addRefusalSays, askedAgainSays } from '@/lib/consultant-portfolio'
import { placementAddedSays, placementFoundSays } from '@/lib/consultant-portfolio/placement-add'
import { employeeRole } from '@/lib/employee-role'
import { ownEmployeeOffered, clientHasNoEmployeesSays, alreadyHasAccountSays, alreadySeatedSays, ownEmployeeAddedSays } from '@/lib/consultant-portfolio/own-employee'
import { copyTextFor, modeOf, tryInvitationMail } from '@/app/api/access/invite/one'
import { askOntoBench } from '@/lib/consultant-portfolio/bench-ask'
import { readAddConsultant } from '@/lib/consultant-portfolio/forms'
import { mayAddConsultant, whoAddsSays } from '@/lib/consultant-portfolio/who-adds'
import { readAsTheFirm, hasOwnAccount, recordKeptBy } from '@/lib/consultant-portfolio/firm-view'
import { firmReadsAt, typedOnlyIds, askedLastWindow } from '@/lib/consultant-portfolio/before-her-yes'
import { benchAt, askedAt } from '@/app/api/today/reads'
import { placedElsewhereToday } from '@/app/api/today/reads'
import { internalStaffAt } from '@/app/api/bench/internal-staff'
import { todayReads } from '@/lib/today-page'
import { logBulkAccess } from '@/lib/access-log'
import { demoEmail } from '@/lib/password'
import { getCallerContext } from '@/lib/api-context'
import {
  hasPermission,
  canReadPayRate,
  canReadCostAggregates,
  type FieldContext,
} from '@/lib/permissions'

/**
 * GET /api/consultants
 *
 * List consultants visible to the caller's company. BUILD.md §3 — Supply.
 *
 * Query params:
 *   q           — free text search against name, headline, skills
 *   skills      — comma-separated skill filter (AND match)
 *   availability — ISO date; only consultants available on or before
 *   workAuth    — work authorization code (US_CITIZEN, GC, H1B, etc.)
 *   tier        — bench tier filter (RETAINED | MARKETING)
 *   page        — 1-based page number (default 1)
 *   limit       — page size (default 25, max 100)
 *
 * Field filtering: pay rates and rate floors are stripped unless the caller
 * holds consultants.cost (BUILD.md §2).
 *
 * Who is on the bench is `benchAt` (app/api/today/reads), the one list
 * the Today page and Ask Etyme read (the second Tapin walk, 2026-10-30:
 * three screens, three numbers). This page lists consultant records,
 * which is more people than the bench: somebody asked and not answered,
 * somebody who said no, somebody on a project. So `bench.count` is
 * benchAt's, and each row says where it stands against that list
 * (`benchStanding` in lib/bench-filter); nothing here counts a bench of
 * its own. Read where the Today page reads it (`todayReads`), never at a
 * client.
 */
export async function GET(request: NextRequest) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error

  if (!hasPermission(caller.permissions, 'consultants.read')) {
    return NextResponse.json(
      { error: { code: 'FORBIDDEN', message: benchClosedSays(caller.company?.name) } },
      { status: 403 }
    )
  }

  const sp = request.nextUrl.searchParams
  const q = sp.get('q')?.trim() || null
  const skillsParam = sp.get('skills')?.trim() || null
  const availability = sp.get('availability')?.trim() || null
  const workAuth = sp.get('workAuth')?.trim() || null
  const tier = sp.get('tier')?.trim() || null
  const page = Math.max(1, parseInt(sp.get('page') ?? '1', 10) || 1)
  const limit = Math.min(100, Math.max(1, parseInt(sp.get('limit') ?? '25', 10) || 25))
  const skip = (page - 1) * limit

  const skills = skillsParam
    ? skillsParam.split(',').map((s) => s.trim()).filter(Boolean)
    : null

  // Build Prisma where clause
  // A caller sees consultants who have a BenchListing granted to their company,
  // OR consultants that belong to their own company (via Context).
  const companyId = caller.company?.id

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const where: any = {}
  const andClauses: any[] = []

  // Visibility: only consultants the caller's company can see
  // (those with active bench listings to this company, or same-company consultants)
  if (companyId) {
    andClauses.push({
      OR: [
        {
          listings: {
            some: {
              companyId,
              revokedAt: null,
              ...(tier ? { tier: tier as 'RETAINED' | 'MARKETING' } : {}),
            },
          },
        },
        {
          person: {
            contexts: {
              some: {
                companyId,
                revokedAt: null,
              },
            },
          },
        },
      ],
    })
  }

  // Who this firm reads only its own words about: somebody asked on her
  // own record who has not said yes (`firmReadsAt`, lib/consultant-portfolio/
  // before-her-yes). A filter never matches her on a field of hers, or a
  // firm could find her by searching for it.
  const reads = companyId ? await firmReadsAt({ companyId, callerPersonId: caller.person.id }) : new Map()
  const typedOnlyRows = typedOnlyIds(reads)
  const hers = typedOnlyRows.length > 0 ? { id: { notIn: typedOnlyRows } } : {}

  // Free text search
  if (q) {
    andClauses.push({
      OR: [
        { ...hers, person: { name: { contains: q, mode: 'insensitive' } } },
        { ...hers, headline: { contains: q, mode: 'insensitive' } },
        { ...hers, skills: { hasSome: [q] } },
        // And this firm's own words about them, on its listing.
        ...(companyId
          ? [{ listings: { some: { companyId, revokedAt: null, OR: [{ firmName: { contains: q, mode: 'insensitive' } }, { firmHeadline: { contains: q, mode: 'insensitive' } }, { firmSkills: { hasSome: [q] } }] } } }]
          : []),
        // The address it asked at, which it typed, where it read nothing else.
        ...(typedOnlyRows.length > 0 ? [{ id: { in: typedOnlyRows }, person: { primaryEmail: { contains: q, mode: 'insensitive' } } }] : []),
      ],
    })
  }

  // Skill filter (AND — consultant must have all listed skills)
  if (skills && skills.length > 0) {
    andClauses.push({
      OR: [
        { ...hers, skills: { hasEvery: skills } },
        ...(companyId ? [{ listings: { some: { companyId, revokedAt: null, firmSkills: { hasEvery: skills } } } }] : []),
      ],
    })
  }

  // Availability filter: her own free date is hers, so a row read only
  // by its listing has none on record and is never filtered out by it.
  if (availability) {
    const availDate = new Date(availability)
    if (!isNaN(availDate.getTime())) {
      andClauses.push({
        OR: [
          { availableFrom: null },
          { availableFrom: { lte: availDate } },
          ...(typedOnlyRows.length > 0 ? [{ id: { in: typedOnlyRows } }] : []),
        ],
      })
    }
  }

  // Work authorization filter: hers, never matched before her yes.
  if (workAuth) {
    andClauses.push({ ...hers, workAuth })
  }

  if (andClauses.length > 0) {
    where.AND = andClauses
  }

  // What each row carries, read the same way for both runs below.
  const include = {
    person: {
      select: {
        id: true, name: true, primaryEmail: true,
        // Whether they have an account of their own: read, never sent.
        passwordHash: true,
        _count: { select: { credentials: true, contexts: { where: { type: 'CONSULTANT', companyId: null } } } },
      },
    },
    // How many other firms ever listed them, taken back or not, as a
    // number only: it decides whose record this is to change, counted as
    // `firmReadsAt` counts it (layer five, j), and nothing about those
    // firms leaves this route.
    _count: { select: { listings: { where: { ...(companyId ? { companyId: { not: companyId } } : {}) } } } },
    listings: companyId
      ? {
          where: { companyId, revokedAt: null },
          select: {
            id: true,
            tier: true,
            state: true,
            rateMin: true,
            rateMax: true,
            grantedAt: true,
            termsEngagementType: true,
            termsPayRateCents: true,
            termsPayCurrency: true,
            termsAgreedAt: true,
            // The firm's own view of the person, read before her own words.
            firmName: true,
            firmHeadline: true,
            firmSkills: true,
            firmLocation: true,
            firmNotes: true,
            firmPhone: true,
          },
        }
      : false,
  } satisfies Prisma.ConsultantProfileInclude

  // The order (fix list, layer five, i). Sorting every row by her own
  // record's name let a row's place hint at a name the firm was never
  // shown. The rows it reads only as typed come after the others, by the
  // date it asked, newest first; everyone else by name as before. The
  // page window runs over the two (`askedLastWindow`), so the total and
  // the pages stay honest.
  const othersWhere = typedOnlyRows.length > 0 ? { AND: [where, { id: { notIn: typedOnlyRows } }] } : where
  const [othersTotal, typedMatched] = await Promise.all([
    prisma.consultantProfile.count({ where: othersWhere }),
    typedOnlyRows.length > 0 && companyId
      ? prisma.benchListing.findMany({
          where: { companyId, revokedAt: null, consultantId: { in: typedOnlyRows }, consultant: where },
          select: { consultantId: true },
          // Newest ask first; the id breaks a tie so two asks of one day never swap between pages.
          orderBy: [{ invitedAt: { sort: 'desc', nulls: 'last' } }, { consultantId: 'asc' }],
        })
      : Promise.resolve([] as { consultantId: string }[]),
  ])
  const total = othersTotal + typedMatched.length
  const window = askedLastWindow({ othersTotal, skip, limit })
  const typedPage = typedMatched.slice(window.typed.skip, window.typed.skip + window.typed.take).map((l) => l.consultantId)
  const [others, typedRows] = await Promise.all([
    window.others.take > 0
      ? prisma.consultantProfile.findMany({
          where: othersWhere,
          include,
          // The id breaks a tie, so two people of one name never swap between pages.
          orderBy: [{ person: { name: 'asc' } }, { id: 'asc' }],
          skip: window.others.skip,
          take: window.others.take,
        })
      : Promise.resolve([]),
    typedPage.length > 0
      ? prisma.consultantProfile.findMany({ where: { id: { in: typedPage } }, include })
      : Promise.resolve([]),
  ])
  const byId = new Map(typedRows.map((p) => [p.id, p]))
  const profiles = [...others, ...typedPage.map((id) => byId.get(id)).filter((p): p is (typeof typedRows)[number] => p != null)]

  // Field-level filtering
  const fieldCtx: FieldContext = {
    permissions: caller.permissions,
    isSubject: false,
  }
  const canSeeCost = canReadCostAggregates(fieldCtx)

  // ── The one bench, read where Today reads it ─────────────────────
  const now = new Date()
  const readsBench = Boolean(companyId) && consultantsReadBench(
    todayReads(caller.permissions, caller.company?.kind ?? null).bench,
    caller.company?.kind ?? null
  )
  const [bench, invited] = readsBench
    ? await Promise.all([
        benchAt(companyId!, now),
        // The same count Today reads (`askedAt`), so the two cannot drift.
        askedAt(companyId!),
      ])
    : [null, null]
  // The firm's own internal staff read as such and never as on the bench (D-004).
  const internal = companyId
    ? await internalStaffAt(companyId, [...new Set([...profiles.map((p) => p.personId), ...(bench ?? []).map((b) => b.personId)])], now)
    : new Set<string>()
  // Placed today through any firm's line (record 77), read by the one
  // shared reader Bench and Today read: excluding no firm (no company has
  // the empty id) reads every firm's line, this one's included, and
  // selects only the person's id. A placement wins over an unanswered ask.
  const placed = readsBench && profiles.length > 0
    ? await placedElsewhereToday('', profiles.map((p) => p.personId), now)
    : new Set<string>()
  // The count stays benchAt's own, the one list; the row says internal staff.
  const onBench = bench ? new Set(bench.map((b) => b.personId)) : null
  if (bench && bench.length > 0) {
    // The Today page logs the same read in the same words.
    const others = bench.map((b) => b.personId).filter((pid) => pid !== caller.person.id)
    if (others.length > 0) {
      logBulkAccess(others, {
        actorPersonId: caller.person.id,
        actorCompanyId: companyId ?? undefined,
        action: 'TALENT_VIEW_ANON',
        reason: 'Read on Consultants: on the bench, as the Today page counts it',
      })
    }
  }

  // Decision 211: her documents, read only for people who said yes to this firm's onboarding.
  // Each firm's ask is its own row: only this firm's are read.
  const askRows = companyId && profiles.length
    ? await prisma.onboardingAsk.findMany({
        where: { companyId, consultantId: { in: profiles.map((p) => p.id) } },
        select: { consultantId: true, companyId: true, askedAt: true, acceptedAt: true },
      })
    : []
  const askOf = (consultantId: string) => onboardingOnCard(factsOfAsk(askRows.find((a) => a.consultantId === consultantId)), companyId)
  const acceptedHere = profiles.filter((p) => askOf(p.id).state === 'ACCEPTED').map((p) => p.personId)
  const docRows = acceptedHere.length
    ? await prisma.verification.findMany({
        where: { personId: { in: acceptedHere }, type: { in: ['I9_EVERIFY', 'BACKGROUND_CHECK'] } },
        orderBy: { createdAt: 'desc' },
        select: { personId: true, type: true, section1CompletedAt: true, result: true },
      })
    : []
  // Decision 215, release 2: the papers she sent this firm while it onboards her, on her card here.
  const paperRows = companyId && acceptedHere.length
    ? await prisma.docInstance.findMany({
        where: {
          template: { companyId }, subjectType: 'PERSON', subjectId: { in: acceptedHere },
          status: { not: KEPT_BY_HOLDER }, file: { isNot: null },
        },
        orderBy: { signedAt: 'desc' },
        select: { id: true, subjectId: true, examinedAt: true, template: { select: { name: true } } },
      })
    : []
  const docsOf = (personId: string) => {
    const mine = docRows.filter((r) => r.personId === personId)
    return {
      papers: paperRows.filter((r) => r.subjectId === personId).map(paperOnCard),
      section1CompletedAt: mine.find((r) => r.type === 'I9_EVERIFY' && r.section1CompletedAt)?.section1CompletedAt ?? null,
      consentAt: consentOf(mine.filter((r) => r.type === 'BACKGROUND_CHECK'))?.at ?? null,
    }
  }
  const data = profiles.map((p) => {
    const isSubject = p.personId === caller.person.id
    const showRate = isSubject || canSeeCost
    // This firm's own view first, the person's own words where it said
    // nothing (`readAsTheFirm`); her own are kept beside under `own`.
    const listing = Array.isArray(p.listings) ? p.listings[0] ?? null : null
    const read = readAsTheFirm(
      { headline: p.headline, skills: p.skills, location: p.location },
      listing
    )
    // Before her yes, on a record whose words are not this firm's, only
    // what it typed (`firmReadsAt`): nothing of hers leaves this route.
    const typed = reads.get(p.id)?.typed ?? null
    // Whose record this is to change from this firm (`recordKeptBy`):
    // the firm's to keep, or theirs, in which case the firm's words go
    // on its listing. The reason is never sent.
    const keptBy = isSubject
      ? 'THEM'
      : recordKeptBy({
          ownAccount: hasOwnAccount({
            passwordSet: Boolean(p.person.passwordHash),
            signIns: p.person._count.credentials,
            ownSeats: p.person._count.contexts,
          }),
          otherFirms: p._count.listings,
        })

    return {
      id: p.id,
      personId: p.personId,
      person: {
        id: p.person.id,
        name: typed ? typed.name : p.person.name,
        email: p.person.primaryEmail,
      },
      headline: typed ? typed.headline : read.headline,
      skills: typed ? typed.skills : read.skills,
      location: typed ? typed.location : read.location,
      notes: typed ? typed.notes : read.notes,
      own: typed ? typed.own : read.own,
      // The résumé's education lines, read only: the person corrects them
      // on their own page, and this firm has no door to change them.
      education: typed ? typed.education : educationShown(p.education, 'FIRM'),
      // Where they stand against the one bench list, and who changes their record.
      standing: benchStanding({ onBench: onBench ? onBench.has(p.personId) : null, listingState: listing?.state ?? null, internal: internal.has(p.personId), placed: placed.has(p.personId) }),
      keptBy,
      listed: listing != null,
      // An address no email can reach (a sample person, on a reserved
      // domain): the row offers no Resend, as Bench's row does (`offersSend`).
      sample: demoEmail(p.person.primaryEmail ?? ''),
      workAuth: typed ? typed.workAuth : p.workAuth,
      // Decision 211, Pax's ruling 5: before her yes on a record whose words
      // are not this firm's, only a phone it typed itself (`firmReadsAt`);
      // the phone she supplied only after her yes.
      phone: typed ? typed.phone : p.phone ?? null,
      // Decision 211 addition 3: the public link's badge and, once on, its
      // address. Before her yes a firm reads only its own ask, never her page.
      publicLink: publicLinkOnCard(p, typed != null, companyId),
      // Decision 211 addition 2: this firm's own onboarding ask, and her answer to it.
      onboarding: askOf(p.id),
      documents: docsOnCard(askOf(p.id).state, docsOf(p.personId)),
      rateFloor: showRate ? (typed ? typed.rateFloor : p.rateFloor) : undefined,
      availableFrom: typed ? typed.availableFrom : p.availableFrom?.toISOString() ?? null,
      visibility: typed ? typed.visibility : p.visibility,
      listings: Array.isArray(p.listings)
        ? p.listings.map((l) => ({
            id: l.id,
            tier: l.tier,
            rateMin: showRate ? l.rateMin : undefined,
            rateMax: showRate ? l.rateMax : undefined,
            grantedAt: l.grantedAt.toISOString(),
            // What the person said: a tier markets nobody until they say yes.
            consent: l.state,
            // The terms stated at listing: the kind is not money, the pay is.
            termsEngagementType: l.termsEngagementType,
            termsPayRateCents: showRate ? l.termsPayRateCents : undefined,
            termsPayCurrency: showRate ? l.termsPayCurrency : undefined,
            termsAgreed: l.termsAgreedAt != null,
          }))
        : [],
    }
  })

  return NextResponse.json({
    data: {
      consultants: data,
      // The firm's bench, as Today and Ask Etyme count it, and the people
      // asked who have not answered. Null where this seat does not read it.
      bench: bench ? { count: bench.length, invited: invited ?? 0 } : null,
      // Whether the ask on Add consultant can go by email (`savingSays`).
      mailLeaves: mailLeaves(),
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    },
  })
}

/**
 * POST /api/consultants
 *
 * Create a consultant by hand. BUILD.md §3 — Supply.
 *
 * Asks a person onto the bench through `askOntoBench`, the one function
 * the public page's "Join the bench" calls too: Person and
 * ConsultantProfile only where none exists, and a BenchListing (MARKETING
 * unless the firm says otherwise) born INVITED. The consultant must say
 * yes before submissions can reference it.
 *
 * Optional terms (2026-10-06): `termsEngagementType` and
 * `termsPayRateCents`, what the firm would pay them when it places them,
 * checked by demand's `checkStatedTerms` and agreed only by their own yes.
 *
 * Requires consultants.write permission (`ADDS_CONSULTANTS`, lib/consultant-portfolio/who-adds).
 */
export async function POST(request: NextRequest) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error

  // The one gate the button and the `?new=1` link read too (`mayAddConsultant`).
  if (!mayAddConsultant(caller.permissions)) {
    return NextResponse.json(
      { error: { code: 'FORBIDDEN', message: whoAddsSays({ kind: caller.company?.kind ?? null, companyName: caller.company?.name ?? null }) } },
      { status: 403 }
    )
  }

  const companyId = caller.company?.id
  if (!companyId) {
    return NextResponse.json(
      { error: { code: 'NO_COMPANY', message: notAtACompany('list of consultants') } },
      { status: 403 }
    )
  }

  const body = await request.json()
  const {
    name,
    email,
    headline,
    skills = [],
    location,
    workAuth,
    rateFloor,
    availableFrom,
    // Marketing unless the firm says otherwise. Retaining is a claim to
    // carry somebody between assignments, and a person has one retained
    // bench — so it is a choice a firm makes, not a default it falls
    // into. As the silent default it kept every new consultant from ever
    // reaching a partner, and the listing door already defaulted the
    // other way, so one firm got two answers.
    tier = 'MARKETING',
    rateMin,
    rateMax,
    notes,
  } = body

  // The fields this route checks before it asks anybody, read the way
  // the Add consultant form's body is built (`readAddConsultant`, ./forms),
  // so a field refused here is always one the form draws.
  const read = readAddConsultant(body)
  if (!read.ok) {
    return NextResponse.json(
      { error: { code: read.code, message: read.message, field: read.field } },
      { status: 422 }
    )
  }

  // Our own W-2 employee: seated here, no bench listing, told and let in
  // by the invitation letter (decisions 102, item 2).
  if (body.ownEmployee === true) {
    const kind = caller.company!.kind
    if (!ownEmployeeOffered(kind)) {
      return NextResponse.json(
        { error: { code: 'CLIENT_HAS_NO_EMPLOYEES', message: clientHasNoEmployeesSays(caller.company!.name), field: 'ownEmployee' } },
        { status: 422 }
      )
    }
    try {
      const firmName = caller.company!.name
      const addr = String(email).trim().toLowerCase()
      const typedName = String(name).trim()
      const existing = await prisma.person.findFirst({
        where: { primaryEmail: { equals: addr, mode: 'insensitive' } },
        select: {
          id: true, passwordHash: true,
          _count: { select: { credentials: true, contexts: true } },
          consultant: { select: { id: true, _count: { select: { listings: true } } } },
        },
      })
      if (existing) {
        const seatedHere = await prisma.context.findFirst({ where: { personId: existing.id, companyId, revokedAt: null }, select: { id: true } })
        if (seatedHere) {
          return NextResponse.json({ error: { code: 'ALREADY_SEATED', message: alreadySeatedSays(typedName, firmName), field: 'email' } }, { status: 409 })
        }
        const hasAccount = !!existing.passwordHash || existing._count.credentials > 0 || existing._count.contexts > 0 ||
          (existing.consultant?._count.listings ?? 0) > 0
        if (hasAccount) {
          return NextResponse.json({ error: { code: 'ALREADY_ON_ETYME', message: alreadyHasAccountSays(addr), field: 'email' } }, { status: 409 })
        }
      }
      const now = new Date()
      const seat = await prisma.$transaction(async (tx) => {
        const person = existing ?? await tx.person.create({ data: { primaryEmail: addr, name: typedName }, select: { id: true, passwordHash: true, _count: { select: { credentials: true, contexts: true } }, consultant: { select: { id: true, _count: { select: { listings: true } } } } } })
        const profile = person.consultant
          ? { id: person.consultant.id }
          : await tx.consultantProfile.create({
              data: {
                personId: person.id,
                headline: typeof headline === 'string' && headline.trim() ? headline.trim() : null,
                skills: skills.map((s: unknown) => String(s)),
                location: typeof location === 'string' && location.trim() ? location.trim() : null,
                workAuth: workAuth || null,
                phone: typeof body.phone === 'string' && body.phone.trim() ? body.phone.trim() : null,
                availableFrom: availableFrom ? new Date(availableFrom) : null,
                visibility: 'INTERNAL',
              },
              select: { id: true },
            })
        const roleId = await employeeRole(tx, companyId)
        const context = await tx.context.create({
          data: {
            personId: person.id,
            companyId,
            type: 'EMPLOYEE',
            roleId,
            grantedById: caller.person.id,
            invitedAt: now,
            invitedById: caller.person.id,
            source: 'INVITE',
            grantReason: `Added as a W2 employee by ${caller.person.name} on ${now.toISOString().slice(0, 10)}`,
          },
          select: { id: true },
        })
        await tx.automationLog.create({
          data: {
            companyId,
            action: 'EMPLOYEE_ADDED',
            summary: `${caller.person.name} added ${typedName} as the firm's own W-2 employee`,
            reason: 'Add consultant, "Our own W-2 employee": the employment is the consent, so no bench listing was made.',
            payload: { personId: person.id, profileId: profile.id, contextId: context.id, createdBy: caller.person.id, door: 'ADD_CONSULTANT' },
            reversible: true,
          },
        })
        return { person, profile, contextId: context.id }
      })
      const mode = await modeOf(companyId)
      const sent = await tryInvitationMail({
        contextId: seat.contextId,
        person: { id: seat.person.id, primaryEmail: addr, passwordHash: seat.person.passwordHash },
        inviterName: caller.person.name,
        inviterId: caller.person.id,
        company: { id: companyId, name: firmName },
        roleName: 'Employee',
        mode,
        now,
      })
      return NextResponse.json(
        {
          data: {
            ownEmployee: true,
            consultant: { id: seat.profile.id, personId: seat.person.id, person: { id: seat.person.id, name: typedName, email: addr } },
            contextId: seat.contextId,
            listing: null,
            mail: sent.mail,
            // Offered whenever the letter did not leave: "Copy invitation", never "sent".
            copyText: sent.mail.state === 'SENT' ? null : copyTextFor({ inviterName: caller.person.name, companyName: firmName, roleName: 'Employee', email: addr, mode }),
            message: ownEmployeeAddedSays({ name: typedName, email: addr, mail: sent.mail.state, why: sent.mail.why }),
          },
        },
        { status: 201 }
      )
    } catch (err) {
      reportError('Adding an own employee failed:', err)
      return NextResponse.json(
        { error: { code: 'INTERNAL', message: 'They were not added. Please try again.' } },
        { status: 500 }
      )
    }
  }

  // One ask, from either door (`askOntoBench`): somebody who already has
  // a record is asked on it, never made again (onboarding walk,
  // 2026-10-27: Maya Brooks signed up herself and adding her was refused);
  // a live ask or a yes is not asked again; a no stands; a listing taken
  // back is asked afresh. Every listing is an invitation only the person
  // answers, and nobody is seated at the firm before that yes.
  try {
    const firm = { id: companyId, name: caller.company!.name }
    // Added from the placement form (decision 151, superseding D-007
    // answer 9): her consent comes first, so the bench invitation goes to
    // her as from Add consultant, and no placement is recorded before her
    // yes. The email stays required: it is how she is found and asked.
    const forPlacement = body.forPlacement === true
    const out = await askOntoBench({
      letter: true,
      firm,
      name,
      email,
      by: { personId: caller.person.id },
      tier: tier as 'RETAINED' | 'MARKETING',
      rateMin: rateMin != null ? parseInt(String(rateMin), 10) : null,
      rateMax: rateMax != null ? parseInt(String(rateMax), 10) : null,
      statedTerms: { engagementType: body.termsEngagementType, payRateCents: body.termsPayRateCents, payCurrency: body.termsPayCurrency },
      newProfile: {
        headline,
        skills,
        location,
        workAuth,
        phone: typeof body.phone === 'string' ? body.phone : null,
        rateFloor: rateFloor != null ? parseInt(String(rateFloor), 10) : null,
        availableFrom: availableFrom ? new Date(availableFrom) : null,
      },
      notes: typeof notes === 'string' ? notes : null,
    })

    // The placement form needs her record, not an ask: a person this firm
    // already holds or has already asked is found, never made twice. A no
    // she gave stands, and is refused as on the Add consultant form.
    if (out.kind === 'NOTHING' && forPlacement && out.path !== 'SAID_NO') {
      const held = await prisma.consultantProfile.findUnique({ where: { personId: out.person.id }, select: { id: true } })
      if (held) {
        return NextResponse.json(
          {
            data: {
              found: true,
              forPlacement: true,
              consultant: { id: held.id, personId: out.person.id, person: { id: out.person.id, name: out.named, email: out.person.primaryEmail } },
              listing: null,
              message: placementFoundSays(out.named, firm.name),
            },
          },
          { status: 200 }
        )
      }
    }
    if (out.kind === 'NOTHING') {
      return NextResponse.json(
        { error: { code: out.path, message: addRefusalSays(out.path, out.named, firm.name), field: 'email' } },
        { status: 409 }
      )
    }
    if (out.kind === 'REFUSED') {
      return NextResponse.json(
        { error: { code: out.code, message: out.says, field: out.field } },
        { status: 422 }
      )
    }
    if (out.kind === 'RACED') {
      return NextResponse.json(
        { error: { code: 'ADDED_A_MOMENT_AGO', message: 'That address got a record a moment ago. Add them again and they are asked onto your bench on the record they have.', field: 'email' } },
        { status: 409 }
      )
    }

    const listing = {
      id: out.listing.id,
      tier: out.listing.tier,
      rateMin: out.listing.rateMin,
      rateMax: out.listing.rateMax,
      status: out.listing.state,
      termsEngagementType: out.listing.termsEngagementType,
      termsPayRateCents: out.listing.termsPayRateCents,
      termsPayCurrency: out.listing.termsPayCurrency,
      termsStatedAt: out.listing.termsStatedAt?.toISOString() ?? null,
      termsAgreedAt: null,
    }
    // The name the firm typed, never the one on somebody's own record
    // (`firmReadsName`): the page never says whether an address has an
    // account (fix list A4).
    const person = { id: out.person.id, name: out.named, email: out.person.primaryEmail }
    const termsSays = out.termsSays ? ` ${out.termsSays}` : ''

    // Only a listing this firm had and she took back is "asked again":
    // the firm listed her before, so nothing new is said about her.
    if (forPlacement) {
      return NextResponse.json(
        {
          data: {
            ...(out.path === 'ASK_AGAIN' ? { asked: true } : {}),
            forPlacement: true,
            consultant: { id: out.profile.id, personId: out.person.id, person },
            listing,
            message: placementAddedSays(out.named, firm.name, out.mail === 'HELD' ? 'KEPT' : out.mail) + termsSays,
          },
        },
        { status: out.path === 'ASK_AGAIN' ? 200 : 201 }
      )
    }

    if (out.path === 'ASK_AGAIN') {
      return NextResponse.json(
        {
          data: {
            asked: true,
            consultant: { id: out.profile.id, personId: out.person.id, person },
            listing,
            message: askedAgainSays({ name: out.named, firm: firm.name, emailed: out.mail === 'EMAILED', kept: out.mail === 'KEPT' }) + termsSays,
          },
        },
        { status: 200 }
      )
    }

    // A new person and a first ask on somebody's own record answer the
    // same, in the same words, with the same status.

    return NextResponse.json(
      {
        data: {
          consultant: {
            id: out.profile.id,
            personId: out.person.id,
            person,
            headline: out.profile.headline,
            skills: out.profile.skills,
            location: out.profile.location,
            workAuth: out.profile.workAuth,
            availableFrom: out.profile.availableFrom?.toISOString() ?? null,
            visibility: out.profile.visibility,
          },
          listing,
          // What adding them did, in a sentence: the ask went, and nothing
          // reaches past the firm until they say yes.
          message: addedSays({
            name: out.named,
            firm: firm.name,
            tier: out.listing.tier,
            emailed: out.mail === 'EMAILED',
            kept: out.mail === 'KEPT',
          }) + termsSays,
        },
      },
      { status: 201 }
    )
  } catch (err) {
    reportError('Asking somebody onto the bench failed:', err)
    return NextResponse.json(
      { error: { code: 'INTERNAL', message: 'The ask did not go out. Please try again.' } },
      { status: 500 }
    )
  }
}
