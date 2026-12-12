import { NextRequest, NextResponse } from 'next/server'
import { getCallerContext } from '@/lib/api-context'
import { hasPermission } from '@/lib/permissions'
import { staffOnly } from '@/lib/seat'
import { pluginGate } from '@/lib/plugin-gate'
import { recordRefusal } from '@/lib/access-log'
import { logTraineeReads, traineeReadRefusal } from '@/lib/training/caller'
import { assignableTracks } from '@/lib/training/assignment-db'
import { onFirmRecord, personTrainingAt } from '@/lib/training/person-record-db'

/**
 * GET /api/training/people/:personId
 *
 * One person's training on the firm's record, for her profile (Pax,
 * 2026-12-12, Trainings integration piece 1): what the firm assigned, the
 * courses and paths she is on here, the certificates issued here, and the
 * finished tracks she chose to show from anywhere. With what the caller may
 * assign, when she may assign it.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ personId: string }> }) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  const notStaff = staffOnly(caller, 'Training')
  if (notStaff) return notStaff
  const off = await pluginGate(caller, 'TRAIN_TO_BENCH')
  if (off) return off
  const refused = await traineeReadRefusal(caller, request.nextUrl.pathname)
  if (refused) return refused
  const { personId } = await params
  const company = caller.company!
  const onRecord = await onFirmRecord(company.id, personId)
  if (!onRecord) {
    await recordRefusal([{ personId }], { actorPersonId: caller.person.id, actorCompanyId: company.id, action: 'PROFILE_VIEW', reason: `Refused a person's training at ${company.name}: she is not on the firm's record.` })
    return NextResponse.json({ error: { code: 'NOT_FOUND', message: `That person is not on ${company.name}'s record.` } }, { status: 404 })
  }
  const training = await personTrainingAt({ companyId: company.id, firmName: company.name, firmSlug: company.slug, personId, now: new Date() })
  logTraineeReads(caller, [personId], `${onRecord.name}'s training on her profile`)
  const mayAssign = onRecord.mayAssign && hasPermission(caller.permissions, 'consultants.write')
  return NextResponse.json({
    data: {
      ...training,
      learnSlug: company.slug,
      mayAssign,
      tracks: mayAssign ? assignableTracks().map((t) => ({ key: t.key, title: t.title })) : [],
    },
  })
}
