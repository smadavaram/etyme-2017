import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { course } from '@/lib/training/courses/index'
import { threeHourMinutes, advancedMinutes, trackMinutes, THREE_HOUR_LEVELS } from '@/lib/training/courses/duration'

describe('AI from Zero in 3 Hours (decision 168, Pax 2026-12-06)', () => {
  it('Beginner plus Intermediate fit in 3 hours in every track', () => {
    const tracks = course().tracks.filter((t) => !t.placeholder)
    expect(tracks.length).toBeGreaterThan(0)
    for (const t of tracks) {
      expect(t.levels.length, t.key).toBeGreaterThanOrEqual(THREE_HOUR_LEVELS)
      expect(threeHourMinutes(t), t.key).toBeLessThanOrEqual(180)
      expect(threeHourMinutes(t) + advancedMinutes(t), t.key).toBe(trackMinutes(t))
    }
  })

  it('no learner-facing course text says the course needs no sign-in', () => {
    const files: string[] = []
    const walk = (d: string) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (/\.(tsx?|md)$/.test(f)) files.push(p) } }
    walk('src/app/learn'); walk('src/lib/training')
    const said = files.filter((f) => /Free, no sign-in|needs no sign-in|without signing in/i.test(readFileSync(f, 'utf8')))
    expect(said).toEqual([])
  })
})
