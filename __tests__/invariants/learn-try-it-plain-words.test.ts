/**
 * The try-it on "The model: where the words come from", as Sharath met it on
 * 2026-12-07: he typed "A model learned from Inventory excel sheet", was
 * refused in words he could not follow, and ruled: "if I cannot understand,
 * 99% won't". Each line below is one thing he saw, fixed.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { evaluateTryIt } from '@/lib/training/courses/try-it'
import { RUN_LABEL, TRY_CHECKS } from '@/lib/training/courses/lesson-ui'
import { trackOf } from '@/lib/training/courses/index'

const modelLesson = (track: string, key: string) =>
  trackOf(track)!.levels.flatMap((lv) => lv.chapters.flatMap((c) => c.lessons)).find((l) => l.key === key)!

const LESSONS = [
  ['it-upgrade', 'it-1-1-3'],
  ['entry', 'entry-1-1-3'],
  ['non-it', 'nonit-1-1-3'],
  ['kids', 'kids-1-1-3'],
] as const

describe('the question asks what the model learned from before anyone used it', () => {
  it('in every beginner course the question says the model learned before anyone asked it, so nobody answers with the shop’s own sheet', () => {
    for (const [t, k] of LESSONS.filter(([t]) => t !== 'kids')) expect(modelLesson(t, k).tryIt.prompt, k).toMatch(/^Finish the sentence in the box\. What did the model learn from, long before .+ asked it anything\?$/)
    expect(modelLesson('kids', 'kids-1-1-3').tryIt.prompt).toBe('Fill in the rest of the sentence. Before you ever typed a word to it, what did the model learn from?')
  })

  it('in every beginner course a wrong answer is told, in that course’s own words, that the model never saw the shop', () => {
    for (const [t, k] of LESSONS) {
      const r = evaluateTryIt(modelLesson(t, k), 'A model learned from the shop')
      expect(r.passed, k).toBe(false)
      expect(r.lines.find((l) => !l.ok)!.mine, k).toMatch(/never (saw|stood in|been inside) .*Maple Mart/)
    }
  })
})

describe('a wrong answer is answered in words about her mistake', () => {
  it('"A model learned from Inventory excel sheet" is refused with a line that says the model never saw the sheet, not a list of the words the checker looks for', () => {
    const r = evaluateTryIt(modelLesson('it-upgrade', 'it-1-1-3'), 'A model learned from Inventory excel sheet')
    expect(r.passed).toBe(false)
    const miss = r.lines.find((l) => !l.ok)!.mine!
    expect(miss).toContain('never saw Maple Mart’s stock sheet')
    expect(miss).not.toMatch(/"text"|"language"/)
  })

  it('an answer that says it learned from the internet, books or web pages is accepted, as well as from text', () => {
    const l = modelLesson('it-upgrade', 'it-1-1-3')
    for (const a of ['A model learned from the internet', 'A model learned from lots of books', 'A model learned from many web pages', 'A model learned from a great deal of text']) {
      expect(evaluateTryIt(l, a).passed, a).toBe(true)
    }
  })
})

describe('the screen never contradicts itself', () => {
  it('after a run the button reads Run again, never a green tick over a wrong answer, and the result asks for that same button', () => {
    expect(RUN_LABEL.done.word).toBe('Run again')
    expect(RUN_LABEL.done.icon).not.toBe('✓')
    const r = evaluateTryIt(modelLesson('it-upgrade', 'it-1-1-3'), 'A model learned from Inventory excel sheet')
    expect(r.output).toBe(`Not yet. Fix what is marked ✗ below. Change your answer and press ${RUN_LABEL.done.word}.`)
  })

  it('the result lines sit under "What we check in your answer:", and a failed one never reads "Not yet:" in front of the check it failed', () => {
    const shell = readFileSync('src/app/learn/_components/lesson-shell.tsx', 'utf8')
    expect(TRY_CHECKS).toBe('What we check in your answer:')
    expect(shell).toContain('{TRY_CHECKS}')
    expect(shell).not.toContain("'Not yet: '")
    expect(shell).toContain('>Try it yourself<')
  })
})
