import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { scoreWithClaude, SCORE_NEVER_LIFTS_A_BLOCK, type MatchModelDeps, type RequirementData, type CandidateData } from '@/lib/match-engine'

vi.mock('@/lib/db', () => ({ prisma: {} }))

/**
 * Whole-app item 515: a hard filter before any score, and a score never
 * lifts a block. Stated once in the engine and held two ways here: the
 * engine sends only the people the rules kept, and an answer that names
 * anyone else is ignored.
 */

const REQ: RequirementData = {
  id: 'req1', title: 'Validation engineer', skills: ['GAMP 5'], location: 'Boston',
  billMin: 60, billMax: 90, months: 6, startDate: new Date('2026-12-01'), companyId: 'A',
  company: { kind: 'CLIENT', homeCurrency: 'USD' },
}
const cand = (n: number): CandidateData => ({
  consultantId: `c${n}`, personId: `p${n}`, personName: `Person Number${n}`, headline: null, skills: ['GAMP 5'],
  location: 'Boston', workAuth: null, rateFloor: null, availableFrom: new Date('2026-11-01'), listingCompanyId: 'F',
  listingTier: 'OWN', listingRateMin: null, listingRateMax: null, confirmedAt: null,
})

describe('a score never lifts a block', () => {
  it('is stated in the engine in plain words', () => {
    expect(SCORE_NEVER_LIFTS_A_BLOCK).toBe('A hard filter runs before any score, and a score never lifts a block.')
  })

  it('sends to scoring only the people the rules kept', () => {
    const src = readFileSync('src/lib/match-engine.ts', 'utf8')
    const run = src.slice(src.indexOf('export async function runMatchEngine'), src.indexOf('export const MATCH_PURPOSE'))
    expect(run).toMatch(/const candidates = sifted\.kept/)
    expect(run).toMatch(/scoreWithClaude\(requirement, candidates,/)
    // Nothing else is handed to the scorer.
    expect(run.match(/scoreWithClaude\(/g)).toHaveLength(1)
  })

  it('ignores an answer that ranks somebody who was never sent', async () => {
    const d: MatchModelDeps = {
      modelOn: async () => true,
      keySet: () => true,
      actorFor: async () => 'person1',
      record: vi.fn(async () => 'run') as any,
      call: async () => ({
        text: '[{"idx":0,"score":40,"confidence":"LOW","factors":[],"basis":"ok","unknowns":null},' +
          '{"idx":7,"score":99,"confidence":"HIGH","factors":[],"basis":"the best one","unknowns":null}]',
        model: 'test-model',
      }),
    }
    const r = await scoreWithClaude(REQ, [cand(0)], 5, 1, { deps: d })
    expect(r.map((m) => m.consultantId)).toEqual(['c0'])
    expect(r[0].score).toBe(40)
  })
})
