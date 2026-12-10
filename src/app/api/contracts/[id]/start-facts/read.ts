/**
 * Decision 207: what `POST /api/contracts/:id/start-facts` reads, checked,
 * with a sentence for every refusal. Pure. Kept beside the route because a
 * route file may export only its handlers.
 */

export type StartFactRead =
  | { ok: true; kind: 'I9_SECTIONS'; section1On: Date; section2On: Date | null }
  | { ok: true; kind: 'BGC_DECISION'; decision: 'PROCEED' | 'DECLINE' }
  | { ok: true; kind: 'EXPERIENCE'; verifiedYears: number; claimedYears: number | null }
  | { ok: false; field: string; says: string }

const day = (v: unknown): Date | null => {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null
  const d = new Date(`${v}T00:00:00Z`)
  return Number.isNaN(d.getTime()) ? null : d
}
const years = (v: unknown): number | null => (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 60 ? v : null)

export function readStartFact(body: Record<string, unknown>, today: Date): StartFactRead {
  const todayN = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())
  switch (body.kind) {
    case 'I9_SECTIONS': {
      const s1 = day(body.section1On)
      if (!s1) return { ok: false, field: 'section1On', says: 'Say the day Section 1 of the I-9 was completed.' }
      if (s1.getTime() > todayN) return { ok: false, field: 'section1On', says: 'Section 1 cannot be completed on a day that has not happened yet.' }
      if (body.section2On == null || body.section2On === '') return { ok: true, kind: 'I9_SECTIONS', section1On: s1, section2On: null }
      const s2 = day(body.section2On)
      if (!s2) return { ok: false, field: 'section2On', says: 'Say the day Section 2 was completed, or leave it empty.' }
      if (s2.getTime() > todayN) return { ok: false, field: 'section2On', says: 'Section 2 cannot be completed on a day that has not happened yet.' }
      if (s2 < s1) return { ok: false, field: 'section2On', says: 'Section 2 is completed on or after Section 1.' }
      return { ok: true, kind: 'I9_SECTIONS', section1On: s1, section2On: s2 }
    }
    case 'BGC_DECISION': {
      if (body.decision !== 'PROCEED' && body.decision !== 'DECLINE') return { ok: false, field: 'decision', says: 'Choose whether to go ahead on the background check result.' }
      return { ok: true, kind: 'BGC_DECISION', decision: body.decision }
    }
    case 'EXPERIENCE': {
      const v = years(body.verifiedYears)
      if (v === null) return { ok: false, field: 'verifiedYears', says: 'Say the years of experience verified, as a whole number.' }
      if (body.claimedYears == null) return { ok: true, kind: 'EXPERIENCE', verifiedYears: v, claimedYears: null }
      const c = years(body.claimedYears)
      if (c === null) return { ok: false, field: 'claimedYears', says: 'Say the years she claims as a whole number, or leave it empty.' }
      return { ok: true, kind: 'EXPERIENCE', verifiedYears: v, claimedYears: c }
    }
    default:
      return { ok: false, field: 'kind', says: 'Say what you are recording: the I-9 sections, HR’s decision on the background check, or verified experience.' }
  }
}
