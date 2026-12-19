/**
 * Decision 179, rebuilt for the Websites module (Pax, 2026-12-12): the
 * tenant door as three layers that never merge.
 *
 *   TEMPLATE  structure only (`door-template.ts`): the hero's shape, the order.
 *   SKIN      a look over any template (`door-skin.ts`, `door-skins.css`).
 *   BRANDING  the firm's own logo, colors, fonts (`door-branding.ts`).
 *
 * This file builds the words and figures a door shows, from the record
 * only: line one is the reader's problem, then the promise and ONE filled
 * action, then proof. Proof is the record's own counts above zero and the
 * day the firm went on the record; a zero is never padded and nothing is
 * claimed. A demo firm's door says DEMO beside every count.
 *
 * Pure: no database.
 */
import type { PublicSite } from '../public-site'
import { OPENING_CARDS, OPENING_QUESTION, routeFor } from '@/lib/training/courses/opening'
import { entryPath } from '@/lib/training/credential'
import type { SectionKey } from './site-look'
import { DOOR_TEMPLATES, templateFor, shapeOf, type DoorTemplate, type DoorKind, type DoorSlot, type HeroShape } from './door-template'
import { DOOR_SKINS, skinFor, type DoorSkin } from './door-skin'
import { feedRows } from './board'

export { DOOR_TEMPLATES, templateFor, DOOR_SKINS, skinFor }
export type { DoorTemplate, DoorKind, DoorSkin, DoorSlot }
export type { CompanySlot } from './door-template'

/** Record sections the company layer already says: the proof strip carries the track; reach carries the contact. */
const ABSORBED: SectionKey[] = ['track', 'contact']

export type Action = { label: string; href: string }
export type ProofFact = { value: string; label: string }
export type Lane = { name: string; skills: string[]; evidence: number }
/** One row in a hero that lists jobs: the job's own title and facts, never a client a firm did not name. */
export type JobRow = { id: string; title: string; facts: string[]; href: string }
/** One tile in a hero that counts the bench's skills: a consented count, never a person. */
export type SkillTile = { skill: string; count: number }

export type DoorModel = {
  kind: DoorKind
  template: DoorTemplate | null
  skin: DoorSkin
  hero: HeroShape
  proofInHero: boolean
  rail: boolean
  name: string
  /** Line one: the reader's problem, as a question. The Owner's own words where she wrote them. */
  problem: string
  /** Line two: what the firm does about it. */
  promise: string
  /** The one filled action. Every other link on the door is plain. */
  primary: Action
  proof: ProofFact[]
  /** A synthetic demo firm: the door says DEMO in its bar and beside every count. */
  demo: boolean
  lanes: Lane[]
  jobs: JobRow[]
  /** How many jobs there are in all, so the hero can say "and N more" truthfully. */
  jobsTotal: number
  skills: SkillTile[]
  about: string[]
  process: { title: string; line: string }[]
  /** The Trainings section, or null where the firm's learning site is off. */
  trainings: Trainings | null
  slots: DoorSlot[]
}

/**
 * Trainings (Sharath, 2026-12-15): the candidate-attraction surface, first
 * among the door's content sections. The firm's featured courses (its own
 * and adopted), the free courses' entry ("What are you?", one tap, no
 * sign-in to look) and the record's completions and badges as proof. Every
 * link stays on the firm's own learning site, so a finished course lands
 * on the firm's bench offer, never on a generic sign-up.
 */
export type Trainings = {
  entry: Action
  question: string
  free: { label: string; line: string; href: string }[]
  offer: string | null
}

export function trainingsOf(site: PublicSite): Trainings | null {
  if (!site.learnOpen) return null
  const home = entryPath(site.slug)
  return {
    entry: { label: `${OPENING_QUESTION} Start a free course`, href: home },
    question: OPENING_QUESTION,
    free: OPENING_CARDS.filter((c) => c.live).map((c) => ({ label: c.label, line: c.line, href: routeFor(site.slug, c.track) ?? home })),
    offer: site.doorLearn?.offer ?? null,
  }
}

/** The label a figure carries on a demo door, so a sample count is never read as a real one. */
export const DEMO_TAG = 'DEMO'
export const DEMO_BAND = 'DEMO · a sample firm with sample records, not a real business.'

function lanesOf(site: PublicSite): Lane[] {
  return site.areas.map((a) => ({ name: a.name, skills: a.skills, evidence: a.evidence }))
}

function problemOf(site: PublicSite, lanes: Lane[], kind: DoorKind): string {
  const own = site.headings.problem?.trim()
  if (own) return own
  if (kind === 'PORTAL' || site.audience === 'SUPPLIERS') return `Have the people ${site.name} needs?`
  const named = lanes.slice(0, 2).map((l) => l.name)
  if (kind === 'JOB_BOARD') {
    if (named.length > 0) return `Looking for your next ${named[0]} contract?`
    return 'Looking for your next contract?'
  }
  if (named.length === 2) return `Need ${named[0]} or ${named[1]} people who can start soon?`
  if (named.length === 1) return `Need ${named[0]} people who can start soon?`
  return 'Need a consultant who can start soon?'
}

function promiseOf(site: PublicSite, kind: DoorKind): string {
  const own = site.headings.promise?.trim() || site.tagline
  if (own) return own
  if (kind === 'PORTAL') return `${site.name} opens contract work to approved suppliers, on one record.`
  return site.does
}

/** The one primary action: the act the record can take today, in the order the template leads with. */
function primaryOf(site: PublicSite, kind: DoorKind): Action {
  if (kind === 'PORTAL') return { label: 'Become a supplier', href: '#become' }
  if (site.audience === 'SUPPLIERS') return { label: 'See open jobs', href: '#openPositions' }
  // The board is drawn only for a firm that takes people onto its bench; the
  // button never points at a section the page does not draw (UI defect R5,
  // "two dead anchors", 2026-12-13).
  const jobs: Action | null = site.board.length > 0 && site.joinBench ? { label: 'See open jobs', href: '#board' } : null
  const ask: Action | null = site.askBox ? { label: 'Ask for a consultant', href: '#ask' } : null
  const join: Action | null = site.joinBench ? { label: 'Join the bench', href: '#join-bench' } : null
  const order: (Action | null)[] = kind === 'JOB_BOARD' ? [jobs, join, ask]
    : kind === 'BENCH' ? [ask, join, jobs]
    : kind === 'COMMUNITY' ? [join, ask, jobs]
    : [jobs, ask, join]
  return order.find((a): a is Action => a !== null) ?? { label: 'Contact us', href: '#reach' }
}

/** Real record counts only, and only those above zero. The date is always true. */
export function proofOf(site: PublicSite): ProofFact[] {
  const out: ProofFact[] = []
  if (site.track.placements > 0) out.push({ value: String(site.track.placements), label: site.track.placements === 1 ? 'placement' : 'placements' })
  if (site.track.activeNow > 0) out.push({ value: String(site.track.activeNow), label: 'working now' })
  if (site.track.clients > 0) out.push({ value: String(site.track.clients), label: site.track.clients === 1 ? 'client' : 'clients' })
  if (site.comingFree.length > 0) out.push({ value: String(site.comingFree.length), label: 'on the bench' })
  if (site.board.length > 0) out.push({ value: String(site.board.length), label: site.board.length === 1 ? 'open job' : 'open jobs' })
  if (site.openPositions.length > 0) out.push({ value: String(site.openPositions.length), label: 'open to suppliers' })
  const updates = feedRows(site.feed)
  if (updates > 0) out.push({ value: String(updates), label: updates === 1 ? 'update' : 'updates' })
  out.push({ value: site.recordSince ?? site.liveSince, label: 'on the record since' })
  return out
}

/** The portal's proof: what the client opened to suppliers and how many suppliers have people there. */
export function portalProofOf(site: PublicSite): ProofFact[] {
  const out: ProofFact[] = []
  const open = site.openPositions.length
  if (open > 0) out.push({ value: String(open), label: open === 1 ? 'job open to suppliers' : 'jobs open to suppliers' })
  const suppliers = site.reputation?.suppliers ?? 0
  if (suppliers > 0) out.push({ value: String(suppliers), label: suppliers === 1 ? 'supplier with people here' : 'suppliers with people here' })
  out.push({ value: site.recordSince ?? site.liveSince, label: 'on the record since' })
  return out
}

function aboutOf(site: PublicSite): string[] {
  const out: string[] = []
  if (site.intro) out.push(site.intro)
  else out.push(site.does)
  if (site.locations.length > 0) out.push(`Based in ${site.locations.join(' · ')}.`)
  if (site.verifiedDomain) out.push(`Web address ${site.verifiedDomain}, verified.`)
  return out
}

/** How work moves, in the trade's four steps. A plain description of the product, never a promise of speed. */
function processOf(site: PublicSite, kind: DoorKind): DoorModel['process'] {
  if (kind === 'PORTAL' || site.audience === 'SUPPLIERS') {
    return [
      { title: 'Job', line: 'Pick up a job open to any supplier.' },
      { title: 'Submissions', line: 'Put forward people who said yes.' },
      { title: 'Timesheets', line: 'Hours filed weekly and approved here.' },
      { title: 'Invoices', line: 'Bill on the approved week.' },
    ]
  }
  return [
    { title: 'Job', line: 'Send the job, or ask what is coming.' },
    { title: 'Submissions', line: `${site.name} puts forward people who said yes.` },
    { title: 'Timesheets', line: 'Hours filed weekly, approved by you.' },
    { title: 'Invoices', line: 'One bill on the approved week.' },
  ]
}

/** The first jobs, as rows a hero can list: the firm's public board, else what a client opened to suppliers. */
function jobsOf(site: PublicSite, present: SectionKey[]): { rows: JobRow[]; total: number } {
  // A row links to the board only where the page draws it (UI defect R5, dead anchors).
  if (site.board.length > 0 && present.includes('board')) {
    return {
      total: site.board.length,
      rows: site.board.slice(0, 4).map((j) => ({
        id: j.id, title: j.title, href: '#board',
        facts: [j.type, j.location, j.client].filter((x): x is string => !!x),
      })),
    }
  }
  return {
    total: site.openPositions.length,
    rows: site.openPositions.slice(0, 4).map((p) => ({
      id: p.id, title: p.title, href: '#openPositions',
      facts: [p.location, p.heads > 1 ? `${p.heads} people` : null, `open ${p.openFor}`].filter((x): x is string => !!x),
    })),
  }
}

/** The record sections the Trainings slot draws in one place; never drawn again lower down. */
export const TRAINING_SECTIONS: SectionKey[] = ['learn', 'featured', 'proof', 'courses']

function slotsOf(kind: DoorKind, lanes: Lane[], present: SectionKey[], trains: boolean): DoorSlot[] {
  const named = shapeOf(kind).slots
  const has = new Set(present.filter((k) => !ABSORBED.includes(k) && !(trains && TRAINING_SECTIONS.includes(k))))
  const company = new Set<DoorSlot>(['hero', 'evidence', 'about', 'process', 'reach'])
  if (lanes.length > 0) company.add('lanes')
  if (trains) company.add('trainings')
  const slots = named.filter((s) => company.has(s) || has.has(s as SectionKey))
  const rest = [...has].filter((k) => !slots.includes(k))
  slots.splice(slots.indexOf('reach'), 0, ...rest)
  return slots
}

function modelOf(site: PublicSite, present: SectionKey[], kind: DoorKind, template: DoorTemplate | null): DoorModel {
  const shape = shapeOf(kind)
  const lanes = lanesOf(site)
  const jobs = jobsOf(site, present)
  return {
    kind, template,
    skin: skinFor(site.look.skin, kind),
    hero: shape.hero, proofInHero: shape.proofInHero, rail: shape.rail,
    name: site.look.displayName || site.name,
    problem: problemOf(site, lanes, kind),
    promise: promiseOf(site, kind),
    primary: primaryOf(site, kind),
    proof: kind === 'PORTAL' ? portalProofOf(site) : proofOf(site),
    demo: site.demo === true,
    lanes,
    jobs: jobs.rows, jobsTotal: jobs.total,
    skills: site.skills.filter((s) => s.count > 0).slice(0, 8).map((s) => ({ skill: s.skill, count: s.count })),
    about: aboutOf(site),
    process: processOf(site, kind),
    trainings: kind === 'PORTAL' ? null : trainingsOf(site),
    slots: slotsOf(kind, lanes, present, kind !== 'PORTAL' && site.learnOpen),
  }
}

/** The agency door, in whichever of the five layouts the firm chose. */
export function doorModel(site: PublicSite, present: SectionKey[]): DoorModel {
  const template = templateFor(site.look.template)
  return modelOf(site, present, template, template)
}

/** The sixth door: a client's supplier portal, under the same skin and branding layers. */
export function portalModel(site: PublicSite, present: SectionKey[] = []): DoorModel {
  return modelOf(site, present, 'PORTAL', null)
}
