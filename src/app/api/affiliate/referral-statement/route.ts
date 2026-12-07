import { NextRequest, NextResponse } from 'next/server'
import { getCallerContext, realPersonId } from '@/lib/api-context'
import { accessActor, recordRefusal, type AccessAction } from '@/lib/access-log'
import { readReferralStatement } from '@/lib/money/partner-statement-db'

/**
 * GET /api/affiliate/referral-statement?firm=<tenant id>&month=YYYY-MM —
 * a referral partner reads one referred firm's monthly statement (decision
 * 176): revenue lines, cost lines, profit and the share, with the published
 * definition of direct costs. Only the partner that firm is attributed to
 * reads it; anyone else is refused in a sentence, logged first.
 */
const READ = 'REFERRAL_STATEMENT_READ' as string as AccessAction

export async function GET(request: NextRequest) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  const by = realPersonId(caller)
  if (!by) return NextResponse.json({ error: { code: 'PERSON_REQUIRED', message: 'A partner reads this signed in as herself.' } }, { status: 403 })
  const url = new URL(request.url)
  const firm = url.searchParams.get('firm') ?? ''
  const got = await readReferralStatement({ personId: by, tenantCompanyId: firm, month: url.searchParams.get('month') ?? '' })
  if (!got.ok) {
    if (got.says === 'Say the month as YYYY-MM.') return NextResponse.json({ error: { code: 'VALIDATION', message: got.says } }, { status: 422 })
    await recordRefusal([caller.person.id], { ...accessActor(caller), action: READ, reason: `Refused a referral statement: ${got.says}` })
    return NextResponse.json({ error: { code: 'FORBIDDEN', message: got.says } }, { status: 403 })
  }
  return NextResponse.json({ data: { firm: got.firm, statement: got.statement, notes: got.notes } }, { headers: { 'Cache-Control': 'no-store' } })
}
