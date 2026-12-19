/**
 * Her profile stays masked until her yes (decision 215, release 2).
 *
 * A firm she is not at reads her through another firm: a supplier's or a
 * trading partner's bench, a match on its job, or a listing a partner
 * shared to it. Until she approves a hop to that firm (`HopApproval`), or
 * has already been sent to it, that firm reads a masked profile: her
 * title, skills and when she is free, and the firm she comes through. Not
 * her name, her place, her work authorization, her public page or a way
 * to reach her.
 *
 * Her own firm, a firm she works at and a firm she said yes to read her
 * as before. The one reader of "said yes" is `saidYesTo`.
 */

import { prisma } from '@/lib/db'

/** What a masked profile is called where a name would stand. Pure. */
export function maskedName(firmName: string): string {
  return `A consultant at ${firmName}`
}

export interface Profile {
  name: string
  headline: string | null
  skills: string[]
  location: string | null
  workAuth: string | null
}

/**
 * The masked profile: title, skills, and the firm she comes through. Pure.
 *
 * The title is dropped where it carries her name, as a headline she wrote
 * herself often does.
 */
export function maskedProfile(p: Profile, firmName: string): Profile {
  return {
    name: maskedName(firmName),
    headline: titleWithoutName(p.headline, p.name),
    skills: p.skills,
    location: null,
    workAuth: null,
  }
}

/** Her title, or null where it says her name. Pure. */
export function titleWithoutName(headline: string | null, name: string): string | null {
  const h = headline?.trim()
  if (!h) return null
  const parts = name.toLowerCase().split(/\s+/).filter((w) => w.length > 1)
  const lower = h.toLowerCase()
  if (parts.some((w) => new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(lower))) return null
  return h
}

/**
 * A sentence about her with her name taken out: the whole name first, then
 * each part of it, as whole words, each put as `mask`. For the scorer's own
 * sentences, which a buyer reads before she has said yes (decision 215).
 * Pure.
 */
export function sentenceWithoutName(text: string, name: string, mask: string): string {
  const esc = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  // A placeholder first, so a firm name that shares a word with hers is never cut.
  const hold = '\u0000'
  let out = text
  const whole = name.trim()
  if (whole) out = out.replace(new RegExp(`\\b${esc(whole)}\\b`, 'gi'), hold)
  for (const w of whole.split(/\s+/).filter((x) => x.length > 1)) {
    out = out.replace(new RegExp(`\\b${esc(w)}\\b`, 'gi'), hold)
  }
  return out.split(hold).join(mask)
}

/** Every sentence inside a value (a string, a list, an object) with her name taken out. Pure. */
export function withoutName<T>(value: T, name: string, mask: string): T {
  if (typeof value === 'string') return sentenceWithoutName(value, name, mask) as T
  if (Array.isArray(value)) return value.map((v) => withoutName(v, name, mask)) as T
  if (value && typeof value === 'object' && !(value instanceof Date)) {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, withoutName(v, name, mask)])) as T
  }
  return value
}

/** The hop statuses that end a chain's run. Placed is not one: she works there. */
export const CHAIN_ENDED = ['REJECTED', 'WITHDRAWN', 'NOT_SELECTED'] as const

export interface ChainHop {
  id: string
  status: string
  parentSubmissionId: string | null
}

/**
 * Whether the reveal on hop `id` still stands (the owner's ruling for the
 * six-piece build, 2026-12-13: a reveal lasts for the life of that
 * submission chain, then closes). It stands while this hop and every hop
 * before it are still running, and, where it went on, while some hop after
 * it is. Pure.
 */
export function revealStands(id: string, byId: Map<string, ChainHop>, childrenOf: Map<string, string[]>): boolean {
  const ended = (h: ChainHop | undefined) => !!h && (CHAIN_ENDED as readonly string[]).includes(h.status)
  const seen = new Set<string>()
  let up = byId.get(id)?.parentSubmissionId ?? null
  while (up && !seen.has(up)) {
    seen.add(up)
    const h = byId.get(up)
    if (ended(h)) return false
    up = h?.parentSubmissionId ?? null
  }
  const runs = (x: string): boolean => {
    if (seen.has(`down:${x}`)) return false
    seen.add(`down:${x}`)
    if (ended(byId.get(x))) return false
    const kids = childrenOf.get(x) ?? []
    return kids.length === 0 || kids.some(runs)
  }
  return runs(id)
}

type ChainDb = { submission: { findMany(args: unknown): Promise<unknown> } }

/** Of `ids`, the hops whose chain is still running (`revealStands`). */
export async function chainsOpen(ids: string[], db: ChainDb = prisma): Promise<Set<string>> {
  const want = [...new Set(ids)]
  if (want.length === 0) return new Set()
  const sel = { id: true, status: true, parentSubmissionId: true }
  const byId = new Map<string, ChainHop>()
  const add = (rows: unknown) => { for (const r of rows as ChainHop[]) byId.set(r.id, r) }
  add(await db.submission.findMany({ where: { id: { in: want } }, select: sel }))
  // Up to the first hop, then down to the last. Chains are a handful of
  // layers; twelve rounds is a guard, not a limit anybody reaches.
  for (let i = 0; i < 12; i++) {
    const missing = [...byId.values()].map((h) => h.parentSubmissionId).filter((p): p is string => !!p && !byId.has(p))
    if (missing.length === 0) break
    add(await db.submission.findMany({ where: { id: { in: missing } }, select: sel }))
  }
  const childrenOf = new Map<string, string[]>()
  let frontier = [...want]
  const asked = new Set<string>()
  for (let i = 0; i < 12 && frontier.length; i++) {
    frontier.forEach((f) => asked.add(f))
    const kids = (await db.submission.findMany({ where: { parentSubmissionId: { in: frontier } }, select: sel })) as ChainHop[]
    for (const k of kids) {
      byId.set(k.id, k)
      childrenOf.set(k.parentSubmissionId!, [...(childrenOf.get(k.parentSubmissionId!) ?? []), k.id])
    }
    frontier = kids.map((k) => k.id).filter((k) => !asked.has(k))
  }
  return new Set(want.filter((id) => byId.has(id) && revealStands(id, byId, childrenOf)))
}

/**
 * The people of `personIds` who said yes to `viewerCompanyId`: a hop to it
 * she approved that has not gone yet and has not run out, or a submission
 * of her it received. A hop across layers (one with a non-solicit) reveals
 * her only once that firm accepted the non-solicit, and only while that
 * submission chain runs: when it ends, she reads masked again. Her yes is
 * the only thing that opens it; the firm cannot. Everybody else it reads
 * masked.
 */
export async function saidYesTo(viewerCompanyId: string, personIds: string[], now: Date = new Date()): Promise<Set<string>> {
  const ids = [...new Set(personIds)]
  if (ids.length === 0) return new Set()
  const [hops, sent] = await Promise.all([
    prisma.hopApproval.findMany({
      where: { personId: { in: ids }, toCompanyId: viewerCompanyId, state: 'APPROVED', usedAt: null, expiresAt: { gt: now } },
      select: { personId: true },
    }),
    prisma.submission.findMany({
      where: { personId: { in: ids }, toCompanyId: viewerCompanyId },
      select: { id: true, personId: true, nonSolicitRequired: true, nonSolicitAcceptedAt: true },
    }),
  ])
  const layered = sent.filter((s) => s.nonSolicitRequired && s.nonSolicitAcceptedAt)
  const open = await chainsOpen(layered.map((s) => s.id))
  const seen = new Set([
    ...sent.filter((s) => !s.nonSolicitRequired).map((s) => s.personId),
    ...layered.filter((s) => open.has(s.id)).map((s) => s.personId),
  ])
  // A hop across business layers stays masked to the firm it went to until
  // that firm accepts the non-solicit (decision 215, release 2): her yes
  // lets her be sent, the accept lets her be seen.
  const waitsOnAccept = new Set(sent.filter((s) => s.nonSolicitRequired && !s.nonSolicitAcceptedAt && !seen.has(s.personId)).map((s) => s.personId))
  for (const h of hops) if (!waitsOnAccept.has(h.personId)) seen.add(h.personId)
  return seen
}
