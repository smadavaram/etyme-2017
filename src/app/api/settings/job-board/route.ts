import { NextRequest, NextResponse } from 'next/server'
import { getCallerContext, realPersonId, type CallerContext } from '@/lib/api-context'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/db'
import { emit } from '@/lib/events'
import { draftPoolRole, onBoard, typeOf, readOwnerAreas } from '@/lib/public-site/board'
import { specializationsOf } from '@/lib/public-site'

/**
 * The firm's job board, as its Owner keeps it (record 157).
 *
 * GET    the firm's open and drafted jobs, each with whether it is on the page
 * POST   { skillFamily, skills? }  Etyme drafts a pool role from a skill family.
 *        The draft is never public: it waits for the Owner's yes.
 * PATCH  { id, public }  the Owner's yes (or her taking it back). Only this
 *        puts a job on the public page, and it is ledgered as an Event.
 * PUT    { areas: [{ name, skills[] }] }  the Owner names, renames and orders
 *        her firm's specialization areas (record 157, Amendment 3). Her own
 *        words on her own record; an empty list goes back to the areas the
 *        record proves. Ledgered as `site.settings_saved`.
 *
 * Owner only, a person, never the twin or an agent: a public page is the
 * firm's word to the world.
 */

const NOT_OWNER = (firm: string) =>
  `Only an Owner of ${firm} decides what goes on its public page. Ask an Owner.`

async function ownerOf(caller: CallerContext): Promise<string | null> {
  if (!caller.company || (caller as any).twin || caller.isService) return null
  const role = caller.context.roleId
    ? await prisma.role.findFirst({ where: { id: caller.context.roleId, companyId: caller.company.id }, select: { name: true } })
    : null
  return role?.name === 'Owner' ? realPersonId(caller) : null
}

function refuse(caller: CallerContext) {
  return NextResponse.json(
    { error: { code: 'FORBIDDEN', message: NOT_OWNER(caller.company?.name ?? 'this firm') } },
    { status: 403 }
  )
}

export async function GET(request: NextRequest) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  const by = await ownerOf(caller)
  if (!by) return refuse(caller)
  const rows = await prisma.requirement.findMany({
    where: { companyId: caller.company!.id, archivedAt: null, status: { in: ['DRAFT', 'OPEN'] }, mirrors: { none: {} } },
    orderBy: { createdAt: 'desc' },
    take: 100,
    select: { id: true, title: true, skills: true, workMode: true, poolRole: true, openToNetwork: true, status: true, createdAt: true },
  })
  const spec = await specializationsOf(caller.company!.id)
  return NextResponse.json({
    data: {
      areas: spec.areas,
      named: spec.named,
      // Etyme's reading of the evidence: a suggestion, shown to the Owner
      // only, never on the page until she saves it as her own.
      suggested: spec.suggested,
      jobs: rows.map((r) => ({
        id: r.id,
        title: r.title,
        skills: r.skills,
        type: typeOf(r.workMode),
        pool: r.poolRole,
        onPage: onBoard(r),
        drafted: r.status === 'DRAFT',
      })),
    },
  })
}

export async function POST(request: NextRequest) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  const by = await ownerOf(caller)
  if (!by) return refuse(caller)
  const body = (await request.json().catch(() => ({}))) as { skillFamily?: unknown; skills?: unknown }
  const skills = Array.isArray(body.skills) ? body.skills.filter((s): s is string => typeof s === 'string') : []
  const draft = typeof body.skillFamily === 'string' ? draftPoolRole(body.skillFamily, skills) : null
  if (!draft) {
    return NextResponse.json(
      { error: { code: 'VALIDATION', message: 'Name the skill family, for example “SAP FICO”.', field: 'skillFamily' } },
      { status: 422 }
    )
  }
  const companyId = caller.company!.id
  const job = await prisma.requirement.create({
    data: {
      companyId, title: draft.title, skills: draft.skills, poolRole: true,
      status: 'DRAFT', openToNetwork: false, raisedById: by, ownerId: by,
    },
    select: { id: true, title: true },
  })
  await prisma.automationLog.create({
    data: {
      companyId,
      action: 'POOL_ROLE_DRAFTED',
      summary: `Drafted the pool role “${job.title}” for the public page.`,
      reason: 'The Owner asked for a pool role from a skill family. It stays off the page until the Owner says yes.',
      payload: { requirementId: job.id, askedBy: by },
      reversible: true,
    },
  })
  return NextResponse.json({ data: { id: job.id, says: `“${job.title}” is drafted. It shows on your page only after you say yes.` } }, { status: 201 })
}

export async function PATCH(request: NextRequest) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  const by = await ownerOf(caller)
  if (!by) return refuse(caller)
  const body = (await request.json().catch(() => ({}))) as { id?: unknown; public?: unknown }
  if (typeof body.id !== 'string' || typeof body.public !== 'boolean') {
    return NextResponse.json({ error: { code: 'VALIDATION', message: 'Say which job, and whether it shows on your page.' } }, { status: 422 })
  }
  const companyId = caller.company!.id
  const job = await prisma.requirement.findFirst({
    where: { id: body.id, companyId, archivedAt: null, status: { in: ['DRAFT', 'OPEN'] } },
    select: { id: true, title: true, status: true, poolRole: true },
  })
  if (!job) {
    return NextResponse.json({ error: { code: 'NOT_FOUND', message: 'That job is not an open job at your firm.' } }, { status: 404 })
  }
  // A drafted job request that is not a pool role still waits for its own
  // approval; the page's yes never stands in for it.
  if (body.public && job.status === 'DRAFT' && !job.poolRole) {
    return NextResponse.json(
      { error: { code: 'NOT_OPEN', message: `“${job.title}” is still a draft job request. Open it first, then show it on your page.` } },
      { status: 409 }
    )
  }
  await prisma.requirement.update({
    where: { id: job.id },
    data: { openToNetwork: body.public, ...(body.public && job.status === 'DRAFT' ? { status: 'OPEN' } : {}) },
  })
  await emit({
    // A take-down is its own act on the job, never a settings change (record 158).
    type: body.public ? 'requirement.published' : 'requirement.unpublished',
    companyId,
    subjectType: 'Requirement',
    subjectId: job.id,
    actorPersonId: by,
    payload: { onPublicPage: body.public, pool: job.poolRole, title: job.title },
  })
  return NextResponse.json({
    data: { says: body.public ? `“${job.title}” is on your public page.` : `“${job.title}” is off your public page.` },
  })
}

export async function PUT(request: NextRequest) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  const by = await ownerOf(caller)
  if (!by) return refuse(caller)
  const body = (await request.json().catch(() => ({}))) as { areas?: unknown }
  if (!Array.isArray(body.areas)) {
    return NextResponse.json(
      { error: { code: 'VALIDATION', message: 'Name your areas, for example “SAP Finance” with the skills it covers.', field: 'areas' } },
      { status: 422 }
    )
  }
  const areas = readOwnerAreas(body.areas)
  if (areas.length < body.areas.length) {
    return NextResponse.json(
      { error: { code: 'VALIDATION', message: 'Each area needs a name of 2 to 60 characters, used once.', field: 'areas' } },
      { status: 422 }
    )
  }
  const companyId = caller.company!.id
  await prisma.company.update({ where: { id: companyId }, data: { siteSpecializations: areas.length > 0 ? (areas as unknown as Prisma.InputJsonValue) : Prisma.DbNull } })
  await emit({
    type: 'site.settings_saved',
    companyId,
    subjectType: 'Company',
    subjectId: companyId,
    actorPersonId: by,
    payload: { specializationAreas: areas },
  })
  return NextResponse.json({
    data: {
      areas,
      says: areas.length > 0
        ? `Your page groups jobs and consultants under ${areas.map((a) => `“${a.name}”`).join(', ')}.`
        : 'Your page groups jobs and consultants by what your record proves.',
    },
  })
}
