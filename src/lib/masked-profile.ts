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
 * The people of `personIds` who said yes to `viewerCompanyId`: a hop to it
 * she approved (still live, or used), or a submission of her it received.
 * Everybody else it reads masked.
 */
export async function saidYesTo(viewerCompanyId: string, personIds: string[], now: Date = new Date()): Promise<Set<string>> {
  const ids = [...new Set(personIds)]
  if (ids.length === 0) return new Set()
  const [hops, sent] = await Promise.all([
    prisma.hopApproval.findMany({
      where: {
        personId: { in: ids },
        toCompanyId: viewerCompanyId,
        state: 'APPROVED',
        OR: [{ usedAt: { not: null } }, { expiresAt: { gt: now } }],
      },
      select: { personId: true },
    }),
    prisma.submission.findMany({
      where: { personId: { in: ids }, toCompanyId: viewerCompanyId },
      select: { personId: true, nonSolicitRequired: true, nonSolicitAcceptedAt: true },
    }),
  ])
  // A hop across layers stays masked to the firm it went to until that
  // firm accepts the non-solicit (decision 215, release 2): her yes lets
  // her be sent, the accept lets her be seen.
  const seen = new Set(sent.filter((s) => !s.nonSolicitRequired || s.nonSolicitAcceptedAt).map((s) => s.personId))
  const waitsOnAccept = new Set(sent.filter((s) => !seen.has(s.personId)).map((s) => s.personId))
  for (const h of hops) if (!waitsOnAccept.has(h.personId)) seen.add(h.personId)
  return seen
}
