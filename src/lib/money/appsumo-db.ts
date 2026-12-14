/**
 * AppSumo redemption, the writes (Pax, 2026-12-13). The rules and words are
 * in ./appsumo.
 *
 *   loadAppSumoCodes   Etyme staff load a batch of AppSumo's codes, each
 *                      for one tier, with the partner who sold them and
 *                      the net Etyme receives, where known
 *   redeemAppSumoCode  a firm's Owner types a code; under the code's lock
 *                      the code is marked redeemed and the firm's lifetime
 *                      plan is written, or neither is
 *   readLifetime       the firm's plan and its seats in use, for a screen
 *   lifetimeSeatRoom   whether one more team seat fits a lifetime firm;
 *                      every door that gives a team seat asks it first
 *
 * Nothing here charges, pays or moves money. A partner's share is carried
 * on the record (who sold it, the net Etyme received); the payout is
 * settled elsewhere.
 */
import type { Prisma, PrismaClient } from '@prisma/client'
import { prisma as defaultDb } from '@/lib/db'
import { isBillableSeat } from './pricing-flow'
import { companyEmailDomains, seatRowOf } from './seat-rows'
import { readSeatCount } from './billing-db'
import { writeActivation } from './affiliate-registry'
import { LIFETIME_SOURCE, REDEEM_TRIES_PER_HOUR, REDEEM_WORDS, codeShapeOk, normalizeCode, redeemedSays, seatRoom, tierOfKey } from './appsumo'

type Db = PrismaClient
type Says = { ok: false; says: string; code: 'EMPTY' | 'NOT_FOUND' | 'USED' | 'ALREADY_LIFETIME' | 'PARTNER_NOT_FOUND' | 'TOO_MANY_TRIES' | 'NO_FIRM' }

/** A refused try the route counts, read from the access log: this firm's refused redemptions in the last hour. */
export async function failedTriesThisHour(companyId: string, now: Date, db: Db = defaultDb): Promise<number> {
  return db.accessLog.count({ where: { actorCompanyId: companyId, action: 'APPSUMO_REDEEM', allowed: false, at: { gte: new Date(now.getTime() - 3_600_000) } } })
}

/** Thrown inside the transaction so the whole redemption rolls back, then read as a refusal. */
class Refusal extends Error {
  constructor(readonly out: Says) { super(out.says) }
}

/**
 * A firm's Owner redeems a code. One transaction, under the code's row lock,
 * so two tries of the same code at once are served one at a time and the
 * second reads it used. The code is marked redeemed and the lifetime plan
 * written together, or neither is. A firm that already has a lifetime plan
 * keeps it, and the code stays good. Where a partner sold the code (named on
 * the batch) or the buyer types a partner's code, the firm's attribution is
 * written with AppSumo as its source, unless the firm was attributed
 * already; either way the plan carries the partner and the net.
 */
export async function redeemAppSumoCode(
  i: { companyId: string; typedCode: unknown; partnerCode?: unknown; byPersonId: string; now?: Date },
  db: Db = defaultDb,
): Promise<{ ok: true; says: string; grant: { id: string; tierKey: string; maxSeats: number; affiliateId: string | null; netCents: number | null } } | Says> {
  const now = i.now ?? new Date()
  const code = normalizeCode(i.typedCode)
  if (!code) return { ok: false, code: 'EMPTY', says: REDEEM_WORDS.empty }
  if (!codeShapeOk(code)) return { ok: false, code: 'NOT_FOUND', says: REDEEM_WORDS.notFound }
  const typedPartner = typeof i.partnerCode === 'string' ? i.partnerCode.trim().toLowerCase() : ''

  try {
    return await db.$transaction(async (tx) => {
      const t = tx as unknown as Db
      const firm = await t.company.findUnique({ where: { id: i.companyId }, select: { id: true } })
      if (!firm) throw new Refusal({ ok: false, code: 'NO_FIRM', says: 'There is no such firm.' })
      const found = await t.$queryRaw<{ id: string }[]>`SELECT id FROM "AppSumoCode" WHERE code = ${code} FOR UPDATE`
      if (found.length === 0) throw new Refusal({ ok: false, code: 'NOT_FOUND', says: REDEEM_WORDS.notFound })
      const row = await t.appSumoCode.findUniqueOrThrow({ where: { id: found[0].id } })
      if (row.redeemedAt) throw new Refusal({ ok: false, code: 'USED', says: REDEEM_WORDS.used })
      if (await t.lifetimeGrant.findUnique({ where: { tenantCompanyId: firm.id } })) throw new Refusal({ ok: false, code: 'ALREADY_LIFETIME', says: REDEEM_WORDS.alreadyLifetime })
      const tier = tierOfKey(row.tierKey)
      if (!tier) throw new Error(`AppSumo code ${row.id} names no tier (${row.tierKey}).`)

      // The partner: the one the batch names, else the one the buyer typed.
      let affiliate: { id: string; code: string } | null = null
      if (row.affiliateId) affiliate = await t.affiliate.findUnique({ where: { id: row.affiliateId }, select: { id: true, code: true } })
      else if (typedPartner) {
        affiliate = await t.affiliate.findUnique({ where: { code: typedPartner }, select: { id: true, code: true } })
        if (!affiliate) throw new Refusal({ ok: false, code: 'PARTNER_NOT_FOUND', says: REDEEM_WORDS.partnerNotFound })
      }

      const marked = await t.appSumoCode.updateMany({ where: { id: row.id, redeemedAt: null }, data: { redeemedAt: now, redeemedByCompanyId: firm.id, redeemedByPersonId: i.byPersonId } })
      if (marked.count === 0) throw new Refusal({ ok: false, code: 'USED', says: REDEEM_WORDS.used })

      // The firm's attribution, written once by the one writer, with its self-referral and active checks.
      let partnerNote: string | null = null
      if (affiliate) {
        const act = await writeActivation(tx, { tenantCompanyId: firm.id, code: affiliate.code, source: 'APPSUMO', activatedAt: now, byPersonId: i.byPersonId, heldAs: 'the firm’s Owner, redeeming an AppSumo code' })
        if (!act.ok) partnerNote = act.says
        else if (act.alreadyWritten) partnerNote = act.affiliateId === affiliate.id ? null : 'The firm was attributed before this code was redeemed, so its attribution stays as it was.'
        else if (act.affiliateId !== affiliate.id) partnerNote = act.note
      }

      const grant = await t.lifetimeGrant.create({
        data: {
          tenantCompanyId: firm.id, tierKey: tier.key, maxSeats: tier.maxSeats, source: LIFETIME_SOURCE, appSumoCodeId: row.id,
          affiliateId: affiliate?.id ?? null, netCents: row.netCents, partnerNote, grantedByPersonId: i.byPersonId, grantedAt: now,
        },
      })
      return { ok: true as const, says: redeemedSays(tier), grant: { id: grant.id, tierKey: grant.tierKey, maxSeats: grant.maxSeats, affiliateId: grant.affiliateId, netCents: grant.netCents } }
    })
  } catch (e) {
    if (e instanceof Refusal) return e.out
    // Two firms' redemptions of one code, or two codes for one firm, racing past the lock: the unique keys hold, and the loser is told plainly.
    if ((e as { code?: string })?.code === 'P2002') {
      const target = String((e as { meta?: { target?: unknown } }).meta?.target ?? '')
      return target.includes('tenantCompanyId') || target.includes('redeemedByCompanyId')
        ? { ok: false, code: 'ALREADY_LIFETIME', says: REDEEM_WORDS.alreadyLifetime }
        : { ok: false, code: 'USED', says: REDEEM_WORDS.used }
    }
    throw e
  }
}

/** Whether a firm may try again now, before any code is read. */
export async function mayTryRedeem(companyId: string, now: Date, db: Db = defaultDb): Promise<{ ok: true } | Says> {
  return (await failedTriesThisHour(companyId, now, db)) >= REDEEM_TRIES_PER_HOUR ? { ok: false, code: 'TOO_MANY_TRIES', says: REDEEM_WORDS.tooManyTries } : { ok: true }
}

/** The firm's lifetime plan with its team seats in use today, or null for a firm without one. */
export async function readLifetime(companyId: string, now: Date = new Date(), db: Db = defaultDb) {
  const g = await db.lifetimeGrant.findUnique({ where: { tenantCompanyId: companyId } })
  if (!g) return null
  return { tierKey: g.tierKey, maxSeats: g.maxSeats, source: g.source, grantedAt: g.grantedAt, seatsInUse: await readSeatCount(companyId, now, { db }) }
}

/**
 * Whether one more team seat fits a lifetime firm. A firm without a lifetime
 * plan always has room here (its tier is read where it is billed). `role` is
 * the role the seat is being given; `already` is true when the seat is
 * counted today, so moving it to another role that is a seat adds nothing.
 */
export async function lifetimeSeatRoom(
  i: { companyId: string; type?: string | null; role: { permissions: readonly string[] | null; name: string | null } | null; email?: string | null; already?: boolean; now?: Date },
  db: Db | Prisma.TransactionClient = defaultDb,
): Promise<{ ok: true } | { ok: false; says: string }> {
  const g = await (db as Db).lifetimeGrant.findUnique({ where: { tenantCompanyId: i.companyId }, select: { tierKey: true, maxSeats: true } })
  if (!g) return { ok: true }
  // Workers, client contacts and viewers are free and never a team seat. A
  // seat counts by the same rule the seat charge uses (seat-rows), so an
  // employee on a company email counts here too (owner ruling, 2026-12-13).
  if (i.already) return { ok: true }
  const now = i.now ?? new Date()
  const row = seatRowOf({ type: i.type ?? 'EMPLOYEE', revokedAt: null, role: i.role, email: i.email ?? null }, await companyEmailDomains(i.companyId, db))
  const adds = isBillableSeat(row, now)
  if (!adds) return { ok: true }
  return seatRoom({ maxSeats: g.maxSeats, tierKey: g.tierKey, seatsNow: await readSeatCount(i.companyId, now, { db: db as Db }), adds })
}

/**
 * Etyme staff load a batch of codes. Each code is kept once: a code already
 * loaded is left as it was and counted, never changed. The partner, where
 * named, is found by its own code; a batch naming an unknown partner is
 * refused whole.
 */
export async function loadAppSumoCodes(
  i: { batch: unknown; tierKey: unknown; codes: unknown; netCents?: unknown; partnerCode?: unknown; byPersonId: string; staff: boolean },
  db: Db = defaultDb,
): Promise<{ ok: true; added: number; alreadyLoaded: number } | { ok: false; says: string }> {
  if (!i.staff) return { ok: false, says: 'Only Etyme staff load AppSumo codes.' }
  const batch = typeof i.batch === 'string' ? i.batch.trim() : ''
  if (batch.length < 2) return { ok: false, says: 'Name the batch, for example the date of AppSumo’s export.' }
  const tier = tierOfKey(typeof i.tierKey === 'string' ? i.tierKey : null)
  if (!tier) return { ok: false, says: 'Say which tier these codes buy: TIER_1, TIER_2 or TIER_3.' }
  const list = Array.isArray(i.codes) ? i.codes.map(normalizeCode).filter(Boolean) : []
  if (list.length === 0) return { ok: false, says: 'Paste at least one code.' }
  if (list.length > 5000) return { ok: false, says: 'Load at most 5,000 codes at a time.' }
  const bad = list.find((c) => !codeShapeOk(c))
  if (bad) return { ok: false, says: `“${bad.slice(0, 70)}” is not a code: a code is letters, digits and dashes, 4 to 64 of them.` }
  const netCents = i.netCents === undefined || i.netCents === null || i.netCents === '' ? null : Number(i.netCents)
  if (netCents !== null && (!Number.isInteger(netCents) || netCents < 0)) return { ok: false, says: 'The net Etyme receives is a whole number of cents, or left blank.' }
  let affiliateId: string | null = null
  const partner = typeof i.partnerCode === 'string' ? i.partnerCode.trim().toLowerCase() : ''
  if (partner) {
    const a = await db.affiliate.findUnique({ where: { code: partner }, select: { id: true } })
    if (!a) return { ok: false, says: 'That partner code is not on the registry, so nothing was loaded.' }
    affiliateId = a.id
  }
  const unique = [...new Set(list)]
  const out = await db.appSumoCode.createMany({
    data: unique.map((code) => ({ code, tierKey: tier.key, batch, netCents, affiliateId, loadedByPersonId: i.byPersonId })),
    skipDuplicates: true,
  })
  return { ok: true, added: out.count, alreadyLoaded: unique.length - out.count }
}
