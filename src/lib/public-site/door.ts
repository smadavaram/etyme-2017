/**
 * Decision 179: the tenant door, rebuilt as three separate layers.
 *
 *   TEMPLATE  structure only: which sections, in which order. No color.
 *   SKIN      a look over any template: type scale, spacing, surfaces.
 *   BRANDING  the firm's own: logo, colors, fonts, words (`SiteLook`).
 *
 * Any template with any skin and any branding renders. Every template
 * carries the company layer (the problem in line one, the lanes, about,
 * process, contact) around the record layer (`sectionsOf` in site-view).
 * Proof is the record's own counts, never a claim. Pure: no database.
 */
import type { PublicSite } from '../public-site'
import type { SectionKey } from './site-look'
import { feedRows } from './board'

export const DOOR_TEMPLATES = ['ESTABLISHED', 'LAUNCH', 'COMMUNITY', 'JOB_BOARD'] as const
export type DoorTemplate = (typeof DOOR_TEMPLATES)[number]

export const DOOR_SKINS = ['BOLD', 'CLASSIC', 'SOCIAL'] as const
export type DoorSkin = (typeof DOOR_SKINS)[number]

/** Every stored value, old or new, maps to one of the four. An unknown value reads as the default. */
const FROM_STORED: Record<string, DoorTemplate> = {
  LAUNCH: 'LAUNCH', ESTABLISHED: 'ESTABLISHED', COMMUNITY: 'COMMUNITY', JOB_BOARD: 'JOB_BOARD',
  STATIC: 'ESTABLISHED',
  ASK_FIRST: 'LAUNCH', MARKETPLACE: 'LAUNCH',
  FEED: 'COMMUNITY', PROFILE_FEED: 'COMMUNITY', RANKED_FEED: 'COMMUNITY', TIMELINE_FEED: 'COMMUNITY',
  BOARD: 'JOB_BOARD',
}

export function templateFor(stored: string | null | undefined): DoorTemplate {
  return (stored && FROM_STORED[stored]) || 'ESTABLISHED'
}

const DEFAULT_SKIN: Record<DoorTemplate, DoorSkin> = {
  LAUNCH: 'BOLD', ESTABLISHED: 'CLASSIC', COMMUNITY: 'SOCIAL', JOB_BOARD: 'BOLD',
}

export function skinFor(stored: string | null | undefined, template: DoorTemplate): DoorSkin {
  return (DOOR_SKINS as readonly string[]).includes(stored ?? '') ? (stored as DoorSkin) : DEFAULT_SKIN[template]
}

/** The company layer's own slots; every other slot is a record section key. */
export type CompanySlot = 'hero' | 'evidence' | 'lanes' | 'about' | 'process' | 'reach'
export type DoorSlot = CompanySlot | SectionKey

/**
 * Structure only. Record sections not named here still render, after the
 * named ones and before `reach`: a template never drops what the record has.
 */
export const TEMPLATE_SLOTS: Record<DoorTemplate, DoorSlot[]> = {
  ESTABLISHED: ['hero', 'evidence', 'lanes', 'openPositions', 'board', 'comingFree', 'pods', 'about', 'process', 'reputation', 'feed', 'joinBench', 'ask', 'reach'],
  LAUNCH: ['hero', 'evidence', 'lanes', 'process', 'ask', 'comingFree', 'board', 'openPositions', 'pods', 'joinBench', 'about', 'feed', 'reach'],
  COMMUNITY: ['hero', 'evidence', 'feed', 'comingFree', 'joinBench', 'pods', 'lanes', 'board', 'openPositions', 'about', 'ask', 'reach'],
  JOB_BOARD: ['hero', 'evidence', 'board', 'openPositions', 'joinBench', 'comingFree', 'lanes', 'process', 'pods', 'about', 'feed', 'ask', 'reach'],
}

/** Record sections the company layer already says: the proof strip carries the track; reach carries the contact. */
const ABSORBED: SectionKey[] = ['track', 'contact']

export type Action = { label: string; href: string }
export type ProofFact = { value: string; label: string }
export type Lane = { name: string; skills: string[]; evidence: number }

export type DoorModel = {
  template: DoorTemplate
  skin: DoorSkin
  name: string
  /** Line one: the reader's problem, as a question. The Owner's own words where she wrote them. */
  problem: string
  /** Line two: what the firm does about it. */
  promise: string
  primary: Action
  proof: ProofFact[]
  lanes: Lane[]
  about: string[]
  process: { title: string; line: string }[]
  slots: DoorSlot[]
}


function problemOf(site: PublicSite, lanes: Lane[]): string {
  const own = site.headings.problem?.trim()
  if (own) return own
  if (site.audience === 'SUPPLIERS') return `Have the people ${site.name} needs?`
  const named = lanes.slice(0, 2).map((l) => l.name)
  if (named.length === 2) return `Need ${named[0]} or ${named[1]} people who can start soon?`
  if (named.length === 1) return `Need ${named[0]} people who can start soon?`
  return 'Need a consultant who can start soon?'
}

function promiseOf(site: PublicSite): string {
  return site.headings.promise?.trim() || site.tagline || site.does
}

/** The one primary action of the hero: the act the record can take today. */
function primaryOf(site: PublicSite): Action {
  if (site.audience === 'SUPPLIERS') return { label: 'See open jobs', href: '#openPositions' }
  // The board is drawn only for a firm that takes people onto its bench; the
  // button never points at a section the page does not draw (UI defect R5,
  // "two dead anchors", 2026-12-13).
  if (site.board.length > 0 && site.joinBench) return { label: 'See open jobs', href: '#board' }
  if (site.askBox) return { label: 'Ask for a consultant', href: '#ask' }
  if (site.joinBench) return { label: 'Join the bench', href: '#join-bench' }
  return { label: 'Contact us', href: '#reach' }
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

function aboutOf(site: PublicSite): string[] {
  const out: string[] = []
  if (site.intro) out.push(site.intro)
  else out.push(site.does)
  if (site.locations.length > 0) out.push(`Based in ${site.locations.join(' · ')}.`)
  if (site.verifiedDomain) out.push(`Web address ${site.verifiedDomain}, verified.`)
  return out
}

/** How work moves, in the trade's four steps. A plain description of the product, never a promise of speed. */
function processOf(site: PublicSite): DoorModel['process'] {
  if (site.audience === 'SUPPLIERS') {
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

export function doorModel(site: PublicSite, present: SectionKey[]): DoorModel {
  const template = templateFor(site.look.template)
  const skin = skinFor(site.look.skin, template)
  const lanes: Lane[] = site.areas.map((a) => ({ name: a.name, skills: a.skills, evidence: a.evidence }))
  const named = TEMPLATE_SLOTS[template]
  const has = new Set(present.filter((k) => !ABSORBED.includes(k)))
  const company = new Set<DoorSlot>(['hero', 'evidence', 'about', 'process', 'reach'])
  if (lanes.length > 0) company.add('lanes')
  const slots = named.filter((s) => company.has(s) || has.has(s as SectionKey))
  const rest = [...has].filter((k) => !slots.includes(k))
  slots.splice(slots.indexOf('reach'), 0, ...rest)
  return {
    template, skin, name: site.look.displayName || site.name,
    problem: problemOf(site, lanes),
    promise: promiseOf(site),
    primary: primaryOf(site),
    proof: proofOf(site),
    lanes, about: aboutOf(site), process: processOf(site), slots,
  }
}


