/**
 * The free training door's page: the words, the ten topic tiles and the
 * four answers to "What are you?".
 *
 * Etyme's own door (owner's ruling, relayed by Pax, 2026-11-28). It is
 * a doorway to a free course, and nothing here says Tapin sells
 * training. Since 2026-12-02 (owner's order: open the door) each answer
 * leads into the course on the public course tenant's learning site; the
 * email stays for a visitor who only wants to be written to. Nothing on
 * the page sells (owner, Dec 1: trust and a social space only).
 *
 * No server code here: the form on the page is a browser component and
 * imports this file. The words that sit beside the tick, and the table
 * that routes an answer to a track, are held by `./course-door` (which
 * uses a server module); this file repeats them for the browser and a
 * test holds the two copies equal.
 */

import type { TrackKey } from '@/lib/training/courses/types'

/**
 * Where the door is served: /learnai (owner, 2026-11-28, record 133). There
 * is no /start in any form; the signed-in setup page is /setup
 * (`START_HREF` in lib/nav-table). The door's earlier address
 * /ai-from-zero sends everybody here.
 */
export const COURSE_DOOR_PATH = '/learnai'

/** The door's own lead route, called as docs/course-door-lead-contract.md says. */
export const COURSE_DOOR_ENDPOINT = '/api/market/course-door'

/** Where the Learn section's button goes on the door: down to "What are you?". */
export const WHAT_ARE_YOU_HREF = '#what-are-you'

/** Where the same section's button goes on the home page: the door, with no form. */
export const DOOR_HREF = COURSE_DOOR_PATH

export const DOOR_WORDS = {
  askHeading: 'What are you?',
  askHint: 'Pick the closest one. It decides where you start.',
  emailLabel: 'Your email',
  guardianEmailLabel: 'A parent or guardian’s email',
  itSwitch: 'I work in IT',
  send: 'Write to me',
  start: 'Start the course',
  emailOnly: 'Only want us to write to you? Leave your email.',
  trackNotLive: 'This track is not live yet. Leave your email and we write when it is.',
  siteOff: 'The course site is switched off right now. Leave your email and we write when it is back.',
  back: 'Change my answer',
  doneHeading: 'You are on the list',
  doneSaved: 'Thank you. You are on the list.',
} as const

/** Same words as `CONSENT_WORDS` and `GUARDIAN_WORDS` in `./course-door`. */
export const CONSENT_LINE = "Email me about Etyme's free training. I can stop anytime."
export const GUARDIAN_LINE = 'This is the email of a parent or guardian, not a child. We keep no name or age for a child.'

/**
 * The one factual offer line under the locked headline, stated as plain
 * fact: never a button, a pitch, a list price or a strike-through.
 * Source: decision 155 (owner's ruling via Pax, 2026-12-04). This exact
 * line is the only price the door may carry.
 */
export const OFFER_LINE = 'Free for the first 100 learners. $7.99 after.'

/**
 * "What a completion is": a lookup on the learner's own record, never a
 * certification. No public sample page is linked: a completion page is
 * shown only with the learner's own yes, and no seeded learner has given
 * one, so there is nothing real to link to.
 */
export const COMPLETION_WORDS = {
  heading: 'What a completion is',
  lead: 'When you finish, the completion is written on your own record. Anyone you give the link to can look it up there.',
  points: [
    'It names the course, the track and the month you finished.',
    'You choose whether the page is shown, and you can take it down.',
    'Every look at the page is logged.',
  ],
  next: { t: 'Choose what you are', href: '#what-are-you' },
} as const

/** The quiet door at the end: one plain link, no card, no filled button. */
export const NEXT_STEP_WORDS = {
  heading: 'After the course',
  lead: 'Your completion stays on your record. The next step is a bench, if you want one.',
  link: { t: 'How a bench works for a worker', href: '/for/contractors' },
  /**
   * The owner's door (Pax relaying Sharath, 2026-12-04): where a firm's
   * people's completions live, and nothing more. True to the code: an
   * adopted course's learners live on the adopter's record
   * (`lib/training/adoption`), and a firm reads its own cohorts'
   * completions (`lib/training/cohort-read`). No learner's yes is claimed,
   * because none is asked at enrollment.
   */
  owner: {
    line: "When your firm adopts the course, your people's completions are written on your firm's record.",
    link: { t: 'Start your firm on Etyme', href: '/signup' },
  },
} as const

export type DoorLabel = 'Worker' | 'Recruiter' | 'Fresher' | 'Kid'

/** The four answers. The track is what each routes to, as `TRACK_FOR` says. */
export const DOOR_ANSWERS: { label: DoorLabel; line: string; track: string; trackKey: TrackKey }[] = [
  { label: 'Worker', line: 'I have a job and want to work with AI.', track: 'Non-IT', trackKey: 'non-it' },
  { label: 'Recruiter', line: 'I find and place people.', track: 'Entry Level', trackKey: 'entry' },
  { label: 'Fresher', line: 'I am starting my career.', track: 'Entry Level', trackKey: 'entry' },
  { label: 'Kid', line: 'I am a student. A parent or guardian signs me up.', track: 'Kids/student', trackKey: 'kids' },
]

export const IT_TRACK_NAME = 'IT — Upgrade'
export const IT_TRACK_KEY: TrackKey = 'it-upgrade'

/**
 * The firm whose learning site carries the public course: Etyme's own
 * agency, slug `tapin` (as `OPEN_BEFORE_LIMITS_SLUG` in lib/model-allowance
 * and CLAUDE.md say). Only the address uses it; the page never names it.
 */
export const COURSE_TENANT_SLUG = 'tapin'

/** Pure. The track an answer starts on: a Worker who works in IT goes to IT — Upgrade. */
export function trackKeyFor(who: DoorLabel, inIT: boolean): TrackKey {
  if (who === 'Worker' && inIT) return IT_TRACK_KEY
  return DOOR_ANSWERS.find((a) => a.label === who)!.trackKey
}

/**
 * Pure. Where an answer leads: the track's page on the course tenant's
 * learning site. `base` is `courseEntryHref` (lib/plugin-host), the course
 * firm's own site: "/learn/tapin" today, https://tapin.etyme.com/learn once
 * the session reaches it (record 137 correction).
 */
export function courseTrackHref(base: string, who: DoorLabel, inIT: boolean): string {
  // A recruiter opens the recruiter page first (course QA item 25), which leads on to Entry Level.
  const tail = who === 'Recruiter' ? 'recruiters' : trackKeyFor(who, inIT)
  return `${base.replace(/\/$/, '')}/${tail}`
}

/**
 * What the form sends, and nothing else: the fields the route reads
 * (docs/course-door-lead-contract.md). The track is never sent; the route
 * decides it from the answer. A child's name, age or school has no field.
 */
export interface CourseDoorBody {
  leadType: DoorLabel
  email: string
  consent: boolean
  worksInIT: boolean
  guardianEmail: boolean
  company_website: string
  filledInMs: number
  /**
   * Her answers to "Where are you starting?", only where she answered it
   * and then sent this form with the yes ticked; never sent otherwise.
   */
  placementAnswers?: Record<string, number>
}

export function courseDoorBody(a: {
  who: DoorLabel; email: string; yes: boolean; inIT: boolean; trap: string; filledInMs: number
  placementAnswers?: Record<string, number> | null
}): CourseDoorBody {
  return {
    ...(a.placementAnswers && a.yes ? { placementAnswers: a.placementAnswers } : {}),
    leadType: a.who,
    email: a.email,
    consent: a.yes,
    worksInIT: a.who === 'Worker' && a.inIT,
    guardianEmail: a.who === 'Kid',
    company_website: a.trap,
    filledInMs: a.filledInMs,
  }
}

/**
 * What the door says each track teaches (course QA round 1, item 23, Pax
 * on Sharath's order, 2026-12-03). The course's own `goodAt` list is the
 * first level's: a person who uses a chatbot well. The Medium and Complex
 * levels teach more, and the door had said nothing of it. These lines are
 * the door's, read off the chapters every track's Medium and Complex
 * levels hold: tools and the checks before a call, written limits per
 * agent, one door for model calls with a count of spend, then the facts
 * an agent stands on, where its behavior comes from, and testing that it
 * keeps working. No claim beyond those chapters; a test holds each line
 * to its level.
 */
export const OUTCOME_WORDS = {
  firstLevel: 'After the first level, you can',
  higherLevels: 'The Medium and Complex levels teach you to specify, govern and run a system of agents. After them, you can',
} as const

/** Each line names the level that teaches it, so a test can check the level is there. */
export const HIGHER_LEVEL_OUTCOMES: { level: 'Medium' | 'Complex'; line: string }[] = [
  { level: 'Medium', line: 'Describe a tool so an agent can use it, and check every call before it runs' },
  { level: 'Medium', line: 'Write down what each agent may do alone and what it must never do' },
  { level: 'Medium', line: 'Pass work between agents on set fields, and read the record of every step' },
  { level: 'Medium', line: 'Send every model call through one door and count what each call costs' },
  { level: 'Complex', line: 'Give an agent the right facts to stand on before it answers' },
  { level: 'Complex', line: 'Explain where a model’s habits come from, and what it takes to run one' },
  { level: 'Complex', line: 'Test that a system of agents works, and keeps working week after week' },
]

/**
 * Pure. The answer a track page's email box records, since the track was
 * already chosen (decision 158, item 2). The inverse of `trackKeyFor`; the
 * Entry Level box records a Fresher, because a recruiter who came by the
 * door already answered there.
 */
export function doorAnswerForTrack(trackKey: string): { who: DoorLabel; inIT: boolean } | null {
  if (trackKey === IT_TRACK_KEY) return { who: 'Worker', inIT: true }
  if (trackKey === 'non-it') return { who: 'Worker', inIT: false }
  if (trackKey === 'entry') return { who: 'Fresher', inIT: false }
  if (trackKey === 'kids') return { who: 'Kid', inIT: false }
  return null
}

/** The words of the email box that starts a track (decision 158, item 2). */
export const START_WORDS = {
  heading: 'Start with your email',
  lead: 'Your email starts the course here and keeps your place in it.',
  send: 'Start the first lesson',
  continue: 'Continue where you left off',
  /** Read from the record: `left` free places of 100. */
  placesLeft: (left: number) => `${left} of the 100 free places are still open.`,
} as const
