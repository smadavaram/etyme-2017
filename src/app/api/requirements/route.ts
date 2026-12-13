import { reachFor, jobsWhere, teamsSay } from '@/app/api/requisitions/grant-reach'
import { NextRequest, NextResponse } from 'next/server'
import { getSessionEmail, getCallerContext } from '@/lib/api-context'
import { hasPermission } from '@/lib/permissions'
import { requirementScope, seatedDesk, unitsReachedBy } from '@/lib/resolve-client-company'
import { prisma } from '@/lib/db'
import { requirementForReader, jobCountsFor } from './visible'
import { actingDesk } from '@/lib/program-seat'
import { notAtACompany } from '@/app/api/people/not-at-a-company'
import { readJobRequestExtras } from '@/lib/job-request-body'
import { companiesOnList } from '@/app/api/companies/dealings'

/**
 * GET /api/requirements
 *
 * List requirements. BUILD.md: scope=mine|network, sort=priority|recent, q, page
 */
export async function GET(request: NextRequest) {
  const { caller, error: contextError } = await getCallerContext(request)
  if (contextError) return contextError

  // Resolve the desk first, then gate on it. A program office running a
  // client's program reads the client's roles under the client's own
  // role — asked for its own `requirements.read` first, an office whose
  // firm never granted it was refused on a program it runs.
  const desk = await seatedDesk(caller)
  const acting = desk?.acting ?? caller

  // How far this seat reads jobs: the role's own permission or a company
  // grant reads the firm's; an Owner's grant to one team reads that team
  // and the teams under it; an own-work grant the reader's own
  // (`reachFor`, permissionScope). A seat in a client's program reads by
  // the client's role, as before.
  const reach = desk?.seat
    ? { has: hasPermission(acting.permissions, 'requirements.read'), scope: hasPermission(acting.permissions, 'requirements.read') ? 'COMPANY' as const : 'NONE' as const, unitIds: [] as string[], teamNames: [] as string[] }
    : await reachFor(caller, 'requirements.read')
  if (!reach.has) {
    return NextResponse.json(
      {
        error: {
          code: 'FORBIDDEN',
          // The code is for the machine; the sentence is the product.
          // "needs requirements.read" tells somebody the name of a thing
          // they cannot grant themselves and nothing about what to do.
          // Somebody with no company has no seat to add it to and nobody
          // who set up her access (round six, problem 9).
          message: !caller.company && !desk
            ? notAtACompany('Job requests')
            : `Open jobs are not part of your seat at ${desk?.companyName ?? caller.company?.name ?? 'this company'}. ` +
              'Whoever set up your access can add them.',
        },
      },
      { status: 403 }
    )
  }

  // A seat over one business unit reads that unit's roles and no others.
  const seatUnits = await unitsReachedBy(desk?.seat ?? null)

  const url = request.nextUrl
  const page = Math.max(1, parseInt(url.searchParams.get('page') ?? '1', 10))
  const limit = Math.min(50, Math.max(1, parseInt(url.searchParams.get('limit') ?? '20', 10)))
  const q = url.searchParams.get('q') ?? undefined
  const status = url.searchParams.get('status') ?? undefined
  const sort = url.searchParams.get('sort') ?? 'recent'
  const companyId = url.searchParams.get('companyId') ?? undefined

  const id = url.searchParams.get('id') ?? undefined

  // Whose roles count as "mine" for the purpose of showing a rate band.
  // Under a seat that is the client's, because the band belongs to the
  // company that wrote it and the office is holding that company's desk.
  const mineId = desk?.companyId ?? caller.company?.id ?? '__none__'

  // Who may see which demand.
  //
  // This listed every requirement on the platform to anybody signed in —
  // title, skills, location and both ends of the rate band — with no
  // company filter at all. A competitor could read the whole demand side
  // of somebody else's business, and an employee could read their own
  // firm's client work from the next desk.
  //
  // Three legitimate readers: the company that raised it, a supplier who
  // was invited to it, and — where the raiser deliberately opened it —
  // anybody who is allowed to look outside their own company at all.
  // Composed once, in resolve-client-company, so the single-role surfaces
  // inherit the same rule rather than reassembling four fifths of it.
  const scope = requirementScope(caller, desk?.seat ?? null)
  if (!scope) {
    return NextResponse.json({
      data: {
        requirements: [],
        pagination: { page, limit, total: 0, totalPages: 0 },
        counts: { total: 0, open: 0, archived: 0, matches: 0 },
      // Whose roles were read. A program office in a seat is reading the
      // client's, and the page heads itself the way the client would
      // (`lib/page-framing`) instead of implying they are its own.
      desk: {
        companyId: desk?.companyId ?? caller.company?.id ?? null,
        companyName: desk?.companyName ?? caller.company?.name ?? null,
        seated: !!desk?.seat,
        says: desk?.seat
          ? `You are working in ${desk.companyName}'s program. These are ${desk.companyName}'s jobs, not ${caller.company?.name ?? 'your firm'}'s.`
          : null,
      },
      },
    })
  }

  const where: any = { ...scope }
  if (seatUnits) where.orgUnitId = { in: seatUnits }

  if (id) {
    where.id = id
  }

  if (companyId) {
    where.companyId = companyId
  }

  // Everything the reader may see before a tab, a search or a page narrows
  // it: the tiles count from this, so Published and Archived read the same
  // number on every tab (Pax, 2026-12-13).
  const countBase: any = { ...where }

  // ARCHIVED is a stage, not a column value: the request's own word for
  // one that is settled — filled, closed, or put away while still open
  // (`stageOf` in lib/requisition-stage). Added to an AND below so the
  // search clause cannot replace it.
  const archived = status?.toUpperCase() === 'ARCHIVED'
  if (status && !archived) {
    where.status = status.toUpperCase()
  }

  if (q) {
    // AND, not OR. Assigning to where.OR here would have replaced the
    // visibility clause above with a search clause and shown everything.
    where.AND = [
      {
        OR: [
          { title: { contains: q, mode: 'insensitive' } },
          { skills: { hasSome: q.split(',').map((s) => s.trim()) } },
        ],
      },
    ]
  }

  if (archived) {
    where.AND = [...(where.AND ?? []), { OR: [{ status: { in: ['FILLED', 'CLOSED'] } }, { archivedAt: { not: null } }] }]
  }

  // Narrowed at the query to the reach: a team's jobs, or the reader's own.
  const narrowed = jobsWhere(reach, caller.person.id)
  if (narrowed && Object.keys(narrowed).length > 0) where.AND = [...(where.AND ?? []), narrowed]

  const orderBy: any =
    sort === 'priority'
      ? [{ status: 'asc' }, { createdAt: 'desc' }]
      : { createdAt: 'desc' }

  const countWhere: any = narrowed && Object.keys(narrowed).length > 0 ? { ...countBase, AND: [narrowed] } : countBase

  const [requirements, total, countRows] = await Promise.all([
    prisma.requirement.findMany({
      where,
      include: {
        company: { select: { id: true, name: true } },
        endClientCompany: { select: { id: true, name: true } },
        _count: { select: { submissions: true, matches: true, invitations: true } },
      },
      orderBy,
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.requirement.count({ where }),
    prisma.requirement.findMany({
      where: countWhere,
      select: { companyId: true, status: true, approvalState: true, archivedAt: true, _count: { select: { matches: true } } },
    }),
  ])

  return NextResponse.json({
    data: {
      // One row, one place that decides what each reader is told. The
      // gates used to be written inline beside each field, so the four
      // columns a stage is computed from — approvalState, archivedAt,
      // headcount, cancelReason — were loaded and never sent, and a
      // supplier could not tell a live role from a withdrawn one.
      requirements: requirements.map((r) => requirementForReader(r, mineId)),
      // The tiles: over every job this reader may see, not this page's rows.
      counts: jobCountsFor(countRows as any, mineId),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
      // Whose roles were read. A program office in a seat is reading the
      // client's, and the page heads itself the way the client would
      // (`lib/page-framing`) instead of implying they are its own.
      desk: {
        companyId: desk?.companyId ?? caller.company?.id ?? null,
        companyName: desk?.companyName ?? caller.company?.name ?? null,
        seated: !!desk?.seat,
        says: desk?.seat
          ? `You are working in ${desk.companyName}'s program. These are ${desk.companyName}'s jobs, not ${caller.company?.name ?? 'your firm'}'s.`
          : null,
      },
      // How far this seat reads, said where it is less than the firm's.
      reach: {
        scope: reach.scope,
        says: reach.scope === 'UNIT'
          ? `You read jobs for ${teamsSay(reach.teamNames)}.`
          : reach.scope === 'PERSON' ? 'You read the jobs you raised or own.' : null,
      },
    },
  })
}

/**
 * POST /api/requirements
 *
 * Manual create. BUILD.md: "manual create"
 */
export async function POST(request: NextRequest) {
  // The full context rather than just an address, because this needs to
  // know which company the caller belongs to — see below.
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  // The desk this write is made from (`actingDesk`): under a seat, the
  // client's book and the seat's role, never the office's own; else the
  // caller's own. Book and permissions from one answer, never apart.
  const desk = await actingDesk(caller)
  const deskPermissions = desk?.permissions ?? caller.permissions

  const body = await request.json()
  const { companyId, title, skills, location, billMin, billMax, months, startDate, msaId, marginClass, rateVisible } = body

  // The caller's own company, unless they said otherwise — and they may
  // not say otherwise.
  //
  // Two things were wrong here. This demanded companyId from the body
  // and the New requirement form never sent it, so raising a
  // requirement through the screen was impossible: 422 "companyId is
  // required", shown to a person as those words. Every page rendered,
  // every test passed, and the button did not work.
  //
  // And it was taken on trust. The check below confirms the company
  // exists; nothing confirmed it was the caller's, so anybody signed in
  // could raise a requirement under anybody else's name.
  //
  // Taking it from the session fixes both. An MSP raising one on a
  // client's behalf is a real case and not this one — it needs a
  // recorded relationship saying so, and inventing that silently here
  // is how the hole got made.
  const mine = desk?.companyId
  if (!mine) {
    return NextResponse.json(
      { error: { code: 'NO_COMPANY', message: 'You need to belong to a company to raise a requirement.' } },
      { status: 403 }
    )
  }
  if (companyId && companyId !== mine) {
    return NextResponse.json(
      {
        error: {
          code: 'FORBIDDEN',
          message: 'You can only raise a requirement for your own company.',
          field: 'companyId',
        },
      },
      { status: 403 }
    )
  }

  // Which company was asked above. Which desk was not.
  //
  // GET on this file asks for `requirements.read` and POST asked for
  // nothing, which reads as an oversight rather than a decision — so any
  // seat at the firm could open a role. Raising one is the hiring
  // manager's job at a client and the account or delivery manager's at a
  // firm that sells; the viewer, the AP clerk and the compliance officer
  // hold `requirements.read` and stop there (`lib/company-defaults`).
  //
  // Same permission as the client's own path, `POST /api/requisitions`.
  // Two routes that open a role must refuse the same people, or the
  // narrower one simply becomes the way round the wider one.
  if (!hasPermission(deskPermissions, 'requirements.write')) {
    return NextResponse.json(
      {
        error: {
          code: 'NOT_HIRING',
          message:
            `Opening a job is for whoever is hiring at ${desk?.companyName ?? 'your company'} — ` +
            'a hiring manager, or the account manager. Ask them to raise it.',
        },
      },
      { status: 403 }
    )
  }

  if (!title || typeof title !== 'string' || title.trim().length < 3) {
    return NextResponse.json(
      { error: { code: 'VALIDATION', message: 'Title is required (min 3 characters)', field: 'title' } },
      { status: 422 }
    )
  }

  // Decision 211: the description, the work authorization asked for, and the source partner.
  // Pax's ruling 4: a source partner only from this firm's own Companies list.
  const onList = typeof body.sourcePartnerCompanyId === 'string' && body.sourcePartnerCompanyId && desk?.companyId === caller.company?.id
    ? (await companiesOnList(caller, false, true)).ids
    : new Set<string>()
  onList.delete(mine)
  const extras = readJobRequestExtras(body, onList)
  if (!extras.ok) {
    return NextResponse.json(
      { error: { code: 'VALIDATION', message: extras.message, field: extras.field } },
      { status: 422 }
    )
  }

  // Verify company exists

  const requirement = await prisma.requirement.create({
    data: {
      companyId: mine,
      // A vendor answering somebody else's advert is not raising a
      // requisition against their own budget. Approval belongs to whoever
      // owns the demand, and on most of these roles that is not them.
      //
      // Left DRAFT — which is what happened — every award against it was
      // blocked forever. The requisition path set this; the vendor path
      // never did, so the vendor's own roles could never be filled.
      approvalState: 'AUTO_APPROVED',
      // Where the work is, when it is known. Usually it is not: a prime
      // hides the client so their NDA holds.
      endClientCompanyId:
        typeof body.endClientCompanyId === 'string' ? body.endClientCompanyId : null,
      // Who it is worked through — the prime who posted it, or the client
      // direct. Without it there is nobody to submit to.
      payerCompanyId:
        typeof body.payerCompanyId === 'string' ? body.payerCompanyId : null,
      title: title.trim(),
      skills: Array.isArray(skills) ? skills : [],
      location: location ?? null,
      billMin: billMin ?? null,
      billMax: billMax ?? null,
      months: months ?? null,
      startDate: startDate ? new Date(startDate) : null,
      msaId: msaId ?? null,
      marginClass: marginClass ?? null,
      rateVisible: rateVisible === true,
      description: extras.description,
      workAuthRequired: extras.workAuthRequired,
      sourcePartnerCompanyId: extras.sourcePartnerCompanyId,
      status: 'OPEN',
      source: 'MANUAL',
    },
  })

  return NextResponse.json({
    data: {
      requirement: {
        id: requirement.id,
        title: requirement.title,
        skills: requirement.skills,
        status: requirement.status,
        createdAt: requirement.createdAt.toISOString(),
      },
      message: `Requirement "${requirement.title}" created`,
    },
  }, { status: 201 })
}
