import { NextRequest, NextResponse } from 'next/server'
import { getCallerContext, realPersonId } from '@/lib/api-context'
import { prisma } from '@/lib/db'
import { emit } from '@/lib/events'
import { maySwitchPlugin, pluginsOfferedTo, notOfferedSays } from '@/lib/plugins'
import {
  SITE_LAYOUTS, SITE_LAYOUT_SAYS, SITE_TEMPLATE_NAMES, FONT_PAIRINGS, isOfferedLayout, checkBranding, checkPages, brandingChanged,
  contrastWarnings, approvalHolds, brandingFromRow, brandingColumns, SITE_BRANDING_SELECT, type Branding, type BrandingRow, type SitePage,
} from '@/lib/site-settings'
import { DOOR_SKINS, SKIN_NAMES, isDoorSkin } from '@/lib/public-site/door-skin'

/**
 * The tenant's template, branding and pages (records 111, 79, 121).
 *
 * GET   /api/settings/site-branding   what is stored, and whether the Owner's yes still covers it
 * PATCH { template?, branding?, pages?, tagline?, skin?, runsOnEtyme? }   the Owner saves any of them.
 *
 * The skin is a look over the layout (decision 179): it is neither the layout
 * nor the firm's branding, and saving it touches neither. `runsOnEtyme` is the
 * firm's own opt-in to a "Runs on Etyme" link in its footer (decision 164); it
 * is off unless the Owner turns it on, and never required.
 *
 * The template is a layout and never a look: saving it touches nothing else, and
 * saving branding never touches the template. A change to any stored branding value
 * (logo, colors, font pairing) clears the Owner's yes in the same write, and the reply
 * says so. Pages are words and are not part of the yes.
 *
 * Owner only, a verified Owner, never the twin or an agent. Every act is an Event.
 * The plugin need not be on: the branding is approved before the site may go on.
 */

const SELECT = {
  siteTemplate: true, siteSkin: true, siteRunsOnEtyme: true, ...SITE_BRANDING_SELECT, sitePages: true, siteTagline: true,
  siteBrandingApprovedAt: true, siteBrandingApprovedHash: true,
} as const

type Row = NonNullable<BrandingRow> & { siteTemplate: string; siteSkin: string | null; siteRunsOnEtyme: boolean; sitePages: unknown; siteTagline: string | null; siteBrandingApprovedAt: Date | null; siteBrandingApprovedHash: string | null }

const brandingOf = (c: Row): Branding => brandingFromRow(c)

function screen(c: Row) {
  const branding = brandingOf(c)
  return {
    template: c.siteTemplate,
    // Record 164: the six layouts on offer. A stored earlier template still reads, and is named, but is not offered again.
    templateName: SITE_TEMPLATE_NAMES[c.siteTemplate as keyof typeof SITE_TEMPLATE_NAMES] ?? c.siteTemplate,
    templates: SITE_LAYOUTS.map((k) => ({ key: k, name: SITE_TEMPLATE_NAMES[k], says: SITE_LAYOUT_SAYS[k] })),
    // Decision 179: the looks on offer. Null means the layout's own default look.
    skin: isDoorSkin(c.siteSkin) ? c.siteSkin : null,
    skins: DOOR_SKINS.map((k) => ({ key: k, name: SKIN_NAMES[k].name, says: SKIN_NAMES[k].says })),
    runsOnEtyme: c.siteRunsOnEtyme === true,
    tagline: c.siteTagline,
    branding,
    fontPairings: Object.entries(FONT_PAIRINGS).map(([key, name]) => ({ key, name })),
    contrastWarnings: contrastWarnings(branding),
    pages: (Array.isArray(c.sitePages) ? c.sitePages : []) as SitePage[],
    brandingApproved: approvalHolds(c.siteBrandingApprovedAt, c.siteBrandingApprovedHash, branding),
  }
}

export async function GET(request: NextRequest) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  if (!caller.company) return NextResponse.json({ error: { code: 'NO_COMPANY', message: 'The site settings are a company setting. Open them from a company seat.' } }, { status: 403 })
  const role = caller.context.roleId
    ? await prisma.role.findFirst({ where: { id: caller.context.roleId, companyId: caller.company.id }, select: { name: true } })
    : null
  if (!role || (role.name !== 'Owner' && role.name !== 'Admin')) {
    return NextResponse.json({ error: { code: 'FORBIDDEN', message: `The site settings at ${caller.company.name} are read by its Owners and Admins.` } }, { status: 403 })
  }
  if (!pluginsOfferedTo(caller.company.kind).some((p) => p.key === 'WEBSITE')) {
    return NextResponse.json({ error: { code: 'NOT_OFFERED', message: notOfferedSays() } }, { status: 403 })
  }
  const c = await prisma.company.findUnique({ where: { id: caller.company.id }, select: SELECT })
  return NextResponse.json({ data: { ...screen(c as Row), canSet: role.name === 'Owner' } })
}

export async function PATCH(request: NextRequest) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  const may = await maySwitchPlugin({ ...caller, twin: Boolean((caller as any).twin) })
  if (!may.ok) {
    return NextResponse.json({ error: { code: may.code === 'OWNER_NOT_VERIFIED' ? 'OWNER_NOT_VERIFIED' : 'FORBIDDEN', message: may.says, ...(may.href ? { href: may.href } : {}) } }, { status: 403 })
  }
  const by = realPersonId(caller)
  if (!by) return NextResponse.json({ error: { code: 'PERSON_REQUIRED', message: 'An integration cannot change the site. An Owner has to.' } }, { status: 403 })
  if (!pluginsOfferedTo(caller.company!.kind).some((p) => p.key === 'WEBSITE')) {
    return NextResponse.json({ error: { code: 'NOT_OFFERED', message: notOfferedSays() } }, { status: 403 })
  }
  const companyId = caller.company!.id
  const body = await request.json().catch(() => null) as { template?: unknown; branding?: unknown; pages?: unknown; tagline?: unknown; skin?: unknown; runsOnEtyme?: unknown } | null
  if (!body || (body.template === undefined && body.branding === undefined && body.pages === undefined && body.tagline === undefined && body.skin === undefined && body.runsOnEtyme === undefined)) {
    return NextResponse.json({ error: { code: 'VALIDATION', message: 'Send a template, the branding or the pages to save.' } }, { status: 422 })
  }
  const before = await prisma.company.findUnique({ where: { id: companyId }, select: SELECT }) as Row | null
  if (!before) return NextResponse.json({ error: { code: 'NO_COMPANY', message: 'That company is not found.' } }, { status: 404 })

  const data: Record<string, unknown> = {}
  let approvalCleared = false
  if (body.template !== undefined) {
    if (!isOfferedLayout(body.template)) {
      return NextResponse.json({ error: { code: 'VALIDATION', message: `Pick a layout: ${SITE_LAYOUTS.map((k) => SITE_TEMPLATE_NAMES[k]).join(', ')}.` } }, { status: 422 })
    }
    data.siteTemplate = body.template
  }
  // A look, not branding: it never clears the Owner's yes on the branding.
  if (body.skin !== undefined) {
    if (body.skin !== null && !isDoorSkin(body.skin)) {
      return NextResponse.json({ error: { code: 'VALIDATION', message: `Pick a look: ${DOOR_SKINS.map((k) => SKIN_NAMES[k].name).join(', ')}, or none for the layout's own.` } }, { status: 422 })
    }
    data.siteSkin = body.skin
  }
  if (body.runsOnEtyme !== undefined) {
    if (typeof body.runsOnEtyme !== 'boolean') {
      return NextResponse.json({ error: { code: 'VALIDATION', message: 'Say yes or no to showing "Runs on Etyme" in your footer.' } }, { status: 422 })
    }
    data.siteRunsOnEtyme = body.runsOnEtyme
  }
  if (body.branding !== undefined) {
    const b = checkBranding(body.branding)
    if (!b.ok) return NextResponse.json({ error: { code: 'VALIDATION', message: b.says } }, { status: 422 })
    Object.assign(data, brandingColumns(b.value))
    // A changed stored value clears the yes in the same write (record 111).
    if (brandingChanged(brandingOf(before), b.value) && (before.siteBrandingApprovedAt || before.siteBrandingApprovedHash)) {
      data.siteBrandingApprovedAt = null
      data.siteBrandingApprovedById = null
      data.siteBrandingApprovedHash = null
      approvalCleared = true
    }
  }
  // The tagline is the firm's own words under its name (record 164). Words, like the pages: not part of the yes.
  if (body.tagline !== undefined) {
    if (body.tagline !== null && (typeof body.tagline !== 'string' || body.tagline.trim().length > 140)) {
      return NextResponse.json({ error: { code: 'VALIDATION', message: 'The tagline is up to 140 characters.' } }, { status: 422 })
    }
    data.siteTagline = typeof body.tagline === 'string' && body.tagline.trim() ? body.tagline.trim() : null
  }
  if (body.pages !== undefined) {
    const p = checkPages(body.pages)
    if (!p.ok) return NextResponse.json({ error: { code: 'VALIDATION', message: p.says } }, { status: 422 })
    data.sitePages = p.value
  }
  const after = await prisma.company.update({ where: { id: companyId }, data, select: SELECT }) as Row
  await emit({ type: 'site.settings_saved', companyId, subjectType: 'Company', subjectId: companyId, actorPersonId: by, payload: { template: body.template !== undefined, branding: body.branding !== undefined, pages: body.pages !== undefined, tagline: body.tagline !== undefined, skin: body.skin !== undefined, runsOnEtyme: body.runsOnEtyme !== undefined, approvalCleared } })
  if (approvalCleared) await emit({ type: 'site.branding_withdrawn', companyId, subjectType: 'Company', subjectId: companyId, actorPersonId: by, payload: { because: 'a stored branding value changed' } })
  return NextResponse.json({
    data: {
      ...screen(after), canSet: true, approvalCleared,
      ...(approvalCleared ? { says: 'Your branding changed, so your earlier approval no longer counts. Approve the new branding to keep the site able to go public.' } : {}),
    },
  })
}
