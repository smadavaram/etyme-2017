import { certificationStanding, statusWord } from '@/lib/training'

/**
 * One person's training as her firm reads it on her profile (Pax,
 * 2026-12-12: "completions and certificates live on the person's record").
 * Pure: the route reads the rows, this file shapes them.
 *
 * What a firm reads:
 * - its own rows: what it assigned, the tracks and courses she takes on its
 *   learning site, the paths it made for her, the certificates its assessor
 *   or trainer issued;
 * - and, from anywhere else, only a finished track she chose to show (her
 *   own yes on a credential, `LearnCredential.shownAt`, not taken back).
 *   Another firm's unfinished work, scores or assignments never reach here.
 */

export type TrainingState = 'ASSIGNED' | 'IN_PROGRESS' | 'FINISHED' | 'WAITING' | 'DROPPED'

export interface TrainingRow {
  kind: 'ASSIGNMENT' | 'COURSE' | 'PATH' | 'CERTIFICATE' | 'SHOWN'
  title: string
  state: TrainingState
  /** The badge's words. */
  badge: string
  /** The one date that matters for the row, ISO day. */
  on: string | null
  /** Who it came from: this firm, or the firm whose site she finished it on. */
  from: string
  /** Where a staff seat opens it, or null. */
  href: string | null
}

export interface RecordInput {
  firmName: string
  firmSlug: string
  assignments: { title: string; href: string; assignedOn: string; completedOn: string | null }[]
  enrollments: { courseTitle: string; trackKey: string | null; status: string; enrolledAt: Date; completedAt: Date | null }[]
  paths: { state: string; sourceLabel: string | null; trackTitle: string | null; createdAt: Date; completedAt: Date | null; dueOn: Date | null }[]
  certifications: { title: string; issuedAt: Date; expiresAt: Date | null }[]
  /** Finished tracks she showed, at any firm. */
  shown: { title: string; firmName: string; firmSlug: string; completedAt: Date | null; code: string }[]
}

export interface PersonTraining {
  rows: TrainingRow[]
  counts: { assigned: number; inProgress: number; finished: number; certificates: number }
  /** The heading's one line: "Training · 1 assigned · 2 finished · 1 certificate". */
  heading: string
}

const iso = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : null)

const BADGE: Record<TrainingState, string> = {
  ASSIGNED: 'Assigned', IN_PROGRESS: 'In progress', FINISHED: 'Finished', WAITING: 'Waiting for the mentor', DROPPED: 'Dropped',
}

function enrollmentState(status: string): TrainingState {
  if (status === 'COMPLETED') return 'FINISHED'
  if (status === 'DROPPED') return 'DROPPED'
  if (status === 'IN_PROGRESS') return 'IN_PROGRESS'
  return 'ASSIGNED'
}

function pathState(state: string): TrainingState {
  if (state === 'COMPLETE') return 'FINISHED'
  if (state === 'PROPOSED') return 'WAITING'
  if (state === 'ACTIVE') return 'IN_PROGRESS'
  return 'ASSIGNED'
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** Pure. Open work first, then finished, newest first within each. */
export function personTraining(i: RecordInput, now: Date): PersonTraining {
  const rows: TrainingRow[] = []
  const site = `/learn/${i.firmSlug}`
  for (const a of i.assignments) {
    const state: TrainingState = a.completedOn ? 'FINISHED' : 'ASSIGNED'
    rows.push({ kind: 'ASSIGNMENT', title: a.title, state, badge: BADGE[state], on: a.completedOn ?? a.assignedOn, from: i.firmName, href: `${site}/${a.href}` })
  }
  for (const e of i.enrollments) {
    const state = enrollmentState(e.status)
    rows.push({ kind: 'COURSE', title: e.courseTitle, state, badge: state === 'ASSIGNED' ? statusWord('ENROLLED') : BADGE[state], on: iso(e.completedAt ?? e.enrolledAt), from: i.firmName, href: e.trackKey ? `${site}/${e.trackKey}` : null })
  }
  for (const p of i.paths) {
    const state = pathState(p.state)
    rows.push({ kind: 'PATH', title: p.sourceLabel ?? `Path: ${p.trackTitle ?? 'a track'}`, state, badge: BADGE[state], on: iso(p.completedAt ?? p.dueOn ?? p.createdAt), from: i.firmName, href: null })
  }
  for (const c of i.certifications) {
    const standing = certificationStanding(c.expiresAt, now)
    rows.push({ kind: 'CERTIFICATE', title: c.title, state: 'FINISHED', badge: standing === 'EXPIRED' ? 'Certified, lapsed' : 'Certified', on: iso(c.issuedAt), from: i.firmName, href: null })
  }
  // A track she finished here and showed is already a COURSE row; only another firm's adds a row.
  for (const s of i.shown) {
    if (s.firmSlug === i.firmSlug) continue
    rows.push({ kind: 'SHOWN', title: s.title, state: 'FINISHED', badge: 'Finished', on: iso(s.completedAt), from: s.firmName, href: `/learn/${s.firmSlug}/credential/${s.code}` })
  }
  const open = (s: TrainingState) => s !== 'FINISHED' && s !== 'DROPPED'
  rows.sort((a, b) => Number(open(b.state)) - Number(open(a.state)) || (b.on ?? '').localeCompare(a.on ?? ''))
  const counts = {
    assigned: rows.filter((r) => r.state === 'ASSIGNED' || r.state === 'WAITING').length,
    inProgress: rows.filter((r) => r.state === 'IN_PROGRESS').length,
    finished: rows.filter((r) => r.state === 'FINISHED' && r.kind !== 'CERTIFICATE').length,
    certificates: rows.filter((r) => r.kind === 'CERTIFICATE').length,
  }
  const parts = [
    counts.assigned ? `${counts.assigned} assigned` : null,
    counts.inProgress ? `${counts.inProgress} in progress` : null,
    counts.finished ? `${counts.finished} finished` : null,
    counts.certificates ? plural(counts.certificates, 'certificate', 'certificates') : null,
  ].filter(Boolean)
  return { rows, counts, heading: parts.length ? `Training · ${parts.join(' · ')}` : 'Training · nothing yet' }
}
