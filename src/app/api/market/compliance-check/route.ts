import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import {
  checkComplianceCheckAsk,
  COMPLIANCE_CHECK_ASKED,
  COMPLIANCE_CHECK_LEAD_TYPE,
  COMPLIANCE_CHECK_SOURCE,
  COMPLIANCE_CHECK_THANKS,
} from '@/lib/public-site/compliance-check'
import { CAPTURE } from '@/lib/public-site/home-page-words'

/**
 * The free compliance check's email capture (decision 156). Open to the
 * public behind a ticked yes, shaped like the course door's route: one
 * lead row per address, one ledger row per ask. Nothing is emailed from
 * here, to the visitor or anyone: a person reads the request first.
 */
export async function POST(request: NextRequest) {
  let body: Record<string, unknown>
  try {
    body = (await request.json()) as Record<string, unknown>
  } catch {
    return NextResponse.json({ error: { code: 'BAD_BODY', message: 'Nothing readable arrived.' } }, { status: 400 })
  }
  const verdict = checkComplianceCheckAsk(body && typeof body === 'object' ? body : {})
  if (!verdict.ok) return NextResponse.json({ error: { code: verdict.code, message: verdict.says } }, { status: 400 })

  const { email } = verdict
  const now = new Date()
  // A person already on file from another door keeps that row as it was.
  let lead = await prisma.marketingLead.findUnique({ where: { email }, select: { id: true } })
  if (!lead) {
    lead = await prisma.marketingLead.create({
      data: { email, source: COMPLIANCE_CHECK_SOURCE, asked: COMPLIANCE_CHECK_ASKED, consentAt: now },
      select: { id: true },
    })
  }
  await prisma.automationLog.create({
    data: {
      action: 'COMPLIANCE_CHECK_LEAD',
      summary: 'A firm asked for the free compliance check on the home page',
      reason: 'The visitor ticked the yes and sent the form; nothing is sent until a person reads the request',
      payload: { leadId: lead.id, leadType: COMPLIANCE_CHECK_LEAD_TYPE, consentAt: now.toISOString(), consentWords: CAPTURE.consent },
      reversible: false,
    },
  })
  return NextResponse.json({ data: { says: COMPLIANCE_CHECK_THANKS } })
}
