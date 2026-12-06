import { NextRequest, NextResponse } from 'next/server'
import { getCallerContext, realPersonId } from '@/lib/api-context'
import { prisma } from '@/lib/db'
import { emit } from '@/lib/events'
import { maySwitchPlugin, pluginsOfferedTo, notOfferedSays } from '@/lib/plugins'
import { brandingFromRow, SITE_BRANDING_SELECT, type SitePage } from '@/lib/site-settings'
import { askForSiteChange, aiEditsFor, patchFor } from '@/lib/site-settings-ai'

/**
 * POST /api/settings/site-branding/ask { request, draft? }
 *
 * Record 167: Ask Etyme for a change to the site. Returns a proposal and the
 * PATCH body a yes would send; writes nothing. The Owner's yes is the PATCH on
 * /api/settings/site-branding, the same door as every manual save. Owner only,
 * as the PATCH is. The model is reached only through the gateway; with none
 * configured, the reply says so and the manual form still works.
 */
/** GET: whether AI edits are on for this firm, and the sentence the panel shows before anyone asks. */
export async function GET(request: NextRequest) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  const may = await maySwitchPlugin({ ...caller, twin: Boolean((caller as any).twin) })
  if (!may.ok) return NextResponse.json({ error: { code: 'FORBIDDEN', message: may.says } }, { status: 403 })
  return NextResponse.json({ data: await aiEditsFor(caller.company!.id) })
}

export async function POST(request: NextRequest) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  const may = await maySwitchPlugin({ ...caller, twin: Boolean((caller as any).twin) })
  if (!may.ok) {
    return NextResponse.json({ error: { code: may.code === 'OWNER_NOT_VERIFIED' ? 'OWNER_NOT_VERIFIED' : 'FORBIDDEN', message: may.says, ...(may.href ? { href: may.href } : {}) } }, { status: 403 })
  }
  const by = realPersonId(caller)
  if (!by) return NextResponse.json({ error: { code: 'PERSON_REQUIRED', message: 'An integration cannot ask for a change to the site. An Owner has to.' } }, { status: 403 })
  if (!pluginsOfferedTo(caller.company!.kind).some((p) => p.key === 'WEBSITE')) {
    return NextResponse.json({ error: { code: 'NOT_OFFERED', message: notOfferedSays() } }, { status: 403 })
  }
  const body = await request.json().catch(() => null) as { request?: unknown; draft?: unknown } | null
  if (!body || typeof body.request !== 'string') {
    return NextResponse.json({ error: { code: 'VALIDATION', message: 'Write what you would like changed on your site.' } }, { status: 422 })
  }
  const companyId = caller.company!.id
  const c = await prisma.company.findUnique({ where: { id: companyId }, select: { name: true, siteTemplate: true, siteTagline: true, sitePages: true, ...SITE_BRANDING_SELECT } })
  if (!c) return NextResponse.json({ error: { code: 'NO_COMPANY', message: 'That company is not found.' } }, { status: 404 })
  const now = {
    firm: c.name, template: c.siteTemplate, branding: brandingFromRow(c), tagline: c.siteTagline,
    pages: (Array.isArray(c.sitePages) ? c.sitePages : []) as SitePage[],
  }
  const got = await askForSiteChange({ companyId, personId: by, request: body.request, now, draft: body.draft === true })
  await emit({ type: 'site.change_asked', companyId, subjectType: 'Company', subjectId: companyId, actorPersonId: by, payload: { proposed: got.ok, status: got.ok ? 'PROPOSED' : got.status } })
  if (!got.ok) {
    const status = got.status === 'REFUSED' ? 422 : 200
    return NextResponse.json(got.status === 'REFUSED'
      ? { error: { code: 'REFUSED', message: got.says } }
      : { data: { proposed: false, status: got.status, says: got.says, manual: 'You can still change everything with the form below.' } }, { status })
  }
  return NextResponse.json({
    data: {
      proposed: true,
      proposal: got.proposal,
      dropped: got.dropped,
      now,
      // What the yes sends to PATCH /api/settings/site-branding. Nothing is saved until then.
      apply: patchFor(got.proposal),
      says: 'Nothing is saved yet. Check the preview, then say yes to apply it.',
    },
  })
}
