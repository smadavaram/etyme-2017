/**
 * The "Who is available" letter raised from the Bench (D-005, ruling of
 * 2026-12-01). Pure.
 *
 * The letter is built from today's bench, read through the one bench
 * reader (`benchAt`), which already leaves internal staff out (D-004). It
 * goes to firms only: the companies on the firm's own register and the
 * contacts the firm recorded at them, through the same batch as every
 * other selling letter (one yes, record 116, two follow-ups, the Outreach
 * switch, the send-time membership check). A person is never in its
 * audience. The letter carries skills and availability only: never a
 * name, a rate or an address, as the public bench rule says.
 */

import { AUDIENCES, type Audience } from './audience-rules'
import { hotListWordsRefusal, suggestHotList } from './offer-rules'

/** The one sentence that refuses a person in a bench letter's audience. */
export const FIRMS_ONLY_SAYS =
  'A letter about your bench goes to firms only: the companies you trade with and the contacts you recorded there. A candidate or a worker is never sent it.'

/** Fields that would name a person as a recipient. Any of them in the ask is refused. */
const PERSON_FIELDS = ['personId', 'personIds', 'people', 'candidateIds', 'consultantIds', 'workerIds', 'candidates', 'to'] as const

/** Why this ask cannot reach the audience builder, with the field; null where it may. Pure. */
export function benchAudienceRefusal(raw: unknown): { field: string; says: string } | null {
  const b = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  for (const f of PERSON_FIELDS) if (b[f] !== undefined) return { field: f, says: FIRMS_ONLY_SAYS }
  if (typeof b.audience !== 'string' || !b.audience) return { field: 'audience', says: 'Choose which firms the letter goes to: customers or suppliers, gone quiet or all.' }
  if (!(AUDIENCES as readonly string[]).includes(b.audience)) return { field: 'audience', says: FIRMS_ONLY_SAYS }
  return null
}

/**
 * The audience builder's last word: every recipient is a contact at a
 * company, never a person on the bench, and never a row written the way a
 * candidate's letter is (her person id as both contact and company). Pure.
 */
export function personInAudience(
  to: readonly { contactId: string; atCompanyId: string }[],
  benchPersonIds: ReadonlySet<string>,
): string | null {
  for (const t of to) {
    if (t.contactId === t.atCompanyId || benchPersonIds.has(t.contactId) || benchPersonIds.has(t.atCompanyId)) return FIRMS_ONLY_SAYS
  }
  return null
}

/** A person on today's bench, as the letter may read her: skills, and whether she agreed to be shown to partners. */
export interface BenchPerson {
  personId: string
  name: string
  skills: readonly string[]
  /**
   * She holds a live yes to be shown beyond this firm (a granted listing
   * on the MARKETING tier). Kept to us, or no listing at all, is false.
   */
  shown: boolean
  /**
   * What she holds and shows (Trainings integration piece 4): "certified:
   * title" and "completed: title". No name, no date, no score.
   */
  proof?: readonly string[]
}

/**
 * The letter's lines from today's bench: skills and "available now",
 * grouped where two people read the same, for the people who said yes to
 * being shown only. Everybody on `benchAt` is free today, so availability
 * is "available now". Reads no name and no rate. Pure.
 */
export function benchLines(people: readonly BenchPerson[], today: Date): { lines: { skills: string; availability: string }[]; shown: number; kept: number } {
  const shown = people.filter((p) => p.shown && p.skills.length > 0)
  const iso = today.toISOString().slice(0, 10)
  return {
    lines: suggestHotList(shown.map((p) => ({ skills: p.proof?.length ? [p.skills.slice(0, 3).join(', ') + `; ${p.proof.join('; ')}`] : p.skills, daysUntilFree: 0, freeOn: iso }))),
    shown: shown.length,
    kept: people.length - shown.length,
  }
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * The words a person edits before the yes: no rate, address or phone (the
 * hot list rule), and no name of anybody on today's bench. Pure.
 */
export function benchWordsRefusal(words: string, names: readonly string[]): string | null {
  const plain = hotListWordsRefusal(words)
  if (plain) return plain
  for (const name of names) {
    const parts = [name, ...name.split(/\s+/)].map((s) => s.trim()).filter((s) => s.length >= 3)
    for (const part of parts) {
      if (new RegExp(`(^|[^\\p{L}])${escape(part)}([^\\p{L}]|$)`, 'iu').test(words)) {
        return 'A list of who is available carries skills and availability only. Take the person’s name out.'
      }
    }
  }
  return null
}

/** Why there is nothing to send from today's bench, in a sentence naming the next step; null where there is. Pure. */
export function emptyBenchSays(onBench: number, kept: number): string | null {
  if (onBench === 0) return 'Nobody is on your bench today, so there is nobody to write about.'
  if (kept === onBench) {
    return `${onBench === 1 ? 'The one person' : `All ${onBench} people`} on your bench today ${onBench === 1 ? 'is' : 'are'} kept to your firm. A letter names only people who said yes to being shown to partners.`
  }
  return null
}

export const isFirmAudience = (a: string): a is Audience => (AUDIENCES as readonly string[]).includes(a)
