/**
 * The three doors (Pax, 2026-12-06, decision 170): one template set per
 * party, all on the one record. Pure rules only; the readers are in
 * `./three-doors-db`.
 *
 *   Agency (supplier)   — the six layouts, plus a firm's listed teams.
 *   Vendor portal (client) — its approved suppliers, open jobs, the
 *                         submissions pipeline as counts, supplier standing.
 *   Resume portal (worker) — her own page, each section on or off by her,
 *                         private by default.
 *
 * Nothing here prices anything, ranks a firm by who owns it, or reads a
 * firm below the one a client pays.
 */

/** The sections of a worker's own page she turns on one by one. */
export const RESUME_SECTIONS = ['skills', 'completions', 'placements', 'education', 'certifications'] as const
export type ResumeSection = (typeof RESUME_SECTIONS)[number]

export const RESUME_SECTION_LABEL: Record<ResumeSection, string> = {
  skills: 'Skills',
  completions: 'Courses completed',
  placements: 'Experience',
  education: 'Education',
  certifications: 'Certifications',
}

export type SectionConsent = {
  showSkillsAt: Date | null
  showCompletionsAt: Date | null
  showPlacementsAt: Date | null
  /** Decision 211 addition 3. Optional so a reader written before it reads as not set. */
  showEducationAt?: Date | null
  showCertificationsAt?: Date | null
}

const CONSENT_FIELD: Record<ResumeSection, keyof SectionConsent> = {
  skills: 'showSkillsAt',
  completions: 'showCompletionsAt',
  placements: 'showPlacementsAt',
  education: 'showEducationAt',
  certifications: 'showCertificationsAt',
}

export const consentFieldOf = (s: ResumeSection): keyof SectionConsent => CONSENT_FIELD[s]

/**
 * The day section consent began (decision 170). A page she turned on before
 * it showed every section; that page keeps showing them until she changes
 * any one, so nothing she published disappears without her doing it.
 */
export const SECTION_CONSENT_FROM = new Date('2026-12-06T00:00:00Z')

/**
 * The sections a page had before section consent. Only these are kept for a
 * page turned on before that day: education and certifications came later
 * (decision 211), nobody had published them, so they wait for her own yes.
 */
export const SECTIONS_BEFORE_CONSENT: readonly ResumeSection[] = ['skills', 'completions', 'placements']

/** The sections she said yes to. None is the default: a field she never set is private. */
export function sectionsShown(c: SectionConsent & { pageLiveAt?: Date | null }): ResumeSection[] {
  const set = RESUME_SECTIONS.filter((s) => c[CONSENT_FIELD[s]] instanceof Date)
  const untouched = RESUME_SECTIONS.every((s) => c[CONSENT_FIELD[s]] == null)
  if (untouched && c.pageLiveAt instanceof Date && c.pageLiveAt < SECTION_CONSENT_FROM) return [...SECTIONS_BEFORE_CONSENT]
  return set
}

export function isResumeSection(v: unknown): v is ResumeSection {
  return typeof v === 'string' && (RESUME_SECTIONS as readonly string[]).includes(v)
}

type Graded = { trackKey: string; levelKey: string; status: string; score: number | null; passMark: number }

/**
 * The course tracks a person truly finished: every level's project
 * confirmed by a person with a passing score (decision 168). A completion
 * an agent graded and nobody confirmed, or one stamped before grading
 * existed, is not shown on a page she shares.
 */
export function confirmedTracks(
  enrollments: { trackKey: string | null; completedAt: Date | null }[],
  submissions: Graded[],
  levelsOf: (trackKey: string) => string[],
): string[] {
  const out: string[] = []
  for (const e of enrollments) {
    if (!e.trackKey || !e.completedAt) continue
    const levels = levelsOf(e.trackKey)
    if (levels.length === 0) continue
    const passed = new Set(
      submissions
        .filter((s) => s.trackKey === e.trackKey && s.status === 'CONFIRMED' && s.score !== null && s.score >= s.passMark)
        .map((s) => s.levelKey),
    )
    if (levels.every((l) => passed.has(l)) && !out.includes(e.trackKey)) out.push(e.trackKey)
  }
  return out
}

export type PodCard = {
  name: string
  description: string | null
  skills: string[]
  roles: { title: string; open: number }[]
  teamSize: number
  openSeats: number
}

/**
 * A listed team as the public reads it: its name, what it does, the skills
 * its roles need and how many seats are open. Never a member's name, never
 * a rate. A team the firm did not list, or archived, is not shown.
 */
export function publicPodCard(pod: {
  name: string
  description: string | null
  archivedAt: Date | null
  publicListedAt: Date | null
  roles: { title: string; headcount: number; skills: string[]; members: unknown[] }[]
}): PodCard | null {
  if (pod.archivedAt || !pod.publicListedAt) return null
  const skills = [...new Set(pod.roles.flatMap((r) => r.skills))].slice(0, 12)
  const roles = pod.roles.map((r) => ({ title: r.title, open: Math.max(0, r.headcount - r.members.length) }))
  const teamSize = pod.roles.reduce((n, r) => n + r.headcount, 0)
  return { name: pod.name, description: pod.description, skills, roles, teamSize, openSeats: roles.reduce((n, r) => n + r.open, 0) }
}

export const PIPELINE = [
  { stage: 'submitted', label: 'Submitted' },
  { stage: 'interviewing', label: 'Interviewing' },
  { stage: 'offered', label: 'Offered' },
  { stage: 'placed', label: 'Placed' },
  { stage: 'closed', label: 'Closed' },
] as const
export type PipelineStage = (typeof PIPELINE)[number]['stage']

const STAGE_OF: Record<string, PipelineStage> = {
  SUBMITTED: 'submitted', SENT: 'submitted', RECEIVED: 'submitted',
  SHORTLISTED: 'interviewing', INTERVIEW: 'interviewing', INTERVIEWING: 'interviewing', SCREENING: 'interviewing',
  OFFERED: 'offered', SELECTED: 'offered', ACCEPTED: 'offered',
  PLACED: 'placed', AWARDED: 'placed', STARTED: 'placed',
}

/** Who was put forward, as counts by the few stages a program manager acts on. No rate, no supplier. */
export function pipelineStages(rows: { status: string }[]): { stage: PipelineStage; label: string; count: number }[] {
  const n = new Map<PipelineStage, number>()
  for (const r of rows) {
    const s = STAGE_OF[r.status] ?? 'closed'
    n.set(s, (n.get(s) ?? 0) + 1)
  }
  return PIPELINE.map((p) => ({ stage: p.stage, label: p.label, count: n.get(p.stage) ?? 0 }))
}

/**
 * The suppliers a client deals with directly: its own supplier register
 * and its signed agreements, one line each, in alphabetical order. A firm
 * below one of them is never on a client's register, so it is never here,
 * and the order is the name, never who owns the firm.
 */
export function portalSuppliers(rows: { id: string; name: string }[]): { id: string; name: string }[] {
  const byId = new Map<string, { id: string; name: string }>()
  for (const r of rows) if (!byId.has(r.id)) byId.set(r.id, { id: r.id, name: r.name })
  return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name))
}

/** The insurance a client checks before work starts. Each is a standing, never a rate. */
export const STANDING_COVERS = ['INSURANCE_GL', 'INSURANCE_WC', 'INSURANCE_EO', 'INSURANCE_CYBER'] as const

/** A supplier's standing as a client reads it: which covers are on file and current. */
export function supplierStanding(
  verifs: { type: string; status: string; expiresAt: Date | null }[],
  now: Date,
): { onFile: number; of: number; current: boolean } {
  const live = new Set(
    verifs
      .filter((v) => (STANDING_COVERS as readonly string[]).includes(v.type))
      .filter((v) => v.status === 'CLEAR' || v.status === 'CONDITIONAL')
      .filter((v) => v.expiresAt === null || v.expiresAt > now)
      .map((v) => v.type),
  )
  return { onFile: live.size, of: STANDING_COVERS.length, current: live.size > 0 }
}

/** The three doors a party can open, by its role on a relationship. A tenant may hold more than one. */
export type Door = 'agency' | 'vendorPortal' | 'resume'

/** Which doors a firm holds: it sells (agency) where it has a bench, jobs or supplies; it buys (vendor portal) where it has suppliers or posts jobs to them. */
export function doorsOf(f: { sells: boolean; buys: boolean }): Door[] {
  const out: Door[] = []
  if (f.sells) out.push('agency')
  if (f.buys) out.push('vendorPortal')
  return out
}
