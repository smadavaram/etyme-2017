/**
 * Decision 211, addition 2: one reader decides whether a résumé may be read
 * by a model, and what a supplier's onboarding request does. Pure rules; the
 * route calls the model gateway only on READ, and writes nothing until a
 * person confirms the reading on a card.
 */
import { laneCRefusal } from '@/lib/model-gateway/lane-c'
import { laneOf, type Lane, type TaskKind } from '@/lib/model-gateway/twin'

export const RESUME_READING_TASK: TaskKind = 'EXTRACTION'

export type ResumeReadingVerdict =
  | { kind: 'ASK_HER'; says: string }
  | { kind: 'SWITCH_OFF'; says: string }
  | { kind: 'WAITING'; says: string }
  | { kind: 'LANE_C'; says: string }
  | { kind: 'READ'; lane: Lane; confirmOnCard: true; says: string }

export function mayReadResume(i: {
  herYes: boolean
  companyModelOn: boolean
  modelSetUp: boolean
  documentType: string
  text: string
}): ResumeReadingVerdict {
  if (!i.herYes) return { kind: 'ASK_HER', says: 'Her résumé is read only after she says yes.' }
  if (!i.companyModelOn) return { kind: 'SWITCH_OFF', says: 'The AI model is off for this company. Fill the profile by hand.' }
  const lc = laneCRefusal({ documentType: i.documentType, texts: [i.text] })
  if (lc.refused) return { kind: 'LANE_C', says: lc.says }
  if (!i.modelSetUp) return { kind: 'WAITING', says: 'Reading is waiting for the AI model to be set up. The profile can be filled by hand.' }
  return { kind: 'READ', lane: laneOf(RESUME_READING_TASK), confirmOnCard: true, says: 'Check what was read, then save it to her profile.' }
}

export function onboardingRequest(i: { mailLeaves: boolean }): { startFlow: true; sendInvitation: boolean; says: string } {
  return i.mailLeaves
    ? { startFlow: true, sendInvitation: true, says: 'Onboarding started. Her invitation is on its way.' }
    : { startFlow: true, sendInvitation: false, says: 'Onboarding started. Email is not set up, so copy her invitation from the record.' }
}

/** The fields a reading may propose. Each is written only after a person ticks it on the card. */
export const READ_FIELDS = ['headline', 'location', 'skills'] as const
export type ReadField = (typeof READ_FIELDS)[number]
export type ReadProposal = { headline?: string; location?: string; skills?: string[] }

export const READ_FIELD_LABELS: Record<ReadField, string> = { headline: 'Title', location: 'Location', skills: 'Skills' }

export const RESUME_READ_SYSTEM =
  'You read a résumé into profile fields. Answer with one JSON object only: ' +
  '{"headline": string, "location": string, "skills": string[]}. Use only words in the résumé. ' +
  'Leave a field out when the résumé does not say it.'

/** The model's answer, kept only where it is the shape asked for. Anything else proposes nothing. */
export function parseReading(text: string): ReadProposal {
  const m = text.match(/\{[\s\S]*\}/)
  if (!m) return {}
  let raw: Record<string, unknown>
  try { raw = JSON.parse(m[0]) } catch { return {} }
  const out: ReadProposal = {}
  if (typeof raw.headline === 'string' && raw.headline.trim()) out.headline = raw.headline.trim().slice(0, 200)
  if (typeof raw.location === 'string' && raw.location.trim()) out.location = raw.location.trim().slice(0, 200)
  if (Array.isArray(raw.skills)) {
    const skills = [...new Set(raw.skills.filter((s): s is string => typeof s === 'string').map((s) => s.trim()).filter(Boolean))].slice(0, 40)
    if (skills.length) out.skills = skills
  }
  return out
}

/** What a person confirmed on the card: only the ticked fields, only in the proposal's shape. */
export function confirmedBody(body: unknown): { ok: true; data: ReadProposal } | { ok: false; says: string } {
  if (!body || typeof body !== 'object') return { ok: false, says: 'Tick at least one line to save it to her profile.' }
  const parsed = parseReading(JSON.stringify((body as { confirmed?: unknown }).confirmed ?? {}))
  if (Object.keys(parsed).length === 0) return { ok: false, says: 'Tick at least one line to save it to her profile.' }
  return { ok: true, data: parsed }
}

/** The card's badge, per answer of the reading route. */
export const READING_BADGE: Record<string, string> = {
  READ: 'Read, check it',
  WAITING: 'Reading is waiting',
  ASK_HER: 'Waiting for her yes',
  SWITCH_OFF: 'AI is off',
  LANE_C: 'Not sent',
  NO_TEXT: 'Not read',
  FAILED: 'Not read',
}
