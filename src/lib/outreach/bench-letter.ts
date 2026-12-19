/**
 * The "Who is available" letter from the Bench (D-005), on the record.
 *
 * Today's bench is read through the one bench reader (`benchAt`), so the
 * letter, the Bench tile, Today and Ask Etyme count the same people and
 * internal staff are never in it (D-004). The batch is then the ordinary
 * outreach batch (`previewBatch`, `createBatch`): one task, one card, one
 * yes, record 116 on every letter, two follow-ups, nothing sent while the
 * Outreach plugin is off, and the send-time membership check (D-009).
 * The rules are in `bench-letter-rules`.
 */

import { prisma } from '@/lib/db'
import { benchAt } from '@/app/api/today/reads'
import { draftOffer } from './offer-rules'
import { audienceOf, createBatch, previewBatch, type Refusal } from './batch'
import { pluginOn } from '@/lib/plugins'
import { letterProof, shownTraining } from '@/lib/training/shown-completions'
import { benchAudienceRefusal, benchLines, benchWordsRefusal, emptyBenchSays, personInAudience, type BenchPerson } from './bench-letter-rules'
import type { Audience } from './audience-rules'

const refuse = (says: string, field?: string, status = 422): Refusal => ({ ok: false, status, says, ...(field ? { field } : {}) })

/** Today's bench as the letter may read it: skills, and whether each person said yes to being shown to partners. */
export async function benchPeople(companyId: string, now: Date): Promise<BenchPerson[]> {
  const bench = await benchAt(companyId, now)
  if (bench.length === 0) return []
  const ids = bench.map((b) => b.personId)
  const [profiles, listings] = await Promise.all([
    prisma.consultantProfile.findMany({ where: { personId: { in: ids } }, select: { personId: true, skills: true } }),
    prisma.benchListing.findMany({
      where: { companyId, revokedAt: null, state: 'GRANTED', tier: 'MARKETING', consultant: { personId: { in: ids } } },
      select: { consultant: { select: { personId: true } } },
    }),
  ])
  const skills = new Map(profiles.map((p) => [p.personId, p.skills]))
  const shown = new Set(listings.map((l) => l.consultant.personId))
  // Her shown completions and this firm's current certificates, only for people shown to partners and only while Training is on.
  const trained = shown.size && (await pluginOn(companyId, 'TRAIN_TO_BENCH')) ? await shownTraining(companyId, [...shown], now) : new Map()
  return bench.map((b) => ({ personId: b.personId, name: b.name, skills: skills.get(b.personId) ?? [], shown: shown.has(b.personId), proof: shown.has(b.personId) ? letterProof(trained.get(b.personId)) : [] }))
}

/** The letter drafted from today's bench: lines, subject and body, and how many people it could and could not name. */
export async function benchDraft(companyId: string, now: Date = new Date()) {
  const firm = await prisma.company.findUniqueOrThrow({ where: { id: companyId }, select: { name: true } })
  const people = await benchPeople(companyId, now)
  const { lines, shown, kept } = benchLines(people, now)
  const empty = emptyBenchSays(people.length, kept)
  const drafted = lines.length ? draftOffer(firm.name, 'HOT_LIST', { lines }) : null
  return {
    people, lines, onBench: people.length, shown, kept, says: empty,
    subject: drafted?.ok ? drafted.subject : null, body: drafted?.ok ? drafted.body : null,
  }
}

/** The ask as the ordinary batch reads it, built from today's bench; or the refusal. Lines typed by the caller are never read. */
async function benchAsk(companyId: string, raw: unknown, now: Date): Promise<Refusal | { ok: true; ask: Record<string, unknown>; benchIds: Set<string> }> {
  const no = benchAudienceRefusal(raw)
  if (no) return refuse(no.says, no.field)
  const b = raw as Record<string, unknown>
  const d = await benchDraft(companyId, now)
  if (d.says || !d.subject || !d.body) return refuse(d.says ?? 'Nobody on your bench today has skills recorded to write about.', 'bench')
  const subject = typeof b.subject === 'string' && b.subject.trim() ? b.subject.trim() : d.subject
  const body = typeof b.body === 'string' && b.body.trim() ? b.body.trim() : d.body
  const names = d.people.map((p) => p.name)
  const s = benchWordsRefusal(subject, names)
  if (s) return refuse(s, 'subject')
  const t = benchWordsRefusal(body, names)
  if (t) return refuse(t, 'body')
  const contactKind = typeof b.contactKind === 'string' && b.contactKind.trim() ? b.contactKind.trim() : null
  return { ok: true, ask: { audience: b.audience, contactKind, offerKind: 'HOT_LIST', offer: { lines: d.lines }, subject, body }, benchIds: new Set(d.people.map((p) => p.personId)) }
}

/** The preview: today's bench drafted as a letter, who gets it and who is held. Writes nothing. */
export async function previewBenchBatch(companyId: string, raw: unknown, now: Date = new Date()) {
  const asked = await benchAsk(companyId, raw, now)
  if (!asked.ok) return asked
  const out = await previewBatch(companyId, asked.ask, now)
  if (!out.ok) return out
  const d = await benchDraft(companyId, now)
  return { ok: true as const, data: { ...out.data, bench: { onBench: d.onBench, shown: d.shown, kept: d.kept } } }
}

/** Raise the batch from today's bench: firms only, one task and one card for the one yes. */
export async function createBenchBatch(seat: { companyId: string; personId: string }, raw: unknown, now: Date = new Date()) {
  const asked = await benchAsk(seat.companyId, raw, now)
  if (!asked.ok) return asked
  // The audience builder's own answer is checked: a person is never a recipient of this letter.
  const { to } = await audienceOf(seat.companyId, asked.ask.audience as Audience, asked.ask.contactKind as string | null, now)
  const person = personInAudience(to, asked.benchIds)
  if (person) return refuse(person, 'audience')
  return createBatch(seat, asked.ask, now)
}
