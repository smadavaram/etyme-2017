import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'

const dir = 'src/lib/training/courses'
const src = readdirSync(dir).filter((f) => f.endsWith('.ts')).map((f) => readFileSync(`${dir}/${f}`, 'utf8')).join('\n')

describe('a try-it check says what it actually checks (PAC review, 2026-12-04)', () => {
  it('a check that looks for a question mark says so, so "Not yet" never reads as "it is not a question"', () => {
    const labels = [...src.matchAll(/kind: 'contains', value: '\?', says: '([^']*)'/g)].map((m) => m[1])
    expect(labels.length).toBeGreaterThan(0)
    for (const l of labels) expect(l).toBe('It ends with a question mark.')
  })
  it('the first IT exercise sets the scene in plain words, never "the short milk"', () => {
    expect(src).not.toMatch(/the short milk/)
  })
})
