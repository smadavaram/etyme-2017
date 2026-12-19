import { prisma } from '@/lib/db'
import { pluginOn } from '@/lib/plugins'
import { buildProof, type Proof } from '@/lib/training/proof'
import { shownTraining } from '@/lib/training/shown-completions'

/**
 * The proof for the people on this firm's own bench who came from one of
 * its cohorts, keyed by the listing. Only while the firm has the plugin on
 * (off hides, never deletes), and only this firm's own cohorts and rows:
 * nothing of another firm's reaches here.
 */
export async function proofsForListings(
  companyId: string,
  listings: { listingId: string; personId: string; sourceCohortId: string | null }[],
  now: Date
): Promise<Map<string, Proof>> {
  const out = new Map<string, Proof>()
  if (listings.length === 0 || !(await pluginOn(companyId, 'TRAIN_TO_BENCH'))) return out
  await addShownCompletions(companyId, listings, now, out)
  const sourced = listings.filter((l) => l.sourceCohortId)
  if (sourced.length === 0) return out
  const listingRows = await prisma.benchListing.findMany({
    where: { id: { in: sourced.map((l) => l.listingId) }, companyId },
    select: { id: true, state: true, grantedAt: true, respondedAt: true, revokedAt: true },
  })
  const listingById = new Map(listingRows.map((r) => [r.id, r]))
  const enrollments = await prisma.enrollment.findMany({
    where: {
      OR: sourced.map((l) => ({ personId: l.personId, cohortId: l.sourceCohortId! })),
      course: { companyId },
    },
    select: {
      personId: true, cohortId: true,
      cohort: { select: { name: true } },
      course: { select: { title: true } },
      assessments: { select: { skill: true, score: true, attempt: true, assessedAt: true } },
      certifications: { select: { title: true, issuedAt: true, expiresAt: true } },
      benchAsks: { select: { benchListingId: true, answeredVia: true, askedAt: true }, orderBy: { askedAt: 'desc' } },
    },
  })
  for (const l of sourced) {
    const e = enrollments.find((x) => x.personId === l.personId && x.cohortId === l.sourceCohortId)
    if (!e) continue
    const proof = buildProof(
      {
        cohort: e.cohort ? { name: e.cohort.name, courseTitle: e.course.title } : null,
        assessments: e.assessments,
        certifications: e.certifications,
        // Her consent is the listing's; the ask only says which door she used.
        listing: listingById.get(l.listingId) ?? null,
        ask: e.benchAsks.find((a) => a.benchListingId === l.listingId) ?? null,
      },
      now
    )
    if (proof) out.set(l.listingId, { ...proof, ...(out.get(l.listingId)?.completions ? { completions: out.get(l.listingId)!.completions } : {}) })
  }
  return out
}

/**
 * Finished tracks she shows, on the card of a listing she GRANTED (piece 4,
 * Pax 2026-12-12). Her yes is two-fold: the listing, and the credential.
 */
async function addShownCompletions(companyId: string, listings: { listingId: string; personId: string }[], now: Date, out: Map<string, Proof>) {
  const granted = await prisma.benchListing.findMany({
    where: { id: { in: listings.map((l) => l.listingId) }, companyId, state: 'GRANTED', revokedAt: null },
    select: { id: true, grantedAt: true, respondedAt: true },
  })
  if (granted.length === 0) return
  const byId = new Map(granted.map((g) => [g.id, g]))
  const shown = await shownTraining(companyId, listings.filter((l) => byId.has(l.listingId)).map((l) => l.personId), now)
  for (const l of listings) {
    const g = byId.get(l.listingId)
    const t = shown.get(l.personId)
    if (!g || !t || t.completions.length === 0) continue
    const yes = g.respondedAt ?? g.grantedAt
    out.set(l.listingId, { cohort: null, scores: [], certifications: [], consent: yes ? { yesOn: yes.toISOString().slice(0, 10), method: null } : null, completions: t.completions })
  }
}
