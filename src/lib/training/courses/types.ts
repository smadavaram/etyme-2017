/**
 * The first course's content, as typed data (record 133). Lessons are never
 * rows in a table: a public page reads this file directly, and the signed-in
 * write-back stores lesson keys against it. The content writers fill the
 * track files; the shape tests in `shape.ts` say what is still missing.
 */

/** The four tracks of the AI course. */
export type AiTrackKey = 'kids' | 'entry' | 'non-it' | 'it-upgrade'
/** 'founder' is the founder course (decision 171), its own course beside the four AI tracks. */
export type TrackKey = AiTrackKey | 'founder'
export type LevelKey = 'simple' | 'medium' | 'complex'

/**
 * One check a try-it input is read against. Rules are plain data: nothing
 * here runs code, and no model is ever called for a visitor.
 */
export type TryRule =
  | { kind: 'contains'; value: string; says: string; also?: string[] }
  | { kind: 'isQuestion'; says: string }
  | { kind: 'containsAny'; values: string[]; says: string; also?: string[]; missed?: string }
  | { kind: 'minWords'; value: number; says: string }
  | { kind: 'maxWords'; value: number; says: string }
  | { kind: 'equals'; value: string; says: string }

export interface VideoAnchor {
  /** A link the learner's own browser opens. Never fetched by the server. */
  sourceUrl?: string
  /** A stored file of the tenant's own. */
  storedFileId?: string
  /** Moments in the video, each tied to the step it becomes. */
  stamps?: { atSec: number; step: string }[]
}

export interface Lesson {
  key: string
  title: string
  intro: string
  /** Terms this lesson builds. Empty only for a bridge or a consolidation lesson. */
  introduces: string[]
  /**
   * A lesson that builds no new term (course QA item 26): a bridge over a
   * jump between levels, or a consolidation that walks one case through a
   * chapter's ideas. Absent on every lesson that teaches a new term.
   */
  kind?: 'bridge' | 'consolidation'
  /** Terms this lesson uses; each must be introduced in an earlier lesson. */
  uses: string[]
  example: { text: string; mono?: boolean }
  tryIt: { prompt: string; starter: string; rules: TryRule[]; expected: string }
  /** `whyNot`, where written, says per choice why that choice is wrong (index-aligned; the right choice's slot is unused). */
  exercise: { question: string; choices: string[]; correctIndex: number; reason: string; whyNot?: string[] }
  /** Null or absent: the slot reads "Video coming" and the lesson works without it. */
  video?: VideoAnchor | null
}

export interface Project {
  key: string
  title: string
  checklist: string[]
  /** One entry per checklist step: the chapter of the level (from 0) the step uses. The step opens once that chapter is done. */
  stepChapters: number[]
}
export interface Chapter { key: string; title: string; lessons: Lesson[] }
export interface Level { key: LevelKey; title: string; chapters: Chapter[]; project: Project }

export interface Track {
  key: TrackKey
  title: string
  /** Plain verbs. Opens the track and is recapped at its end. */
  goodAt: string[]
  levels: Level[]
  /** What the learner did, line by line, shown at the end of the track. */
  recap?: { goodAt: string; youDid: string }[]
  /** True while the content writers have not filled the track. Shape tests skip a placeholder's counts, never its term order. */
  placeholder?: boolean
  /**
   * How the track's pages look (decision 158, item 10). 'friendly' draws the
   * same pages with larger type, rounder corners and the brand kit's warm
   * accent; absent is the standard look. A flag, never a fork of the pages.
   */
  look?: 'friendly'
}

export interface CourseContent {
  key: string
  title: string
  version: string
  tracks: Track[]
}
