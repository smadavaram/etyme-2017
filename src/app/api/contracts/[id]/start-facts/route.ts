/**
 * Decision 207: the employer records what a start waits on — the I-9
 * section dates, HR's decision on a background check result, and verified
 * years of experience. Etyme never renders the background check verdict;
 * HR's decision on it is the employer's own. Only the firm that employs
 * the person on this line records these, from a seat that records the I-9.
 */

import { NextRequest, NextResponse } from 'next/server'
import { getCallerContext } from '@/lib/api-context'
import { prisma } from '@/lib/db'
import { hasPermission } from '@/lib/permissions'
import { recordRefusal, accessActor } from '@/lib/access-log'
import { readStartFact } from './read'
import { REPORTED_STATUSES } from '../activate/start-facts'
import { adverseRecordFrom } from '@/lib/attestation'

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  const { id } = await params
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>

  const line = await prisma.sellContract.findUnique({
    where: { id },
    select: { id: true, companyId: true, personId: true, person: { select: { name: true } } },
  })
  if (!line) return NextResponse.json({ error: { code: 'NOT_FOUND', message: 'Contract not found' } }, { status: 404 })

  if (caller.company?.id !== line.companyId) {
    await recordRefusal([line.personId], { ...accessActor(caller), action: 'COMPLIANCE_CHECK', reason: 'Tried to record a start fact at a firm that does not employ the person on this line.' })
    return NextResponse.json({ error: { code: 'NOT_A_PARTY', message: `Only the firm that employs ${line.person.name} on this line records what the start waits on.` } }, { status: 403 })
  }
  if (!hasPermission(caller.permissions, 'consultants.write')) {
    await recordRefusal([line.personId], { ...accessActor(caller), action: 'COMPLIANCE_CHECK', reason: 'Tried to record a start fact without the role that records the I-9.' })
    return NextResponse.json({ error: { code: 'FORBIDDEN', message: 'Only a seat that records the I-9, such as HR, records what the start waits on.' } }, { status: 403 })
  }

  // Decision 207: what she typed herself is claimed, never verified. A seat
  // that records the I-9 does not record its holder's own start (P4 review,
  // 2026-12-10: HR on her own line verified her own years and started).
  if (caller.person.id === line.personId) {
    await recordRefusal([line.personId], { ...accessActor(caller), action: 'COMPLIANCE_CHECK', reason: 'Tried to record what her own start waits on.' })
    return NextResponse.json({ error: { code: 'OWN_START', message: 'Nobody records what their own start waits on. Somebody else who records the I-9 at your firm does it.' } }, { status: 403 })
  }

  const now = new Date()
  const read = readStartFact(body, now)
  if (!read.ok) return NextResponse.json({ error: { code: 'VALIDATION', message: read.says, field: read.field } }, { status: 422 })

  const who = line.person.name
  if (read.kind === 'I9_SECTIONS') {
    const i9 = await prisma.verification.findFirst({ where: { personId: line.personId, type: 'I9_EVERIFY' }, orderBy: { createdAt: 'desc' }, select: { id: true } })
    const data = { section1CompletedAt: read.section1On, section2CompletedAt: read.section2On }
    if (i9) await prisma.verification.update({ where: { id: i9.id }, data })
    else await prisma.verification.create({ data: { personId: line.personId, type: 'I9_EVERIFY', status: 'PENDING', uploadedById: caller.person.id, ...data } })
    return NextResponse.json({ data: { message: read.section2On ? `${who}’s I-9 Sections 1 and 2 are recorded.` : `${who}’s I-9 Section 1 is recorded. Section 2 is due three business days after the start.` } })
  }

  if (read.kind === 'BGC_DECISION') {
    const bgc = await prisma.verification.findFirst({
      where: { personId: line.personId, type: 'BACKGROUND_CHECK', status: { in: [...REPORTED_STATUSES] }, provider: { not: null } },
      orderBy: { createdAt: 'desc' },
      select: { id: true, hrDecidedById: true, status: true, provider: true, result: true, adverseActions: { select: { step: true, sentAt: true, waitEndsAt: true, waitSays: true, reason: true, noticeDocumentId: true } } },
    })
    if (!bgc) return NextResponse.json({ error: { code: 'NO_RESULT', message: `${who}’s background check result is not on file. Record the provider’s result first, then decide.` } }, { status: 409 })
    // Never overwrite another employer's own decision on the shared result.
    if (bgc.hrDecidedById && !(await prisma.context.findFirst({ where: { personId: bgc.hrDecidedById, companyId: line.companyId }, select: { id: true } }))) {
      return NextResponse.json({ error: { code: 'DECIDED_ELSEWHERE', message: `Another firm’s HR has already decided on ${who}’s background check result. Ask the provider for a result ordered by your firm, then decide.` } }, { status: 409 })
    }
    // The steps after an unfavorable report stay one door (/api/compliance/adverse-action):
    // the pre-adverse notice, the wait, the final notice. This door records
    // "do not go ahead" on such a report only once the final notice is given.
    if (read.decision === 'DECLINE' && (bgc.status === 'FLAGGED' || bgc.status === 'FAILED') && adverseRecordFrom(bgc.adverseActions, bgc.result).decision !== 'ADVERSE') {
      return NextResponse.json({ error: { code: 'NOTICES_FIRST', message: `${bgc.provider} ${bgc.status === 'FLAGGED' ? 'flagged' : 'did not clear'} ${who}’s background check. Before HR decides not to go ahead, give ${who} the pre-adverse action notice with a copy of the report, wait, then give the final notice. Record each on the placement’s papers, then decide.` } }, { status: 409 })
    }
    await prisma.verification.update({ where: { id: bgc.id }, data: { hrDecision: read.decision, hrDecidedById: caller.person.id, hrDecidedAt: now } })
    return NextResponse.json({ data: { message: read.decision === 'PROCEED' ? `HR decided to go ahead on ${who}’s background check.` : `HR decided not to go ahead on ${who}’s background check. ${who} cannot start.` } })
  }

  await prisma.verification.create({
    data: {
      personId: line.personId, type: 'EXPERIENCE', status: 'CLEAR', verifiedYears: read.verifiedYears, claimedYears: read.claimedYears,
      uploadedById: caller.person.id, verifiedById: caller.person.id, verifiedAt: now,
    },
  })
  return NextResponse.json({ data: { message: `${read.verifiedYears} years of ${who}’s experience are recorded as verified.` } })
}
