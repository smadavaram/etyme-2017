import { NextRequest, NextResponse } from 'next/server'
import { getCallerContext } from '@/lib/api-context'
import { prisma } from '@/lib/db'
import { hasPermission } from '@/lib/permissions'
import { reportingErrors } from '@/lib/alerts'

/**
 * GET  /api/contracts/:id/approver — who the contract names as the person
 *      who approves its weeks.
 * POST /api/contracts/:id/approver — name them. Body: { personId }.
 *
 * ── Why this exists (ruled 2026-12-17) ───────────────────────────────
 *
 * The approved timesheet is the acceptance event in staffing, and only
 * the approver named on the contract accepts it: the hiring manager, or
 * the delegate they hand it to. Silence never approves. The approve route
 * already refuses anyone else on the buyer's side once a name is set
 * (`mayApprove`); until now nothing in the app could set the name.
 *
 * ── Who may name ─────────────────────────────────────────────────────
 *
 * The firm that receives the work only (the end client where there is
 * one, else the billed client): a seat there that holds
 * `timesheets.approve`, or the named approver themselves handing the
 * weeks to a delegate. A seller never picks who accepts its own work, and
 * a firm in the middle of a chain is a seller here. The person named must
 * hold a seat at the receiving firm, so a week is never accepted by
 * someone outside it. Every change is kept on the automation log with who
 * it moved from and to.
 */

async function load(id: string) {
  return prisma.sellContract.findUnique({
    where: { id },
    select: {
      id: true, companyId: true, clientCompanyId: true, endClientCompanyId: true,
      approverPersonId: true,
      approver: { select: { name: true } },
    },
  })
}

function buyerSide(companyId: string | null | undefined, c: { clientCompanyId: string; endClientCompanyId: string | null }) {
  return !!companyId && (companyId === c.clientCompanyId || companyId === c.endClientCompanyId)
}

/** The firm that receives the work and accepts it. */
function receiverOf(c: { clientCompanyId: string; endClientCompanyId: string | null }) {
  return c.endClientCompanyId ?? c.clientCompanyId
}

export const GET = reportingErrors('Contract approver', async (
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) => {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  const { id } = await params
  const c = await load(id)
  const party = c && caller.company &&
    (caller.company.id === c.companyId || buyerSide(caller.company.id, c))
  if (!c || !party) {
    return NextResponse.json({ error: { code: 'NOT_FOUND', message: 'Contract not found' } }, { status: 404 })
  }
  return NextResponse.json({
    data: {
      contractId: c.id,
      approverPersonId: c.approverPersonId,
      approverName: c.approver?.name ?? null,
      says: c.approverPersonId
        ? `${c.approver?.name ?? 'The named approver'} approves this contract's weeks. Nobody else does, and a week nobody answers is chased, never approved.`
        : 'No approver is named yet, so anyone at the client who may approve hours can approve these weeks. Name one to make it theirs alone.',
    },
  })
})

export const POST = reportingErrors('Naming the contract approver', async (
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) => {
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  const { id } = await params
  const c = await load(id)
  if (!c || !caller.company || !(caller.company.id === c.companyId || buyerSide(caller.company.id, c))) {
    return NextResponse.json({ error: { code: 'NOT_FOUND', message: 'Contract not found' } }, { status: 404 })
  }

  if (caller.company.id !== receiverOf(c)) {
    return NextResponse.json(
      { error: { code: 'FORBIDDEN', message: 'The client receiving the work names who approves the weeks. A firm selling the work never picks who accepts it.' } },
      { status: 403 }
    )
  }

  const handingOn = c.approverPersonId !== null && c.approverPersonId === caller.person.id
  if (!handingOn && !hasPermission(caller.permissions, 'timesheets.approve')) {
    return NextResponse.json(
      { error: { code: 'FORBIDDEN', message: 'Only someone who may approve hours, or the approver named today, can name who approves this contract.' } },
      { status: 403 }
    )
  }

  const body = (await request.json().catch(() => null)) as { personId?: unknown } | null
  const personId = typeof body?.personId === 'string' ? body.personId.trim() : ''
  if (!personId) {
    return NextResponse.json(
      { error: { code: 'VALIDATION_ERROR', message: 'Say who approves the weeks.' } },
      { status: 400 }
    )
  }

  const seat = await prisma.context.findFirst({
    where: { personId, companyId: receiverOf(c) },
    select: { person: { select: { name: true } } },
  })
  if (!seat) {
    return NextResponse.json(
      { error: { code: 'VALIDATION_ERROR', message: 'The approver has to work at the client receiving the work. Invite them there first.' } },
      { status: 400 }
    )
  }

  if (personId === c.approverPersonId) {
    return NextResponse.json({ data: { contractId: c.id, approverPersonId: personId, approverName: seat.person.name, changed: false } })
  }

  await prisma.sellContract.update({ where: { id: c.id }, data: { approverPersonId: personId } })
  await prisma.automationLog.create({
    data: {
      companyId: caller.company.id,
      action: 'CONTRACT_APPROVER_NAMED',
      summary: `${seat.person.name} now approves the weeks on this contract`,
      reason: handingOn ? 'Handed on by the approver named before.' : 'Named by the client.',
      payload: { contractId: c.id, from: c.approverPersonId, to: personId, byPersonId: caller.person.id },
      reversible: true,
    },
  }).catch(() => {})

  return NextResponse.json({ data: { contractId: c.id, approverPersonId: personId, approverName: seat.person.name, changed: true } })
})

