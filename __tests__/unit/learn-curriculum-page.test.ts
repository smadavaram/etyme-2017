import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { course, lessonsOf } from '@/lib/training/courses/index'
import {
  lessonMinutes, chapterMinutes, levelMinutes, trackMinutes, aboutTime, readingWords,
  READING_WORDS_PER_MINUTE, TRY_IT_MINUTES, EXERCISE_MINUTES,
} from '@/lib/training/courses/duration'

const tracks = course().tracks.filter((t) => !t.placeholder)

describe('the course page shows the whole course with lesson lengths (decision 168)', () => {
  it('every lesson has a computed length of at least the try-it and exercise allowance plus a minute', () => {
    for (const t of tracks) for (const { lesson } of lessonsOf(t)) {
      const m = lessonMinutes(lesson)
      expect(Number.isInteger(m), lesson.key).toBe(true)
      expect(m, lesson.key).toBeGreaterThanOrEqual(1 + TRY_IT_MINUTES + EXERCISE_MINUTES)
    }
  })

  it('a lesson length is read from its words, so longer reading makes a longer lesson', () => {
    const l = lessonsOf(tracks[0])[0].lesson
    const longer = { ...l, intro: `${l.intro} ${'word '.repeat(READING_WORDS_PER_MINUTE * 3)}` }
    expect(readingWords(longer)).toBeGreaterThan(readingWords(l))
    expect(lessonMinutes(longer)).toBeGreaterThan(lessonMinutes(l))
  })

  it('chapter, level and track totals equal the sum of their lessons', () => {
    for (const t of tracks) {
      let trackSum = 0
      for (const lv of t.levels) {
        let levelSum = 0
        for (const c of lv.chapters) {
          const sum = c.lessons.reduce((n, l) => n + lessonMinutes(l), 0)
          expect(chapterMinutes(c), c.key).toBe(sum)
          levelSum += sum
        }
        expect(levelMinutes(lv), lv.key).toBe(levelSum)
        trackSum += levelSum
      }
      expect(trackMinutes(t), t.key).toBe(trackSum)
    }
  })

  it('the page lists every lesson of the track exactly once, with each level\'s project', () => {
    const src = readFileSync('src/app/learn/_components/curriculum.tsx', 'utf8')
    expect(src).toMatch(/track\.levels\.map/)
    expect(src).toMatch(/lv\.chapters\.map/)
    expect(src).toMatch(/c\.lessons\.map/)
    expect(src).toMatch(/lv\.project/)
    for (const t of tracks) {
      const keys = t.levels.flatMap((lv) => lv.chapters.flatMap((c) => c.lessons.map((l) => l.key)))
      expect(new Set(keys).size, t.key).toBe(keys.length)
      expect(keys.length, t.key).toBe(lessonsOf(t).length)
    }
  })

  it('a signed-out visitor sees the course page: it is server-rendered and asks for no session', () => {
    const page = readFileSync('src/app/learn/[tenant]/[track]/page.tsx', 'utf8')
    expect(page).toMatch(/<Curriculum tenant=\{tenant\} track=\{t\} \/>/)
    const comp = readFileSync('src/app/learn/_components/curriculum.tsx', 'utf8')
    expect(comp).not.toMatch(/'use client'/)
    expect(comp).not.toMatch(/getServerSession|auth\(/)
    expect(page).not.toMatch(/getServerSession|redirect\(['"`]\/login/)
  })

  it('times read as an online course says them', () => {
    expect(aboutTime(7)).toBe('about 7 min')
    expect(aboutTime(60)).toBe('about 1 h')
    expect(aboutTime(85)).toBe('about 1 h 25 min')
  })
})
