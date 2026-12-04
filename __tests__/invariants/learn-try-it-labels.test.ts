import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'

const dir = 'src/lib/training/courses'
const src = readdirSync(dir).filter((f) => f.endsWith('.ts')).map((f) => readFileSync(`${dir}/${f}`, 'utf8')).join('\n')

describe('a try-it check says what it actually checks (PAC review, 2026-12-04)', () => {
  it('no check looks only for a question mark: a question is checked as a question', () => {
    expect(src).not.toMatch(/kind: 'contains', value: '\?'/)
    expect(src).toMatch(/kind: 'isQuestion'/)
  })
  it('the first IT exercise sets the scene in plain words, never "the short milk"', () => {
    expect(src).not.toMatch(/the short milk/)
  })
})

import { evaluateTryIt, isQuestion } from '@/lib/training/courses/try-it'
import { trackOf } from '@/lib/training/courses/index'

describe('the opening try-it tells the truth for what was typed (Sharath, on his phone, 2026-12-04)', () => {
  const lesson = trackOf('it-upgrade')!.levels[0].chapters[0].lessons[0]
  const lines = (input: string) => evaluateTryIt(lesson, input).lines.map((l) => `${l.ok ? 'Yes' : 'Not yet'}: ${l.text}`)

  it('"Where is the store located" is a question of five words, so both lines say Yes', () => {
    expect(lines('Where is the store located')).toEqual(['Yes: It is a question.', 'Yes: It has at least five words.'])
  })
  it('a real question passes with or without a question mark', () => {
    for (const q of ['Where is the store located', 'Where is the store located?', 'Can you list my milk orders', 'how many cartons came today']) expect(isQuestion(q)).toBe(true)
  })
  it('a statement is not a question unless it ends with a question mark', () => {
    expect(isQuestion('The milk is short today')).toBe(false)
    expect(isQuestion('The milk is short today?')).toBe(true)
  })
  it('four words fail the five-word line and five pass it, counted by words, not spaces', () => {
    expect(lines('Where is the store')[1]).toBe('Not yet: It has at least five words.')
    expect(lines('  Where   is the   store located  ')[1]).toBe('Yes: It has at least five words.')
  })
  it('empty input asks for text first and passes nothing', () => {
    const r = evaluateTryIt(lesson, '   ')
    expect(r.passed).toBe(false)
    expect(r.lines).toEqual([{ ok: false, text: 'Type something first, then press Run.' }])
  })
})

describe('a question addressed to somebody is still a question', () => {
  it('"Milo, may I swap the shift" is a question, with or without its mark, and "Milo, I swapped the shift" is not', () => {
    expect(isQuestion('Milo, may I swap Nia and Sam on Saturday? Say yes to go ahead.')).toBe(true)
    expect(isQuestion('Milo, may I swap Nia and Sam on Saturday')).toBe(true)
    expect(isQuestion('Milo, I swapped the shift.')).toBe(false)
  })
})
