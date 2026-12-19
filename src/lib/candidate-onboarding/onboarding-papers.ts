import { prisma } from '@/lib/db'

type Db = Pick<typeof prisma, 'onboardingAsk'>

/**
 * The firms whose onboarding she said yes to and that still hold her yes
 * to be on their bench: where a paper she files on her own page goes, so
 * it lands on her record at that firm and not only on her own page
 * (decision 215, release 2: document upload in onboarding fixed). Until
 * 2026-12-13 a paper she filed during onboarding stayed on her own page
 * alone: no line asked for it, so no firm ever saw it.
 *
 * Her yes is the whole basis: an ask she never accepted, or a bench yes
 * she took back, sends nothing.
 */
export async function firmsOnboardingHer(personId: string, db: Db = prisma): Promise<{ id: string; name: string }[]> {
  const asks = await db.onboardingAsk.findMany({
    where: {
      acceptedAt: { not: null },
      consultant: { personId },
    },
    orderBy: { acceptedAt: 'asc' },
    select: {
      companyId: true,
      company: { select: { name: true } },
      consultant: { select: { listings: { select: { companyId: true, state: true, revokedAt: true } } } },
    },
  })
  return asks
    .filter((a) => a.consultant.listings.some((l) => l.companyId === a.companyId && l.state === 'GRANTED' && !l.revokedAt))
    .map((a) => ({ id: a.companyId, name: a.company.name }))
}

/** What the firm's card shows of a paper she sent it: its name, whether anybody looked, and its door. */
export type PaperOnCard = { id: string; name: string; examined: boolean; url: string }

export function paperOnCard(p: { id: string; examinedAt: Date | null; template: { name: string } }): PaperOnCard {
  return { id: p.id, name: p.template.name, examined: !!p.examinedAt, url: `/api/documents/${p.id}/file` }
}
