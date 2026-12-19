import { NextRequest, NextResponse } from 'next/server'
import { getCallerContext } from '@/lib/api-context'
import { emit } from '@/lib/events'
import { reportingErrors } from '@/lib/alerts'
import { addHomeAddress, homeAddressHistory, homeAddressOn, readHomeAddressInput } from '@/lib/home-address'

/**
 * The signed-in person's own home address (duet package 4). Only the person
 * reads and writes it here. A move adds a new dated row; nothing is edited.
 */
export const GET = reportingErrors('Own home address GET', async (request: NextRequest) => {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  const history = await homeAddressHistory(caller.person.id)
  const current = homeAddressOn(history, new Date())
  return NextResponse.json({ current, history })
})

export const POST = reportingErrors('Own home address POST', async (request: NextRequest) => {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  const body = await request.json().catch(() => null)
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: { code: 'VALIDATION', message: 'Send the address as a form.' } }, { status: 422 })
  }
  const read = readHomeAddressInput(body as Record<string, unknown>, new Date())
  if (!read.ok) return NextResponse.json({ error: { code: 'VALIDATION', message: read.says, field: read.field } }, { status: 422 })
  const saved = await addHomeAddress(caller.person.id, read.row)
  // The street stays out of the event: only the state and the day.
  void emit({
    type: 'person.home_address_added',
    companyId: caller.company?.id ?? null,
    subjectType: 'PersonHomeAddress',
    subjectId: saved.id,
    actorPersonId: caller.person.id,
    payload: { effectiveFrom: saved.effectiveFrom.toISOString(), state: read.row.state, country: read.row.country },
  })
  return NextResponse.json({ ok: true, id: saved.id, effectiveFrom: saved.effectiveFrom }, { status: 201 })
})
