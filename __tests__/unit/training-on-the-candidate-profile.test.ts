import { describe, it, expect } from 'vitest'
import { personTraining, type RecordInput } from '@/lib/training/person-record'

const NOW = new Date('2026-12-12T12:00:00Z')
const base: RecordInput = { firmName: 'Brightmoor', firmSlug: 'brightmoor', assignments: [], enrollments: [], paths: [], certifications: [], shown: [] }

describe('her training on the firm’s record, as her profile shows it', () => {
  it('says nothing yet when nothing is on the record', () => {
    expect(personTraining(base, NOW).heading).toBe('Training · nothing yet')
  })

  it('counts what is assigned, in progress, finished and certified in one heading', () => {
    const t = personTraining({
      ...base,
      assignments: [{ title: 'Entry track', href: 'entry', assignedOn: '2026-12-01', completedOn: null }],
      enrollments: [{ courseTitle: 'Working in the AI era', trackKey: 'entry', status: 'IN_PROGRESS', enrolledAt: new Date('2026-12-02'), completedAt: null }],
      paths: [{ state: 'PROPOSED', sourceLabel: 'Job-ready: Data analyst', trackTitle: null, createdAt: new Date('2026-12-03'), completedAt: null, dueOn: null }],
      certifications: [{ title: 'SQL basics', issuedAt: new Date('2026-11-01'), expiresAt: null }],
    }, NOW)
    expect(t.counts).toEqual({ assigned: 2, inProgress: 1, finished: 0, certificates: 1 })
    expect(t.heading).toBe('Training · 2 assigned · 1 in progress · 1 certificate')
  })

  it('a path waits for the mentor until approved', () => {
    const t = personTraining({ ...base, paths: [{ state: 'PROPOSED', sourceLabel: 'Job-ready', trackTitle: null, createdAt: NOW, completedAt: null, dueOn: null }] }, NOW)
    expect(t.rows[0].badge).toBe('Waiting for the mentor')
  })

  it('an expired certificate says it lapsed', () => {
    const t = personTraining({ ...base, certifications: [{ title: 'Cloud', issuedAt: new Date('2025-01-01'), expiresAt: new Date('2026-01-01') }] }, NOW)
    expect(t.rows[0].badge).toBe('Certified, lapsed')
  })

  it('a finished track she showed at another firm appears with that firm’s name; one shown here is not counted twice', () => {
    const t = personTraining({
      ...base,
      enrollments: [{ courseTitle: 'Entry', trackKey: 'entry', status: 'COMPLETED', enrolledAt: new Date('2026-11-01'), completedAt: new Date('2026-11-20') }],
      shown: [
        { title: 'Entry', firmName: 'Brightmoor', firmSlug: 'brightmoor', completedAt: new Date('2026-11-20'), code: 'a' },
        { title: 'Non-IT', firmName: 'Oakfield', firmSlug: 'oakfield', completedAt: new Date('2026-10-01'), code: 'b' },
      ],
    }, NOW)
    expect(t.rows).toHaveLength(2)
    const other = t.rows.find((r) => r.kind === 'SHOWN')!
    expect(other.from).toBe('Oakfield')
    expect(other.href).toBe('/learn/oakfield/credential/b')
    expect(t.counts.finished).toBe(2)
  })

  it('open work comes before finished work', () => {
    const t = personTraining({
      ...base,
      assignments: [
        { title: 'Done one', href: 'entry', assignedOn: '2026-12-01', completedOn: '2026-12-10' },
        { title: 'Open one', href: 'non-it', assignedOn: '2026-11-01', completedOn: null },
      ],
    }, NOW)
    expect(t.rows.map((r) => r.title)).toEqual(['Open one', 'Done one'])
  })
})
