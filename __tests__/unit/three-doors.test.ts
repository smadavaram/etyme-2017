import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import {
  sectionsShown, confirmedTracks, publicPodCard, pipelineStages, portalSuppliers, supplierStanding, doorsOf,
  SECTION_CONSENT_FROM,
} from '@/lib/public-site/three-doors'

/** Decision 170: the three doors (agency, vendor portal, resume portal), their pure rules. */

const none = { showSkillsAt: null, showCompletionsAt: null, showPlacementsAt: null }
const day = new Date('2026-12-07T10:00:00Z')
const levels = () => ['simple', 'medium', 'complex']
const graded = (levelKey: string, status: string, score: number | null) => ({ trackKey: 'non-it', levelKey, status, score, passMark: 70 })

describe('the resume portal shows only what she said yes to', () => {
  it('a new page shows no section until she turns one on: private is the default', () => {
    expect(sectionsShown({ ...none, pageLiveAt: day })).toEqual([])
  })
  it('each section shows only while its own yes is stamped', () => {
    expect(sectionsShown({ ...none, showSkillsAt: day, pageLiveAt: day })).toEqual(['skills'])
    expect(sectionsShown({ showSkillsAt: day, showCompletionsAt: day, showPlacementsAt: null, pageLiveAt: day })).toEqual(['skills', 'completions'])
  })
  it('a page she turned on before section consent keeps every section until she changes one', () => {
    const before = new Date(SECTION_CONSENT_FROM.getTime() - 86_400_000)
    expect(sectionsShown({ ...none, pageLiveAt: before })).toEqual(['skills', 'completions', 'placements'])
    expect(sectionsShown({ ...none, showSkillsAt: day, pageLiveAt: before })).toEqual(['skills'])
  })
})

describe('a resume shows only completions a person confirmed (decision 168)', () => {
  const finished = [{ trackKey: 'non-it', completedAt: day }]
  it('a track counts when every level project was confirmed by a person with a passing score', () => {
    expect(confirmedTracks(finished, levels().map((l) => graded(l, 'CONFIRMED', 85)), levels)).toEqual(['non-it'])
  })
  it('an agent grade alone, a returned project or a failing score does not count', () => {
    expect(confirmedTracks(finished, [graded('simple', 'CONFIRMED', 90), graded('medium', 'AGENT_GRADED', 95), graded('complex', 'CONFIRMED', 90)], levels)).toEqual([])
    expect(confirmedTracks(finished, [graded('simple', 'CONFIRMED', 90), graded('medium', 'RETURNED', null), graded('complex', 'CONFIRMED', 90)], levels)).toEqual([])
    expect(confirmedTracks(finished, [graded('simple', 'CONFIRMED', 90), graded('medium', 'CONFIRMED', 60), graded('complex', 'CONFIRMED', 90)], levels)).toEqual([])
  })
  it('a completion stamped with no grading at all is not shown', () => {
    expect(confirmedTracks(finished, [], levels)).toEqual([])
  })
})

describe('an agency lists a team only with its yes, and never names a member or a rate', () => {
  const pod = {
    name: 'Data team', description: 'Pipelines and reports', archivedAt: null, publicListedAt: day,
    roles: [
      { title: 'Data engineer', headcount: 2, skills: ['Python', 'SQL'], members: [{ id: 'm1', name: 'Asha', rateCents: 9000 }] },
      { title: 'Analyst', headcount: 1, skills: ['SQL', 'Tableau'], members: [] },
    ],
  }
  it('a team the firm did not list, or archived, is not shown', () => {
    expect(publicPodCard({ ...pod, publicListedAt: null })).toBeNull()
    expect(publicPodCard({ ...pod, archivedAt: day })).toBeNull()
  })
  it('a listed team shows its skills and open seats, and no member name or rate', () => {
    const card = publicPodCard(pod)!
    expect(card.skills).toEqual(['Python', 'SQL', 'Tableau'])
    expect(card.openSeats).toBe(2)
    expect(card.teamSize).toBe(3)
    const text = JSON.stringify(card)
    expect(text).not.toContain('Asha')
    expect(text).not.toMatch(/rate/i)
  })
})

describe('a vendor portal reads counts and its own suppliers, never a rate', () => {
  it('who was put forward is counted by the stages a program manager acts on', () => {
    const p = pipelineStages([{ status: 'SUBMITTED' }, { status: 'SENT' }, { status: 'INTERVIEW' }, { status: 'PLACED' }, { status: 'NOT_SELECTED' }])
    expect(Object.fromEntries(p.map((s) => [s.stage, s.count]))).toEqual({ submitted: 2, interviewing: 1, offered: 0, placed: 1, closed: 1 })
    expect(JSON.stringify(p)).not.toMatch(/rate|supplier/i)
  })
  it('its suppliers are listed once each, by name, never ranked by who owns them', () => {
    expect(portalSuppliers([{ id: 'b', name: 'Brightmoor' }, { id: 'a', name: 'Atlas' }, { id: 'b', name: 'Brightmoor' }])).toEqual([
      { id: 'a', name: 'Atlas' }, { id: 'b', name: 'Brightmoor' },
    ])
  })
  it('a supplier’s standing counts only insurance that passed and has not run out', () => {
    const now = new Date('2026-12-07')
    expect(supplierStanding([
      { type: 'INSURANCE_GL', status: 'CLEAR', expiresAt: new Date('2027-06-01') },
      { type: 'INSURANCE_WC', status: 'CLEAR', expiresAt: new Date('2026-01-01') },
      { type: 'INSURANCE_EO', status: 'PENDING', expiresAt: null },
      { type: 'I9', status: 'CLEAR', expiresAt: null },
    ], now)).toEqual({ onFile: 1, of: 4, current: true })
    expect(supplierStanding([], now).current).toBe(false)
  })
})

describe('one tenant may hold two doors', () => {
  it('a firm that sells and buys holds the agency door and the vendor portal', () => {
    expect(doorsOf({ sells: true, buys: true })).toEqual(['agency', 'vendorPortal'])
    expect(doorsOf({ sells: false, buys: true })).toEqual(['vendorPortal'])
  })
})

describe('the doors are party-first: Etyme is invisible', () => {
  const files = ['src/app/site/door-kit.tsx', 'src/app/portal/[slug]/page.tsx', 'src/app/portal/[slug]/book-view.tsx', 'src/app/c/[slug]/page.tsx']
  it('no door draws in Etyme’s palette, cream canvas or serif', () => {
    for (const f of files) {
      const src = readFileSync(f, 'utf8')
      expect(src, f).not.toMatch(/#5228FF|#4421D6|#F0EEE6|#FBFAF7|Iowan|font-serif|bg-etyme-canvas/i)
    }
  })
  it('the portal and resume readers select no rate and no firm below a client’s supplier', () => {
    const src = readFileSync('src/lib/public-site/three-doors-db.ts', 'utf8')
    expect(src).not.toMatch(/rateCents|billRate|payRate|endClientCompany|subVendor/)
  })
})
