/**
 * The doors for a subscription receipt and a tenant's statement (records
 * 126, 127, 138, 140). Etyme never moves money: the tenant pays outside
 * Etyme and a person records it here. Pure: who may, and what the body
 * says. The routes prove who is asking and call `markSubscriptionPaid`.
 */

export interface SubscriptionCaller {
  personId: string | null
  staff: boolean
  companyId: string | null
  roleName: string | null
  asHerself: boolean
}

const OWNER = 'Owner'
const ownerOf = (c: SubscriptionCaller, tenantId: string) => c.companyId === tenantId && c.roleName === OWNER

/** Staff record any tenant's payment; an Owner records her own firm's. */
export function mayRecordReceipt(c: SubscriptionCaller, tenantId: string): { ok: true; ownerOfTenant: boolean } | { ok: false; says: string } {
  if (!c.asHerself || !c.personId) return { ok: false, says: 'A payment is recorded by a person signed in as herself.' }
  if (c.staff) return { ok: true, ownerOfTenant: ownerOf(c, tenantId) }
  if (ownerOf(c, tenantId)) return { ok: true, ownerOfTenant: true }
  return { ok: false, says: 'Only Etyme staff or the firm’s own Owner record a subscription payment.' }
}

/** Staff read any statement; an Owner reads her own firm's. Nobody else. */
export function mayReadStatement(c: SubscriptionCaller, tenantId: string): { ok: true } | { ok: false; says: string } {
  if (c.staff || ownerOf(c, tenantId)) return { ok: true }
  return { ok: false, says: 'A firm’s statement is read by its Owner, or by Etyme staff.' }
}

const day = (v: unknown): Date | null => {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null
  const d = new Date(`${v}T00:00:00Z`)
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v ? null : d
}
const cents = (v: unknown): number | null => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : null)

export interface ReceiptBody {
  tenantCompanyId: string; periodStart: Date; periodEnd: Date; contractorCents: number; platformFeeCents: number
  currency: string; paidAt: Date; reference: string | null; reason: string
}

/** The body, or the sentence naming the field that is missing. */
export function parseReceiptBody(b: Record<string, unknown>): { ok: true; body: ReceiptBody } | { ok: false; field: string; says: string } {
  const tenantCompanyId = typeof b.tenantCompanyId === 'string' ? b.tenantCompanyId.trim() : ''
  if (!tenantCompanyId) return { ok: false, field: 'tenantCompanyId', says: 'Say which firm paid.' }
  const periodStart = day(b.periodStart), periodEnd = day(b.periodEnd), paidAt = day(b.paidOn)
  if (!periodStart || !periodEnd) return { ok: false, field: !periodStart ? 'periodStart' : 'periodEnd', says: 'Say the period paid for, written like 2027-03-01 to 2027-03-31.' }
  if (!paidAt) return { ok: false, field: 'paidOn', says: 'Say the day the money arrived, written like 2027-03-14.' }
  const contractorCents = cents(b.contractorCents), platformFeeCents = cents(b.platformFeeCents ?? 0)
  if (contractorCents == null || platformFeeCents == null) return { ok: false, field: contractorCents == null ? 'contractorCents' : 'platformFeeCents', says: 'A payment is whole cents and never negative.' }
  const reason = typeof b.reason === 'string' ? b.reason : ''
  if (!reason.trim()) return { ok: false, field: 'reason', says: 'Say how you know it was paid, in a few words. The reason is kept on the ledger.' }
  const currency = typeof b.currency === 'string' && b.currency.trim() ? b.currency.trim() : 'USD'
  const reference = typeof b.reference === 'string' && b.reference.trim() ? b.reference.trim().slice(0, 120) : null
  // The period end is inclusive on the form; the receipt's end is the instant after it.
  const end = new Date(periodEnd.getTime() + 86_400_000)
  return { ok: true, body: { tenantCompanyId, periodStart, periodEnd: end, contractorCents, platformFeeCents, currency, paidAt, reference, reason: reason.slice(0, 500) } }
}
