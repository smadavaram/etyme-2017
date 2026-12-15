/**
 * The door's TEMPLATE layer (decision 179, rebuilt 2026-12-12 for Pax's
 * Websites module): structure only. Which hero a door opens with, which
 * sections follow in which order, and whether proof rides in a side rail.
 * A template never holds a color, a font, a size or a firm's words; the skin
 * (`door-skin.ts`) and the firm's branding (`door-branding.ts`) are separate
 * layers, and any template renders under any skin with any branding.
 *
 * Five layouts a firm chooses from, each with one simple mechanic:
 *
 *   ESTABLISHED  problem beside a record card of proof; the firm's lanes next
 *   LAUNCH       one centered promise, one action, proof right under it
 *   JOB_BOARD    the first open jobs in the hero itself; the job is the action
 *   BENCH        the skills on its consented bench, counted, in the hero
 *   COMMUNITY    updates first in a reading column, proof in a side rail
 *
 * The vendor portal is the sixth door (`PORTAL`), a client's door for its
 * suppliers; it is not offered as a layout, because it is the client's other
 * door, not a choice of look for the agency one.
 *
 * Pure: no database, no React.
 */
import type { SectionKey } from './site-look'

export const DOOR_TEMPLATES = ['ESTABLISHED', 'LAUNCH', 'JOB_BOARD', 'BENCH', 'COMMUNITY'] as const
export type DoorTemplate = (typeof DOOR_TEMPLATES)[number]

/** The sixth door: a client's supplier portal (decision 170, extended per 183 conflict 2). */
export type DoorKind = DoorTemplate | 'PORTAL'

/** How the hero is built. Structure, not look: what sits beside or under the problem line. */
export type HeroShape =
  | 'split-record'   // problem left, a record card of proof right
  | 'center'         // one centered column; proof directly under the action
  | 'job-list'       // problem, then the first open jobs as rows
  | 'skill-grid'     // problem, then the bench's skills as counted tiles
  | 'compact'        // a short hero; the body carries the weight
  | 'portal'         // the client's ask to suppliers, its open jobs counted

/** The company layer's own slots; every other slot is a record section key. */
/** 'trainings' is the firm's courses, the free course's entry and their proof: first among the content sections on every layout (Sharath, 2026-12-15). */
export type CompanySlot = 'hero' | 'evidence' | 'trainings' | 'lanes' | 'about' | 'process' | 'reach'
export type DoorSlot = CompanySlot | SectionKey

export type TemplateShape = {
  hero: HeroShape
  /** Proof drawn inside the hero (true) or as a strip right after it (false). Either way it is up front. */
  proofInHero: boolean
  /** A side rail on wide screens that carries proof and the action beside the record. */
  rail: boolean
  /** The order the sections read in. Record sections not named still render, before `reach`. */
  slots: DoorSlot[]
}

export const TEMPLATE_SHAPES: Record<DoorTemplate, TemplateShape> = {
  ESTABLISHED: {
    hero: 'split-record', proofInHero: true, rail: false,
    slots: ['hero', 'evidence', 'trainings', 'lanes', 'board', 'openPositions', 'comingFree', 'pods', 'process', 'reputation', 'about', 'feed', 'joinBench', 'ask', 'reach'],
  },
  LAUNCH: {
    hero: 'center', proofInHero: true, rail: false,
    slots: ['hero', 'evidence', 'trainings', 'process', 'lanes', 'ask', 'board', 'openPositions', 'comingFree', 'pods', 'joinBench', 'about', 'feed', 'reach'],
  },
  JOB_BOARD: {
    hero: 'job-list', proofInHero: false, rail: false,
    slots: ['hero', 'evidence', 'trainings', 'board', 'openPositions', 'joinBench', 'comingFree', 'lanes', 'process', 'pods', 'about', 'feed', 'ask', 'reach'],
  },
  BENCH: {
    hero: 'skill-grid', proofInHero: false, rail: false,
    slots: ['hero', 'evidence', 'trainings', 'comingFree', 'ask', 'lanes', 'board', 'openPositions', 'pods', 'joinBench', 'process', 'about', 'feed', 'reach'],
  },
  COMMUNITY: {
    hero: 'compact', proofInHero: false, rail: true,
    slots: ['hero', 'evidence', 'trainings', 'feed', 'comingFree', 'joinBench', 'pods', 'board', 'openPositions', 'lanes', 'about', 'ask', 'reach'],
  },
}

/** The portal door's structure: the client's ask, its open jobs, the signed-in book, and the form. */
export const PORTAL_SHAPE: TemplateShape = {
  hero: 'portal', proofInHero: true, rail: false,
  slots: ['hero', 'evidence', 'openPositions', 'process', 'reputation', 'about', 'reach'],
}

/** Every stored value, old or new, maps to one of the five. An unknown value reads as the default. Nothing stored is rewritten. */
const FROM_STORED: Record<string, DoorTemplate> = {
  ESTABLISHED: 'ESTABLISHED', LAUNCH: 'LAUNCH', JOB_BOARD: 'JOB_BOARD', BENCH: 'BENCH', COMMUNITY: 'COMMUNITY',
  STATIC: 'ESTABLISHED',
  ASK_FIRST: 'LAUNCH', MARKETPLACE: 'LAUNCH',
  FEED: 'COMMUNITY', PROFILE_FEED: 'COMMUNITY', RANKED_FEED: 'COMMUNITY', TIMELINE_FEED: 'COMMUNITY',
  BOARD: 'JOB_BOARD',
}

export function templateFor(stored: string | null | undefined): DoorTemplate {
  return (stored && FROM_STORED[stored]) || 'ESTABLISHED'
}

export function shapeOf(kind: DoorKind): TemplateShape {
  return kind === 'PORTAL' ? PORTAL_SHAPE : TEMPLATE_SHAPES[kind]
}
