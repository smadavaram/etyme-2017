/**
 * The signed-out walk a stranger takes on the free course: the door at
 * /learnai (What are you?), then a track's page, then its first lesson.
 * Each step that fails is said in a sentence, so the report a watcher reads
 * names the broken step rather than "the course is down".
 *
 * It only reads pages, as a visitor would: GET requests with no cookie, no
 * form sent, nothing written, nothing about any person read or kept.
 *
 * Pure apart from the `get` it is handed, so a test drives it with pages
 * of its own and the route hands it a real fetch.
 */
import { OPENING_CARDS } from '@/lib/training/courses/opening'
import { trackOf, lessonsOf } from '@/lib/training/courses/index'
import { COURSE_DOOR_PATH, COURSE_TENANT_SLUG } from './course-door-page'
import { liveLevels, firstLessonOf } from './placement-check'
import { LEARN_TILES, tileDoorHref } from './learn-tiles'
import { tileLessonIn } from './tile-lessons'

export type DoorStep = 'door' | 'track' | 'lesson' | 'level' | 'tile'
export interface DoorStepResult { step: DoorStep; track: string | null; ok: boolean; url: string; says: string }
export interface DoorWalk { ok: boolean; steps: DoorStepResult[]; says: string }
export type PageGet = (url: string) => Promise<{ status: number; text: string }>

/** A title as it reads inside HTML: the five characters React escapes. */
function asHtml(t: string): string {
  return t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#x27;')
}

async function fetchPage(get: PageGet, url: string): Promise<{ status: number; text: string } | { error: string }> {
  try { return await get(url) } catch (e) { return { error: String((e as Error)?.message ?? e) } }
}

/**
 * Walks the door for every track whose card is live. `origin` is the
 * deployment's own address; `entryBase` is where the door's links lead
 * (`courseEntryHref`), "/learn" today.
 *
 * With `tiles`, it also walks every Learn AI tile's link (Sharath,
 * 2026-12-02, ruling 3): the door draws the tile's link, the door answers
 * at that link, and for every live track the lesson the door opens for the
 * topic answers and shows its title. Off by default, so the health page's
 * four-second walk stays short; the course door's own check turns it on.
 */
export async function walkDoorToLesson(get: PageGet, origin: string, entryBase: string, opts: { tiles?: boolean } = {}): Promise<DoorWalk> {
  const steps: DoorStepResult[] = []
  const doorUrl = new URL(COURSE_DOOR_PATH, origin).toString()
  const door = await fetchPage(get, doorUrl)
  const live = OPENING_CARDS.filter((c) => c.live).map((c) => c.track)

  if ('error' in door || door.status !== 200) {
    steps.push({ step: 'door', track: null, ok: false, url: doorUrl,
      says: 'error' in door ? `The door at ${COURSE_DOOR_PATH} did not answer: ${door.error}.` : `The door at ${COURSE_DOOR_PATH} answered ${door.status}, not 200.` })
    return finish(steps)
  }
  steps.push({ step: 'door', track: null, ok: true, url: doorUrl, says: `The door at ${COURSE_DOOR_PATH} answered.` })

  for (const key of live) {
    const href = `${entryBase.replace(/\/$/, '')}/${COURSE_TENANT_SLUG}/${key}`
    if (!door.text.includes(`href="${href}"`)) {
      steps.push({ step: 'door', track: key, ok: false, url: doorUrl,
        says: `The door does not link to the ${key} track (${href}). The course site may be switched off for the course firm.` })
      continue
    }
    const trackUrl = new URL(href, origin).toString()
    const tp = await fetchPage(get, trackUrl)
    const t = trackOf(key)
    const first = t ? lessonsOf(t)[0] : undefined
    if ('error' in tp || tp.status !== 200) {
      steps.push({ step: 'track', track: key, ok: false, url: trackUrl,
        says: 'error' in tp ? `The ${key} track page did not answer: ${tp.error}.` : `The ${key} track page answered ${tp.status}, not 200.` })
      continue
    }
    if (!first) {
      steps.push({ step: 'track', track: key, ok: false, url: trackUrl, says: `The ${key} track has no first lesson in the course data.` })
      continue
    }
    const lessonPath = `/learn/${COURSE_TENANT_SLUG}/${key}/${first.lesson.key}`
    if (!tp.text.includes(lessonPath)) {
      steps.push({ step: 'track', track: key, ok: false, url: trackUrl, says: `The ${key} track page does not link to its first lesson (${lessonPath}).` })
      continue
    }
    steps.push({ step: 'track', track: key, ok: true, url: trackUrl, says: `The ${key} track page answered and links to its first lesson.` })

    const lessonUrl = new URL(lessonPath, trackUrl).toString()
    const lp = await fetchPage(get, lessonUrl)
    if ('error' in lp || lp.status !== 200) {
      steps.push({ step: 'lesson', track: key, ok: false, url: lessonUrl,
        says: 'error' in lp ? `The ${key} first lesson did not answer: ${lp.error}.` : `The ${key} first lesson answered ${lp.status}, not 200.` })
      continue
    }
    if (!lp.text.includes(asHtml(first.lesson.title)) && !lp.text.includes(first.lesson.title)) {
      steps.push({ step: 'lesson', track: key, ok: false, url: lessonUrl, says: `The ${key} first lesson answered but does not show its title, "${first.lesson.title}".` })
      continue
    }
    steps.push({ step: 'lesson', track: key, ok: true, url: lessonUrl, says: `The ${key} first lesson shows "${first.lesson.title}".` })

    // "Where are you starting?" links each level's first lesson (decision 151): every one must open.
    for (const lv of liveLevels(t!)) {
      const lk = firstLessonOf(t!, lv.key)!
      if (lk === first.lesson.key) continue
      const title = lessonsOf(t!).find((l) => l.lesson.key === lk)!.lesson.title
      const url = new URL(`/learn/${COURSE_TENANT_SLUG}/${key}/${lk}`, trackUrl).toString()
      const lvp = await fetchPage(get, url)
      if ('error' in lvp || lvp.status !== 200) {
        steps.push({ step: 'level', track: key, ok: false, url,
          says: 'error' in lvp ? `The ${key} ${lv.title} first lesson did not answer: ${lvp.error}.` : `The ${key} ${lv.title} first lesson answered ${lvp.status}, not 200.` })
        continue
      }
      const shows = lvp.text.includes(asHtml(title)) || lvp.text.includes(title)
      steps.push({ step: 'level', track: key, ok: shows, url,
        says: shows ? `The ${key} ${lv.title} first lesson shows "${title}".` : `The ${key} ${lv.title} first lesson answered but does not show its title, "${title}".` })
    }
  }
  if (opts.tiles) await walkTiles(get, origin, entryBase, door.text, live, steps)
  return finish(steps)
}

/** Every tile's link, then every live track's lesson for it, each lesson page read once. */
async function walkTiles(get: PageGet, origin: string, entryBase: string, doorHtml: string, live: string[], steps: DoorStepResult[]) {
  const seen = new Map<string, boolean>()
  for (const tile of LEARN_TILES) {
    const href = tileDoorHref(tile.key)
    const url = new URL(href.split('#')[0], origin).toString()
    if (!doorHtml.includes(`href="${href}"`)) {
      steps.push({ step: 'tile', track: null, ok: false, url, says: `The door does not draw the ${tile.name} tile's link (${href}).` })
      continue
    }
    const dp = await fetchPage(get, url)
    if ('error' in dp || dp.status !== 200) {
      steps.push({ step: 'tile', track: null, ok: false, url,
        says: 'error' in dp ? `The door for the ${tile.name} tile did not answer: ${dp.error}.` : `The door for the ${tile.name} tile answered ${dp.status}, not 200.` })
      continue
    }
    for (const key of live) {
      const lesson = tileLessonIn(key, tile.key)
      if (!lesson) {
        steps.push({ step: 'tile', track: key, ok: false, url, says: `The ${key} track has no lesson for the ${tile.name} tile.` })
        continue
      }
      const lessonUrl = new URL(`${entryBase.replace(/\/$/, '')}/${COURSE_TENANT_SLUG}/${key}/${lesson.key}`, origin).toString()
      let shows = seen.get(lessonUrl)
      let says = ''
      if (shows === undefined) {
        const lp = await fetchPage(get, lessonUrl)
        if ('error' in lp || lp.status !== 200) {
          shows = false
          says = 'error' in lp ? `did not answer: ${lp.error}` : `answered ${lp.status}, not 200`
        } else {
          shows = lp.text.includes(asHtml(lesson.title)) || lp.text.includes(lesson.title)
          if (!shows) says = `answered but does not show its title, "${lesson.title}"`
        }
        seen.set(lessonUrl, shows)
      }
      steps.push({ step: 'tile', track: key, ok: shows, url: lessonUrl,
        says: shows ? `The ${tile.name} tile opens "${lesson.title}" on the ${key} track.` : `The ${tile.name} tile's lesson on the ${key} track ${says || 'did not open'}.` })
    }
  }
}

function finish(steps: DoorStepResult[]): DoorWalk {
  const failed = steps.filter((s) => !s.ok)
  return {
    ok: failed.length === 0,
    steps,
    says: failed.length === 0
      ? 'A signed-out visitor can go from the door to the first lesson of every live track, and to the first lesson of every level the starting check can place her at.'
      : failed.map((f) => f.says).join(' '),
  }
}
