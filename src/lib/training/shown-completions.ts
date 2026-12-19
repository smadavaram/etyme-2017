import { prisma } from '@/lib/db'
import { certificationStanding } from '@/lib/training'
import { trackOf } from './courses/index'

/**
 * What a person's finished training may say about her beyond her profile
 * (Pax, 2026-12-12, Trainings integration piece 4): on her bench card and
 * in the bench availability letter.
 *
 * - A finished track counts only while she shows it: her own yes on its
 *   credential (`LearnCredential.shownAt`), not taken back. From any firm.
 * - A certificate counts where this firm's assessor or trainer issued it
 *   and it has not lapsed (record 120); it travels with her granted listing.
 *
 * Titles and days only: never a score, a cohort or another firm's work she
 * did not show.
 */
export interface Completion { title: string; finished: string | null; from: string }
export interface ShownTraining { completions: Completion[]; certified: string[] }

const iso = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null)

export async function shownTraining(companyId: string, personIds: string[], now: Date): Promise<Map<string, ShownTraining>> {
  const out = new Map<string, ShownTraining>()
  if (personIds.length === 0) return out
  const [creds, certs] = await Promise.all([
    prisma.learnCredential.findMany({
      where: { shownAt: { not: null }, revokedAt: null, enrollment: { personId: { in: personIds }, status: 'COMPLETED' } },
      select: { company: { select: { name: true } }, enrollment: { select: { personId: true, trackKey: true, completedAt: true, course: { select: { title: true } } } } },
    }),
    prisma.certification.findMany({
      where: { enrollment: { personId: { in: personIds }, OR: [{ companyId }, { companyId: null, course: { companyId } }] } },
      select: { title: true, expiresAt: true, enrollment: { select: { personId: true } } },
    }),
  ])
  const get = (id: string) => { let v = out.get(id); if (!v) { v = { completions: [], certified: [] }; out.set(id, v) } return v }
  for (const c of creds) {
    const e = c.enrollment
    const title = (e.trackKey && trackOf(e.trackKey)?.title) || e.course.title
    get(e.personId).completions.push({ title, finished: iso(e.completedAt), from: c.company.name })
  }
  for (const c of certs) {
    if (certificationStanding(c.expiresAt, now) === 'EXPIRED') continue
    const v = get(c.enrollment.personId)
    if (!v.certified.includes(c.title)) v.certified.push(c.title)
  }
  return out
}

/** The few words the availability letter adds to a person's line: what she holds and shows, no name, no date. Pure. */
export function letterProof(t: ShownTraining | undefined): string[] {
  if (!t) return []
  return [...t.certified.map((c) => `certified: ${c}`), ...t.completions.map((c) => `completed: ${c.title}`)]
}
