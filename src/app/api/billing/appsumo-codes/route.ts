import { NextRequest, NextResponse } from 'next/server'
import { reportingErrors } from '@/lib/alerts'
import { getCallerContext, realPersonId } from '@/lib/api-context'
import { accessActor, recordAccess, recordRefusal } from '@/lib/access-log'
import { loadAppSumoCodes } from '@/lib/money/appsumo-db'

/**
 * POST /api/billing/appsumo-codes — Etyme staff load a batch of AppSumo
 * codes { batch, tierKey, codes[], netCents?, partnerCode? } (Pax,
 * 2026-12-13). A code already loaded is left as it was. Nothing here charges
 * or pays; the partner and the net are carried for the payout settled elsewhere.
 */
const REFUSED = "Loading AppSumo codes is for Etyme's staff only."

export const POST = reportingErrors('billing/appsumo-codes POST', async (request: NextRequest) => {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  const by = realPersonId(caller)
  if (!caller.staff || caller.isService || !by || caller.readOnly) {
    await recordRefusal([caller.company ? { companyId: caller.company.id } : caller.person.id], { ...accessActor(caller), action: 'APPSUMO_CODES_LOAD', reason: 'Refused loading AppSumo codes: not on Etyme’s staff list.' })
    return NextResponse.json({ error: { code: 'FORBIDDEN', message: REFUSED } }, { status: 403 })
  }
  const body = await request.json().catch(() => null) as { batch?: unknown; tierKey?: unknown; codes?: unknown; netCents?: unknown; partnerCode?: unknown } | null
  const got = await loadAppSumoCodes({ batch: body?.batch, tierKey: body?.tierKey, codes: body?.codes, netCents: body?.netCents, partnerCode: body?.partnerCode, byPersonId: by, staff: true })
  if (!got.ok) return NextResponse.json({ error: { code: 'VALIDATION', message: got.says } }, { status: 422 })
  await recordAccess([by], { ...accessActor(caller), action: 'APPSUMO_CODES_LOAD', reason: `Loaded AppSumo codes: ${got.added} added, ${got.alreadyLoaded} already loaded.` })
  return NextResponse.json({ data: got }, { status: 201 })
})
