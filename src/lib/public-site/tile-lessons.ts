/**
 * Which lesson each Learn AI tile leads into, per track (Sharath, 2026-12-02,
 * ruling 3): every tile on the home page and on /learnai gets a next step
 * into the real course, the first lesson where its topic is taught.
 *
 * The lesson is never typed here. Each tile names the term or terms the
 * course data uses for its topic, and the lesson is the first one, in the
 * track's reading order, whose `introduces` holds one of them. The four
 * tracks teach the same path in their own words ("retrieval" for IT, "lookup"
 * for the others), so a tile lists every track's word for it, and a test
 * fails where a live track has no lesson for a tile.
 *
 * One tile has no lesson of its own name: no lesson teaches "cloud". The
 * Cloud tile ("where AI runs when it leaves your laptop") leads to the
 * lesson on the AI gateway, the one door every model call leaves through
 * to a provider, which is the nearest thing the course teaches. Said here
 * so nobody reads the link as a cloud lesson.
 *
 * Pure: course data only, no server code. The door's form is a browser
 * component and reads this, as its placement form already reads the course.
 */
import type { TileIcon } from './learn-tiles'
import { LEARN_TILES } from './learn-tiles'
import { trackOf, lessonsOf } from '@/lib/training/courses/index'
import type { TrackKey } from '@/lib/training/courses/types'

/** Each tile's topic, as the terms the course's lessons introduce it by. */
export const TILE_TERMS: Readonly<Record<TileIcon, readonly string[]>> = {
  llm: ['model'],
  agents: ['agent'],
  mcp: ['connection server'],
  rag: ['retrieval', 'lookup'],
  training: ['dataset version', 'example set', 'training data', 'practice set'],
  compute: ['GPU', 'graphics chip'],
  cloud: ['AI gateway'],
  cost: ['token'],
  performance: ['prompt caching'],
  deploy: ['drift'],
}

export interface TileLesson { key: string; title: string }

/** Pure. A tile's key from a query value, or null where it names no tile. */
export function topicOf(raw: unknown): TileIcon | null {
  const v = Array.isArray(raw) ? raw[0] : raw
  return LEARN_TILES.some((t) => t.key === v) ? (v as TileIcon) : null
}

/** Pure. The first lesson in a track that teaches a tile's topic, or null where the track teaches none of its terms. */
export function tileLessonIn(track: TrackKey | string, topic: TileIcon): TileLesson | null {
  const t = trackOf(track)
  if (!t) return null
  const terms = TILE_TERMS[topic]
  const hit = lessonsOf(t).find((l) => l.lesson.introduces.some((i) => terms.includes(i)))
  return hit ? { key: hit.lesson.key, title: hit.lesson.title } : null
}
