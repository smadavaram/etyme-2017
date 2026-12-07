import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'

/**
 * Found by the learner-flow walk (decision 168, 2026-12-07): the lesson keeps
 * a visitor's progress in the tab (sessionStorage), while the course page's
 * "Continue where you left off" and the learning home read the browser's
 * localStorage, which nothing writes. Continue always opened lesson 1.
 * Every reader of learner progress reads where the lesson writes it.
 * The walk itself is scripts/verify/learner-flow.mjs ("Continue opens the next lesson she has not done").
 */
const DIR = path.join(__dirname, '../../src/app/learn/_components')
const files = readdirSync(DIR).filter((f) => /\.tsx?$/.test(f)).map((f) => ({ f, text: readFileSync(path.join(DIR, f), 'utf8') }))

describe('signed-out learner progress has one home', () => {
  it('the lesson writes a visitor’s progress to the tab’s own storage', () => {
    const hook = files.find((x) => x.f === 'use-progress.ts')!
    expect(hook.text).toMatch(/sessionStorage\.setItem\(storageKey\(/)
  })

  it('no learn screen reads or writes progress in localStorage, where nothing is kept', () => {
    const wrong = files.filter((x) => /localStorage\.(get|set)Item\(storageKey\(/.test(x.text)).map((x) => x.f)
    expect(wrong).toEqual([])
  })

  it('the course page’s Continue reads the progress the lesson wrote', () => {
    const start = files.find((x) => x.f === 'start-track.tsx')!
    expect(start.text).toMatch(/sessionStorage\.getItem\(storageKey\(tenant, track\)\)/)
  })
})
