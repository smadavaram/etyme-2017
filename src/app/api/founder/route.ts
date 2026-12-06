import { NextRequest, NextResponse } from 'next/server'
import { getCallerContext } from '@/lib/api-context'
import { hasPermission } from '@/lib/permissions'
import { isSection } from '@/lib/training/founder-workbook'
import { applyToPortal, approveDepth, exportSnapshot, readWorkbook, saveSection, skipCourse } from '@/lib/training/founder-db'

/**
 * GET  /api/founder            — her workbook, its results and the portal it configures
 * GET  /api/founder?export=1   — her snapshot to keep (JSON)
 * POST /api/founder            — { act: 'section', section, answers, branch? }
 *                                      { act: 'depth' } · { act: 'apply' } · { act: 'skip' }
 *
 * Decision 171, the founder course "Start Your AI Agency Tonight". Signed in,
 * at her own firm. The workbook is hers; applying it to the firm's portal
 * writes the firm's public page, so it needs the right to change that page
 * (settings.manage), the same right the Settings form asks for.
 */

const noFirm = () =>
  NextResponse.json({ error: { code: 'NO_FIRM', message: 'Open the workbook from your own firm, so its answers can set up your portal.' } }, { status: 403 })

export async function GET(request: NextRequest) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  if (!caller.company) return noFirm()
  if (new URL(request.url).searchParams.get('export') === '1') {
    const snap = await exportSnapshot(caller.person.id, caller.company.id, caller.company.name)
    return new NextResponse(JSON.stringify(snap, null, 2), {
      headers: { 'Content-Type': 'application/json', 'Content-Disposition': 'attachment; filename="my-agency-workbook.json"', 'Cache-Control': 'no-store' },
    })
  }
  return NextResponse.json({ data: await readWorkbook(caller.person.id, caller.company.id) }, { headers: { 'Cache-Control': 'no-store' } })
}

export async function POST(request: NextRequest) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  if (!caller.company) return noFirm()
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const me = caller.person.id
  const firm = caller.company.id
  let r
  if (body.act === 'section') {
    if (!isSection(body.section)) {
      return NextResponse.json({ error: { code: 'VALIDATION', message: 'Say which section you are answering.', field: 'section' } }, { status: 422 })
    }
    const answers = body.answers && typeof body.answers === 'object' && !Array.isArray(body.answers) ? (body.answers as Record<string, unknown>) : {}
    r = await saveSection({ personId: me, companyId: firm, firm: caller.company.name, section: body.section, answers, branch: body.branch })
  } else if (body.act === 'depth') {
    r = await approveDepth(me, firm)
  } else if (body.act === 'apply') {
    if (!hasPermission(caller.permissions, 'settings.manage')) {
      return NextResponse.json({ error: { code: 'FORBIDDEN', message: 'Setting up your portal changes your firm’s public page. Ask your Owner or Admin to apply the workbook.' } }, { status: 403 })
    }
    r = await applyToPortal(me, firm)
  } else if (body.act === 'skip') {
    r = await skipCourse(me, firm)
  } else {
    return NextResponse.json({ error: { code: 'VALIDATION', message: 'Say what to do: section, depth, apply or skip.', field: 'act' } }, { status: 422 })
  }
  if (!r.ok) return NextResponse.json({ error: { code: r.status === 422 ? 'VALIDATION' : 'REFUSED', message: r.says } }, { status: r.status })
  return NextResponse.json({ data: { ...r.view, message: r.says } })
}
