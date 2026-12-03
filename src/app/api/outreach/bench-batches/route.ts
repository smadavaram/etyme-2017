import { NextRequest, NextResponse } from 'next/server'
import { queueSeat, refused } from '../../decision-items/door'
import { outreachNo } from '../door'
import { benchDraft, createBenchBatch, previewBenchBatch } from '@/lib/outreach/bench-letter'

/**
 * GET  /api/outreach/bench-batches             today's bench drafted as a "Who is available" letter
 * GET  /api/outreach/bench-batches?audience=…  the same, with who gets it and who is held
 * POST /api/outreach/bench-batches             raise the batch: one task and one card for the one yes
 *
 * From the Bench (D-005). The letter is built from today's bench on the
 * server; lines typed by the caller are never read. It goes to firms
 * only. Nothing is sent by this route: the outreach agent sends it after
 * one person's yes, with Outreach on.
 */

export async function GET(request: NextRequest) {
  const { seat, error } = await queueSeat(request)
  if (error) return error
  const no = outreachNo(seat)
  if (no) return no
  const audience = request.nextUrl.searchParams.get('audience')
  if (!audience) {
    const d = await benchDraft(seat.companyId)
    return NextResponse.json({ data: { lines: d.lines, onBench: d.onBench, shown: d.shown, kept: d.kept, says: d.says, subject: d.subject, body: d.body } })
  }
  const out = await previewBenchBatch(seat.companyId, { audience, contactKind: request.nextUrl.searchParams.get('contactKind') })
  if (!out.ok) return refused(out.status, out.says, out.field)
  return NextResponse.json({ data: out.data })
}

export async function POST(request: NextRequest) {
  const { seat, error } = await queueSeat(request)
  if (error) return error
  const no = outreachNo(seat)
  if (no) return no
  const body = await request.json().catch(() => null)
  const out = await createBenchBatch({ companyId: seat.companyId, personId: seat.personId }, body)
  if (!out.ok) return refused(out.status, out.says, out.field)
  return NextResponse.json({ data: { id: out.id, contacts: out.contacts, held: out.held } }, { status: 201 })
}
