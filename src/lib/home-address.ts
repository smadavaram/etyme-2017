/**
 * A worker's home address, with its dated history (duet package 4, parity
 * A1; decision 220 hand-off).
 *
 * Why: a W-2 payroll is taxed by the state of work and, for many states,
 * the state of home. The payroll file reads the state of home from here,
 * and only the state, never the street: the employer's payroll provider
 * needs the state, and a home street is the worker's to give.
 *
 * Rules:
 *   - A move never edits the old row. It adds a new one from the day it
 *     takes effect, so a past week's file still reads the state that was
 *     home that week.
 *   - The address in force on a day is the latest row that took effect on
 *     or before that day. Before the first row, there is none.
 *   - Only the person writes their own home address.
 */
import type { PrismaClient } from '@prisma/client'
import { prisma as defaultDb } from '@/lib/db'
import { US_STATES } from '@/lib/packets'

export interface HomeAddressRow {
  street: string | null
  street2: string | null
  city: string | null
  state: string | null
  postalCode: string | null
  country: string
  effectiveFrom: Date
}

export interface HomeAddressInput {
  street?: unknown
  street2?: unknown
  city?: unknown
  state?: unknown
  postalCode?: unknown
  country?: unknown
  effectiveFrom?: unknown
}

export const HOME_ADDRESS_SAYS = {
  noState: 'Pick the state you live in. Payroll needs it for tax.',
  badState: 'That is not a US state. Use its two-letter code, like CO.',
  badZip: 'A US zip code is five digits, or five digits, a dash and four more.',
  noCity: 'Type the city you live in.',
  noStreet: 'Type your street address.',
  badCountry: 'Use the two-letter country code, like US or IN.',
  badDate: 'Pick the day this became your home.',
  future: 'Pick a day no more than a year ahead.',
} as const

const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 200) : null)

/** A two-letter US state code from a code or a spelled name, or null. Pure. */
export function usStateCode(raw: string | null | undefined): string | null {
  if (!raw || !raw.trim()) return null
  const t = raw.trim()
  if (US_STATES[t.toUpperCase()]) return t.toUpperCase()
  const hit = Object.entries(US_STATES).find(([, n]) => n.toLowerCase() === t.toLowerCase())
  return hit ? hit[0] : null
}

/** Checks and tidies what the person typed. Pure. */
export function readHomeAddressInput(i: HomeAddressInput, now: Date): { ok: true; row: HomeAddressRow } | { ok: false; says: string; field: string } {
  const country = (text(i.country) ?? 'US').toUpperCase()
  if (!/^[A-Z]{2}$/.test(country)) return { ok: false, says: HOME_ADDRESS_SAYS.badCountry, field: 'country' }
  const street = text(i.street)
  if (!street) return { ok: false, says: HOME_ADDRESS_SAYS.noStreet, field: 'street' }
  const city = text(i.city)
  if (!city) return { ok: false, says: HOME_ADDRESS_SAYS.noCity, field: 'city' }
  let state = text(i.state)
  let postalCode = text(i.postalCode)
  if (country === 'US') {
    if (!state) return { ok: false, says: HOME_ADDRESS_SAYS.noState, field: 'state' }
    const code = usStateCode(state)
    if (!code) return { ok: false, says: HOME_ADDRESS_SAYS.badState, field: 'state' }
    state = code
    if (postalCode && !/^\d{5}(-\d{4})?$/.test(postalCode)) return { ok: false, says: HOME_ADDRESS_SAYS.badZip, field: 'postalCode' }
  }
  const rawDate = typeof i.effectiveFrom === 'string' && i.effectiveFrom ? i.effectiveFrom : null
  const effectiveFrom = rawDate ? new Date(/^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? `${rawDate}T00:00:00Z` : rawDate) : startOfDay(now)
  if (Number.isNaN(effectiveFrom.getTime())) return { ok: false, says: HOME_ADDRESS_SAYS.badDate, field: 'effectiveFrom' }
  if (effectiveFrom.getTime() > now.getTime() + 366 * 86_400_000) return { ok: false, says: HOME_ADDRESS_SAYS.future, field: 'effectiveFrom' }
  return { ok: true, row: { street, street2: text(i.street2), city, state, postalCode, country, effectiveFrom } }
}

function startOfDay(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()))
}

/** The address in force on a day: the latest that took effect on or before it. Pure. */
export function homeAddressOn<T extends { effectiveFrom: Date; recordedAt?: Date }>(rows: readonly T[], on: Date): T | null {
  let best: T | null = null
  for (const r of rows) {
    if (r.effectiveFrom.getTime() > on.getTime()) continue
    if (!best || r.effectiveFrom.getTime() > best.effectiveFrom.getTime()
      || (r.effectiveFrom.getTime() === best.effectiveFrom.getTime() && (r.recordedAt?.getTime() ?? 0) > (best.recordedAt?.getTime() ?? 0))) best = r
  }
  return best
}

/** The person adds an address. Never edits an old one. */
export async function addHomeAddress(personId: string, row: HomeAddressRow, db: PrismaClient = defaultDb) {
  return db.personHomeAddress.create({ data: { personId, ...row, recordedById: personId }, select: { id: true, effectiveFrom: true } })
}

/** The person's own history, newest first. */
export async function homeAddressHistory(personId: string, db: PrismaClient = defaultDb) {
  return db.personHomeAddress.findMany({
    where: { personId },
    orderBy: [{ effectiveFrom: 'desc' }, { recordedAt: 'desc' }],
    select: { id: true, street: true, street2: true, city: true, state: true, postalCode: true, country: true, effectiveFrom: true, recordedAt: true },
  })
}

/** The state of home on a day, for each person: the only part the payroll file reads. */
export async function homeStatesOn(personIds: readonly string[], on: Date, db: PrismaClient = defaultDb): Promise<Map<string, { state: string | null; country: string }>> {
  const ids = [...new Set(personIds.filter(Boolean))]
  const out = new Map<string, { state: string | null; country: string }>()
  if (!ids.length) return out
  const rows = await db.personHomeAddress.findMany({
    where: { personId: { in: ids }, effectiveFrom: { lte: on } },
    select: { personId: true, state: true, country: true, effectiveFrom: true, recordedAt: true },
  })
  for (const id of ids) {
    const hit = homeAddressOn(rows.filter((r) => r.personId === id), on)
    if (hit) out.set(id, { state: hit.state, country: hit.country })
  }
  return out
}

/** Every person's dated home rows, state and country only, for files that read many periods. */
export async function homeStateRows(personIds: readonly string[], db: PrismaClient = defaultDb) {
  const ids = [...new Set(personIds.filter(Boolean))]
  const out = new Map<string, { state: string | null; country: string; effectiveFrom: Date; recordedAt: Date }[]>()
  if (!ids.length) return out
  const rows = await db.personHomeAddress.findMany({
    where: { personId: { in: ids } },
    select: { personId: true, state: true, country: true, effectiveFrom: true, recordedAt: true },
  })
  for (const r of rows) {
    const list = out.get(r.personId) ?? []
    list.push({ state: r.state, country: r.country, effectiveFrom: r.effectiveFrom, recordedAt: r.recordedAt })
    out.set(r.personId, list)
  }
  return out
}

/**
 * The state the work is in, for the payroll file: the site's state; for a
 * remote site, the state of home; otherwise unknown. Pure.
 */
export function payrollWorkState(site: { state: string | null; isRemote: boolean } | null, homeState: string | null): string | null {
  if (!site) return null
  if (site.isRemote) return homeState
  return usStateCode(site.state)
}
