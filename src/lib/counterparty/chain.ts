/**
 * One chain-position field for a company on a firm's own list (record 147,
 * Sharath's Dec 1 taxonomy ruling, D-006). Pure.
 *
 * It replaces two axes on screen: the "To you" Customer/Supplier tag and
 * the Kind column. Above the reader, a customer is an End Client, an MSP,
 * a Prime Vendor or an SI (project integrator); below the reader there is
 * one word, Supplier. A company may hold several positions at once.
 *
 * Nothing here changes a gate. The register rows (CLIENT, SUPPLIER, PRIME,
 * MSP) and the Kind (CONSULTANT_CORP and UNCLASSIFIED included) stay in
 * the database and every gate keeps reading them. A customer's type is an
 * additive column on the CLIENT row, null until a person picks, and is
 * never inferred as End Client.
 */

import type { Position } from '@/lib/counterparty'

/** What a customer is to the reader, as a person picks it. */
export type CustomerType = 'END_CLIENT' | 'MSP' | 'PRIME' | 'SI'
export const CUSTOMER_TYPES: readonly CustomerType[] = ['END_CLIENT', 'MSP', 'PRIME', 'SI']

/** One position on the chain, as the Companies page draws it. */
export type ChainPosition = CustomerType | 'CUSTOMER_TYPE_NOT_SET' | 'SUPPLIER'
export const CHAIN_ORDER: readonly ChainPosition[] = ['END_CLIENT', 'MSP', 'PRIME', 'SI', 'CUSTOMER_TYPE_NOT_SET', 'SUPPLIER']

export const CHAIN_WORDS: Record<ChainPosition, string> = {
  END_CLIENT: 'End Client',
  MSP: 'MSP',
  PRIME: 'Prime Vendor',
  SI: 'SI (project integrator)',
  CUSTOMER_TYPE_NOT_SET: 'Customer, type not set',
  SUPPLIER: 'Supplier',
}

/** Whether a chain position sits above the reader. */
export const isCustomerSide = (p: ChainPosition): boolean => p !== 'SUPPLIER'

/** A customer type read strictly from what a client sent; null for anything else. */
export function readCustomerType(x: unknown): CustomerType | null {
  return typeof x === 'string' && (CUSTOMER_TYPES as readonly string[]).includes(x) ? (x as CustomerType) : null
}

/**
 * The type a customer carries over from the company's old Kind, where
 * nobody has picked one: MSP stays MSP, GSI reads SI. Anything else is
 * not set. Never End Client: nothing is inferred from silence.
 */
export function carriedCustomerType(kind: string | null | undefined): CustomerType | null {
  if (kind === 'MSP') return 'MSP'
  if (kind === 'GSI') return 'SI'
  return null
}

/**
 * The chain positions a company holds with the reader, in one order.
 *
 * `positions` is what the register already says (`positionsOf`): the
 * CLIENT row reads as its picked type, else the type carried from the
 * Kind, else "Customer, type not set"; a PRIME row is Prime Vendor; an
 * MSP row is MSP; a SUPPLIER row is Supplier. A "type not set" is left
 * out where another row already says what kind of customer it is.
 */
export function chainPositionsOf(input: {
  positions: readonly Position[]
  /** The picked type on the reader's CLIENT row, if any. */
  customerType: string | null | undefined
  /** The company's Kind, read only for the carry-over. */
  kind: string | null | undefined
}): ChainPosition[] {
  const held = new Set<ChainPosition>()
  if (input.positions.includes('PRIME')) held.add('PRIME')
  if (input.positions.includes('MSP')) held.add('MSP')
  if (input.positions.includes('SUPPLIER')) held.add('SUPPLIER')
  if (input.positions.includes('CUSTOMER')) {
    const t = readCustomerType(input.customerType) ?? carriedCustomerType(input.kind)
    if (t) held.add(t)
    else if (!input.positions.includes('PRIME') && !input.positions.includes('MSP')) held.add('CUSTOMER_TYPE_NOT_SET')
  }
  return CHAIN_ORDER.filter((p) => held.has(p))
}

/** What the tiles over the list count: companies once each, and positions apart. */
export interface ChainCounts {
  /** Every company on the list, each counted once. */
  companies: number
  /** Every position held, so a company with two positions counts twice. */
  positions: number
  /** Companies holding each position. */
  by: Record<ChainPosition, number>
  /** Companies holding more than one position. */
  holdingSeveral: number
}

export function chainCounts(rows: readonly { chain: readonly ChainPosition[] }[]): ChainCounts {
  const by = Object.fromEntries(CHAIN_ORDER.map((p) => [p, 0])) as Record<ChainPosition, number>
  let positions = 0
  let holdingSeveral = 0
  for (const r of rows) {
    const mine = new Set(r.chain)
    for (const p of mine) by[p]++
    positions += mine.size
    if (mine.size > 1) holdingSeveral++
  }
  return { companies: rows.length, positions, by, holdingSeveral }
}

/** What each of the two counts counts, said under it. */
export const COMPANIES_COUNT_SAYS = 'each company counted once'
export const POSITIONS_COUNT_SAYS = 'a company with two positions counts twice'

// ── Firm class: "End client only" ─────────────────────────────────────

export type FirmClass = 'END_CLIENT_ONLY'
export const FIRM_CLASS_WORDS: Record<FirmClass, string> = { END_CLIENT_ONLY: 'End client only' }

export function readFirmClass(x: unknown): FirmClass | null {
  return x === 'END_CLIENT_ONLY' ? 'END_CLIENT_ONLY' : null
}

/**
 * Whether the Supplier direction is refused for a party, and the one
 * sentence that says so. Null where it is allowed.
 */
export function supplierDirectionRefused(firmClass: string | null | undefined, name: string): string | null {
  return readFirmClass(firmClass)
    ? `${name} is marked End client only on your record, so it cannot be your supplier. Your Owner can change that on its page.`
    : null
}

/** Only the tenant's Owner sets or clears a party's firm class. */
export function maySetFirmClass(ask: { isOwner: boolean; companyName: string }): { ok: true } | { ok: false; says: string } {
  return ask.isOwner
    ? { ok: true }
    : { ok: false, says: `Only an Owner of ${ask.companyName} marks a company End client only. Ask your Owner.` }
}

// ── Objective and gaps ────────────────────────────────────────────────

export const OBJECTIVE_MAX = 2000
export const GAP_MAX = 500

/** A typed line, trimmed; null where empty or too long. */
export function typedLine(x: unknown, max: number): string | null {
  if (typeof x !== 'string') return null
  const t = x.trim()
  return t.length > 0 && t.length <= max ? t : null
}
