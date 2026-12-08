import { NextRequest, NextResponse } from 'next/server'
import { reportError } from '@/lib/alerts'
import { getCallerContext, realPersonId, refusalFor } from '@/lib/api-context'
import { hasPermission } from '@/lib/permissions'
import { voidBill } from '@/lib/money/bill-void-db'

/**
 * POST /api/invoices/:id/void   { reasonCode, note? }
 *
 * Voids a bill the firm raised or sent and nobody has paid: one credit
 * note for the whole total, its lines released so the weeks can be billed
 * again (`lib/money/bill-void`). A draft is withdrawn instead. Only
 * whoever sends bills (`invoices.issue`) at the firm that raised it.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error

  if (!hasPermission(caller.permissions, 'invoices.issue')) {
    return NextResponse.json(
      { error: { code: 'FORBIDDEN', message: refusalFor(caller, { doing: 'Voiding a bill', needs: 'invoices.issue' }) } },
      { status: 403 }
    )
  }
  const companyId = caller.company?.id ?? null
  if (!companyId) {
    return NextResponse.json(
      { error: { code: 'NOT_FOUND', message: 'A bill is between two companies, and your seat is not at one.' } },
      { status: 404 }
    )
  }

  const { id } = await params
  const body = await request.json().catch(() => ({}))
  const reasonCode = typeof body?.reasonCode === 'string' ? body.reasonCode : ''
  const note = typeof body?.note === 'string' && body.note.trim() ? body.note.trim() : null

  try {
    const out = await voidBill({ invoiceId: id, companyId, by: { personId: realPersonId(caller), name: caller.person.name }, reasonCode, note })
    if (!out.ok) {
      return NextResponse.json({ error: { code: out.code, message: out.says, ...(out.field ? { field: out.field } : {}) } }, { status: out.status })
    }
    return NextResponse.json({
      data: {
        number: out.number, voided: true, creditNoteId: out.creditNoteId,
        amountMinor: out.amountMinor, currency: out.currency, released: out.released,
        message: out.says,
      },
    })
  } catch (err) {
    reportError('Voiding a bill failed:', err)
    return NextResponse.json({ error: { code: 'INTERNAL', message: 'The bill could not be voided.' } }, { status: 500 })
  }
}
