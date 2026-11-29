/**
 * The payout route's one door (record 140 ungated it; record 129 set its
 * rules). Every step already lives in affiliate-payout.ts; this decides
 * who may take which step and hands over. Nothing here moves money: the
 * most a payout ever produces is a file for the payer's own bank.
 *
 *   close   — Etyme staff close one affiliate's month.
 *   draft   — Etyme staff draft a month's payout. A balance under $50
 *             rolls forward; a negative one is carried, never collected.
 *   approve — an Owner of Etyme's own record, signed in as herself, with
 *             the verified-Owner gate (PAY_AFFILIATES) and a fresh second
 *             check spent on this batch.
 *   issue   — Etyme staff issue the file of an approved payout.
 *   confirm — Etyme staff record the bank's own confirmation.
 *
 * Nothing here reads a sell line, a buy line, a margin or a placement.
 */
import type { PrismaClient } from '@prisma/client'
import { prisma as defaultDb } from '@/lib/db'
import { needsVerifiedOwnerAt } from '@/lib/owner-proof'
import { OWNER_ROLE } from '@/lib/owner-rules'
import { spendCheck } from '@/lib/identity/second-check'
import { etymeTenantId } from './etyme-tenant'
import { PAYOUTS_AWAIT_OWNER_RULING, PAYOUT_HOLD_SAYS } from './payout-hold'
import { AFFILIATE_PAYOUT_ACT, approvePayout, closeStatement, confirmPayout, draftPayout, issuePayoutFile } from './affiliate-payout'

export const PAYOUT_STEPS = ['close', 'draft', 'approve', 'issue', 'confirm'] as const
export type PayoutStep = (typeof PAYOUT_STEPS)[number]

/** Who is asking, as the route proved it. */
export interface PayoutCaller {
  personId: string | null
  /** On ETYME_STAFF_EMAILS. */
  staff: boolean
  /** The company of the seat she is signed in at, and its role name. */
  companyId: string | null
  roleName: string | null
  /** False for a service account, a read-only view or a sample seat. */
  asHerself: boolean
}

export type DoorAnswer =
  | { status: 200; data: Record<string, unknown> }
  | { status: 200; csv: string; filename: string }
  | { status: number; code: string; says: string; extra?: Record<string, unknown> }

const str = (v: unknown, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const day = (v: unknown): Date | null => {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null
  const d = new Date(`${v}T00:00:00Z`)
  return Number.isNaN(d.getTime()) ? null : d
}

/** Pure: which steps a caller may take at all. Staff run the file; only an Owner of Etyme's record approves. */
export function mayTakeStep(step: PayoutStep, c: Pick<PayoutCaller, 'staff' | 'roleName' | 'asHerself'> & { atEtyme: boolean }): { ok: true } | { ok: false; says: string } {
  if (!c.asHerself) return { ok: false, says: 'A payout step is taken by a person signed in as herself.' }
  if (step === 'approve') {
    return c.atEtyme && c.roleName === OWNER_ROLE ? { ok: true } : { ok: false, says: 'Only an Owner of Etyme’s own record approves an affiliate payout.' }
  }
  return c.staff ? { ok: true } : { ok: false, says: 'Only Etyme staff close statements, draft payouts, issue the file and record the bank’s confirmation.' }
}

export async function takePayoutStep(body: Record<string, unknown>, c: PayoutCaller, now: Date = new Date(), db: PrismaClient = defaultDb): Promise<DoorAnswer> {
  const step = PAYOUT_STEPS.find((s) => s === body.step)
  if (!step) return { status: 422, code: 'VALIDATION', says: 'Say which step: close, draft, approve, issue or confirm.' }
  const etymeId = await etymeTenantId(db)
  const may = mayTakeStep(step, { staff: c.staff, roleName: c.roleName, asHerself: c.asHerself && !!c.personId, atEtyme: !!etymeId && c.companyId === etymeId })
  if (!may.ok) return { status: 403, code: 'FORBIDDEN', says: may.says }
  const personId = c.personId!
  const actor = { personId, staff: c.staff }
  const done = (r: { ok: false; says: string } | ({ ok: true } & Record<string, unknown>)): DoorAnswer =>
    r.ok ? { status: 200, data: r } : { status: 409, code: 'REFUSED', says: r.says }

  if (step === 'close') {
    const affiliateId = str(body.affiliateId)
    const month = str(body.month, 7)
    if (!affiliateId || !month) return { status: 422, code: 'VALIDATION', says: 'Say which affiliate and which month, written like 2027-02.' }
    return done(await closeStatement({ affiliateId, month }, actor, now, db))
  }
  if (step === 'draft') {
    const month = str(body.month, 7)
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return { status: 422, code: 'VALIDATION', says: 'Say which month to pay, written like 2027-02.' }
    return done(await draftPayout({ month }, actor, db))
  }
  const batchId = str(body.batchId)
  if (!batchId) return { status: 422, code: 'VALIDATION', says: 'Say which payout.' }
  if (step === 'approve') {
    // Record 140: held until the owner rules. Drafting and statements still work.
    if (PAYOUTS_AWAIT_OWNER_RULING) return { status: 409, code: 'HELD', says: PAYOUT_HOLD_SAYS }
    const gate = await needsVerifiedOwnerAt(etymeId!, 'PAY_AFFILIATES', db)
    if (!gate.ok) return { status: 403, code: 'OWNERSHIP', says: gate.says, extra: { href: gate.href } }
    if (!body.proof) return { status: 403, code: 'SECOND_CHECK', says: 'Check it is you first: a payout is approved only after a fresh second check.', extra: { act: AFFILIATE_PAYOUT_ACT, subjectId: batchId } }
    const spent = await spendCheck({ proof: body.proof, personId, companyId: etymeId!, act: AFFILIATE_PAYOUT_ACT, subjectId: batchId }, now)
    if (!spent.ok) return { status: spent.status, code: spent.code, says: spent.says }
    return done(await approvePayout({ batchId, gate, check: spent.check }, { personId, staff: false }, now, db))
  }
  if (step === 'issue') {
    const r = await issuePayoutFile(batchId, actor, now, db)
    return r.ok ? { status: 200, csv: r.csv, filename: r.filename } : { status: 409, code: 'REFUSED', says: r.says }
  }
  const paidOn = day(body.paidOn)
  const payerReference = str(body.payerReference)
  if (!paidOn || !payerReference) return { status: 422, code: 'VALIDATION', says: 'Confirming a payout needs the day the bank paid it, written like 2027-02-14, and the bank’s reference.' }
  return done(await confirmPayout({ batchId, paidOn, payerReference }, actor, now, db))
}
