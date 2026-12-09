/**
 * walk-timesheet fills the day boxes by their day's full name (Monday..Sunday).
 * Decision 205: the screen does the job the walk asks of it.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'

const ts = readFileSync(join(process.cwd(), 'src/app/dashboard/timesheets/page.tsx'), 'utf8')

describe('the worker’s week names each day box in full', () => {
  it('each day box is labelled with the full weekday name and the date', () => {
    expect(ts).toContain('aria-label={`Hours on ${head.day} ${head.date}`}')
  })
  it('the full weekday name is read in long form, in UTC, so Monday is never Sunday', () => {
    expect(ts).toContain("day: d.toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' })")
  })
  it('Monday 2026-11-30 reads as Monday in long form', () => {
    expect(new Date('2026-11-30T00:00:00Z').toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' })).toBe('Monday')
  })
})
