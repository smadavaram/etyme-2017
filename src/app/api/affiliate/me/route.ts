import { NextRequest, NextResponse } from 'next/server'
import { getCallerContext, realPersonId } from '@/lib/api-context'
import { readOwnAffiliate } from '@/lib/money/affiliate-registry'

/**
 * GET /api/affiliate/me — the signed-in affiliate's own referrals by firm
 * name, earnings and statements (decision 169: affiliates see referred
 * firms' names). Never another affiliate's, never a firm's contractors,
 * rates or margin. A person who is not an affiliate reads a sentence.
 */
export async function GET(request: NextRequest) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  const by = realPersonId(caller)
  if (!by) return NextResponse.json({ error: { code: 'PERSON_REQUIRED', message: 'An affiliate reads this signed in as herself.' } }, { status: 403 })
  const view = await readOwnAffiliate(by)
  if (!view) return NextResponse.json({ data: null, says: 'You are not an Etyme affiliate yet.' }, { headers: { 'Cache-Control': 'no-store' } })
  return NextResponse.json({ data: view }, { headers: { 'Cache-Control': 'no-store' } })
}
