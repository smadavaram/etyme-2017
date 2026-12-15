import { NextRequest, NextResponse } from 'next/server'
import { getCallerContext, realPersonId } from '@/lib/api-context'
import { prisma } from '@/lib/db'
import { emit } from '@/lib/events'
import { reportingErrors } from '@/lib/alerts'
import { maySwitchPlugin, pluginsOfferedTo, notOfferedSays } from '@/lib/plugins'
import { LEGAL_KINDS, LEGAL_TITLES, isLegalKind, checkLegalBody, currentLegal, standardLegalText, legalHref, type LegalKind } from '@/lib/public-site/site-legal'

/**
 * The firm's own Terms and Privacy pages (Sharath, 2026-12-15).
 *
 * GET   /api/settings/site-legal                 both pages as the door shows them, the standard text, and every version
 * PATCH { kind: 'TERMS' | 'PRIVACY', body }      the Owner saves a new version; body null goes back to the standard text
 *
 * It is the firm's text: Etyme writes none of it for them. Every save is a
 * new version on the firm's record, who and when, and every earlier version
 * is kept; nothing is overwritten or deleted. Owner only, a verified Owner,
 * never the twin or an agent; an Admin reads. Open while the site is off,
 * so the pages are ready before it goes public. Every save is an Event.
 */

type Row = { kind: LegalKind; version: number; body: string | null; writtenById: string; writtenAt: Date }

async function screen(companyId: string, firm: string, slug: string | null) {
  const rows = (await prisma.siteLegalText.findMany({
    where: { companyId },
    orderBy: [{ kind: 'asc' }, { version: 'desc' }],
    take: 400,
    select: { kind: true, version: true, body: true, writtenById: true, writtenAt: true },
  })) as Row[]
  const people = await prisma.person.findMany({
    where: { id: { in: [...new Set(rows.map((r) => r.writtenById))] } },
    select: { id: true, name: true },
  })
  const nameOf = new Map(people.map((p) => [p.id, p.name || 'An Owner']))
  return LEGAL_KINDS.map((kind) => {
    const mine = rows.filter((r) => r.kind === kind)
    const now = currentLegal(kind, firm, mine)
    return {
      kind,
      title: LEGAL_TITLES[kind],
      href: slug ? legalHref(slug, kind) : null,
      body: now.body,
      isStandard: now.isStandard,
      standard: standardLegalText(kind, firm),
      versions: mine.map((r) => ({
        version: r.version,
        writtenAt: r.writtenAt.toISOString(),
        writtenBy: nameOf.get(r.writtenById) ?? 'An Owner',
        isStandard: r.body === null,
        body: r.body,
      })),
    }
  })
}

export const GET = reportingErrors('settings/site-legal GET', async (request: NextRequest) => {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  if (!caller.company) return NextResponse.json({ error: { code: 'NO_COMPANY', message: 'Terms and Privacy are a company setting. Open them from a company seat.' } }, { status: 403 })
  const role = caller.context.roleId
    ? await prisma.role.findFirst({ where: { id: caller.context.roleId, companyId: caller.company.id }, select: { name: true } })
    : null
  if (!role || (role.name !== 'Owner' && role.name !== 'Admin')) {
    return NextResponse.json({ error: { code: 'FORBIDDEN', message: `The Terms and Privacy pages at ${caller.company.name} are read by its Owners and Admins.` } }, { status: 403 })
  }
  if (!pluginsOfferedTo(caller.company.kind).some((p) => p.key === 'WEBSITE')) {
    return NextResponse.json({ error: { code: 'NOT_OFFERED', message: notOfferedSays() } }, { status: 403 })
  }
  const c = await prisma.company.findUnique({ where: { id: caller.company.id }, select: { name: true, slug: true } })
  return NextResponse.json({ data: { pages: await screen(caller.company.id, c?.name ?? caller.company.name, c?.slug ?? null), canSet: role.name === 'Owner' } })
})

export const PATCH = reportingErrors('settings/site-legal PATCH', async (request: NextRequest) => {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  const may = await maySwitchPlugin({ ...caller, twin: Boolean((caller as any).twin) })
  if (!may.ok) {
    return NextResponse.json({ error: { code: may.code === 'OWNER_NOT_VERIFIED' ? 'OWNER_NOT_VERIFIED' : 'FORBIDDEN', message: may.says, ...(may.href ? { href: may.href } : {}) } }, { status: 403 })
  }
  const by = realPersonId(caller)
  if (!by) return NextResponse.json({ error: { code: 'PERSON_REQUIRED', message: 'An integration cannot change the Terms or Privacy page. An Owner has to.' } }, { status: 403 })
  if (!pluginsOfferedTo(caller.company!.kind).some((p) => p.key === 'WEBSITE')) {
    return NextResponse.json({ error: { code: 'NOT_OFFERED', message: notOfferedSays() } }, { status: 403 })
  }
  const companyId = caller.company!.id
  const body = await request.json().catch(() => null) as { kind?: unknown; body?: unknown } | null
  if (!body || !isLegalKind(body.kind)) {
    return NextResponse.json({ error: { code: 'VALIDATION', message: 'Say which page: TERMS or PRIVACY.' } }, { status: 422 })
  }
  if (body.body === undefined) {
    return NextResponse.json({ error: { code: 'VALIDATION', message: 'Send the text of the page, or none to use the standard text.' } }, { status: 422 })
  }
  const checked = checkLegalBody(body.body)
  if (!checked.ok) return NextResponse.json({ error: { code: 'VALIDATION', message: checked.says } }, { status: 422 })
  const kind = body.kind

  // A new version, never an overwrite. Two saves at once: the later one takes the next number.
  let saved: { version: number } | null = null
  for (let attempt = 0; attempt < 3 && !saved; attempt++) {
    const top = await prisma.siteLegalText.findFirst({ where: { companyId, kind }, orderBy: { version: 'desc' }, select: { version: true } })
    try {
      saved = await prisma.siteLegalText.create({
        data: { companyId, kind, version: (top?.version ?? 0) + 1, body: checked.value, writtenById: by },
        select: { version: true },
      })
    } catch (e: any) {
      if (e?.code !== 'P2002') throw e
    }
  }
  if (!saved) return NextResponse.json({ error: { code: 'CONFLICT', message: 'Someone else saved this page at the same moment. Open it again and save once more.' } }, { status: 409 })

  await emit({ type: 'site.legal_saved', companyId, subjectType: 'Company', subjectId: companyId, actorPersonId: by, payload: { kind, version: saved.version, standard: checked.value === null } })
  const c = await prisma.company.findUnique({ where: { id: companyId }, select: { name: true, slug: true } })
  return NextResponse.json({ data: { pages: await screen(companyId, c?.name ?? '', c?.slug ?? null), canSet: true, saved: { kind, version: saved.version } } })
})
