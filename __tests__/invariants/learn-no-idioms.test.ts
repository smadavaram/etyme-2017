import { describe, it, expect } from 'vitest'
import { COURSES, lessonsOf } from '@/lib/training/courses/index'
import type { Lesson } from '@/lib/training/courses/types'

const allOf = (l: Lesson): string => [
  l.title, l.intro, l.example.text, l.tryIt.prompt, l.tryIt.starter, l.tryIt.expected,
  ...l.tryIt.rules.map((r) => r.says), l.exercise.question, ...l.exercise.choices, l.exercise.reason,
].join('\n')

describe('Every course: plain words for a global reader', () => {
  it('no lesson uses the idiom short leash', () => {
    const found: string[] = []
    for (const course of COURSES) for (const track of course.tracks) {
      for (const { lesson } of lessonsOf(track)) if (/short leash/i.test(allOf(lesson))) found.push(lesson.key)
      for (const level of track.levels) if (/short leash/i.test([level.project.title, ...level.project.checklist].join('\n'))) found.push(level.project.key)
    }
    expect(found).toEqual([])
  })
})
