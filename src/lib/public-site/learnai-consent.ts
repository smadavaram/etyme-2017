import { prisma } from '@/lib/db'

/**
 * A signed-in Etyme user moving into LearnAI (Sharath, 2026-12-07: "If user
 * is logged into etyme -> transition them to learnAI with permission").
 * The session carries over (decision 137, no second sign-in); her yes is
 * asked once, on a card, and written once on the record as an event. A
 * second visit finds the yes and goes straight in. "Not now" writes nothing.
 */
export const CONSENT_EVENT = 'learnai.consent_given' as const

export { CONSENT_WORDS } from './learnai-consent-words'

/** Where a yes may lead: a course on the course site, or back to the directory. Anything else goes to the directory. */
export function safeNext(next: unknown, slug: string): string {
  const s = typeof next === 'string' ? next : ''
  return s === '/learnai' || /^\/learn\/[a-z0-9-]+(\/[a-z0-9-]+)*$/.test(s) && s.startsWith(`/learn/${slug}/`) ? s : '/learnai'
}

export async function hasLearnConsent(personId: string): Promise<boolean> {
  return !!(await prisma.event.findFirst({ where: { type: CONSENT_EVENT, subjectType: 'Person', subjectId: personId }, select: { id: true } }))
}

/** Writes her yes once. A second yes finds the first and writes nothing. */
export async function recordLearnConsent(a: { personId: string; companyId: string | null; course: string }): Promise<{ written: boolean }> {
  if (await hasLearnConsent(a.personId)) return { written: false }
  await prisma.event.create({
    data: { type: CONSENT_EVENT, companyId: a.companyId, subjectType: 'Person', subjectId: a.personId, actorPersonId: a.personId, actorKind: 'PERSON', payload: { course: a.course, at: new Date().toISOString() } },
  })
  return { written: true }
}
