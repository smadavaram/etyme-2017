import { describe, it, expect, vi } from 'vitest'
vi.mock('@/lib/db', () => ({ prisma: {} }))
import { maskedName, maskedProfile, titleWithoutName, revealStands, chainsOpen, sentenceWithoutName, withoutName } from '@/lib/masked-profile'
import { shownTo, type PoolEntry } from '@/lib/match-pool'

const her = { name: 'Rhea Calloway', headline: 'SAP SuccessFactors consultant', skills: ['SuccessFactors', 'Payroll'], location: 'Austin, TX', workAuth: 'H1B' }

describe('her profile stays masked until her yes (decision 215)', () => {
  it('names her by the firm she comes through, never by her name', () => {
    expect(maskedName('Pinnacle Resourcing')).toBe('A consultant at Pinnacle Resourcing')
  })

  it('keeps her title and skills, and drops her name, place and work authorization', () => {
    const m = maskedProfile(her, 'Pinnacle Resourcing')
    expect(m).toEqual({ name: 'A consultant at Pinnacle Resourcing', headline: 'SAP SuccessFactors consultant', skills: ['SuccessFactors', 'Payroll'], location: null, workAuth: null })
    expect(JSON.stringify(m)).not.toContain('Rhea')
    expect(JSON.stringify(m)).not.toContain('Austin')
    expect(JSON.stringify(m)).not.toContain('H1B')
  })

  it('drops a title that carries her name', () => {
    expect(titleWithoutName('Rhea Calloway, payroll lead', 'Rhea Calloway')).toBeNull()
    expect(titleWithoutName('calloway consulting payroll', 'Rhea Calloway')).toBeNull()
    expect(titleWithoutName('Payroll lead', 'Rhea Calloway')).toBe('Payroll lead')
    expect(titleWithoutName('   ', 'Rhea Calloway')).toBeNull()
    expect(titleWithoutName(null, 'Rhea Calloway')).toBeNull()
  })

  it('a name part inside another word is no match', () => {
    expect(titleWithoutName('Ann Arbor analyst', 'An Li')).toBe('Ann Arbor analyst')
  })
})

describe('a match shown masked', () => {
  const entry = (over: Partial<PoolEntry> = {}): PoolEntry => ({
    personId: 'p1', consultantId: 'c1', name: 'Rhea Calloway', reach: 'PANEL', employee: false,
    firmId: 'f1', firmName: 'Pinnacle Resourcing', rateMin: 9000, rateMax: 10000, since: new Date(0), standing: null,
    consultant: { headline: 'Payroll lead', skills: ['Payroll'], location: 'Austin, TX', workAuth: 'H1B', availableFrom: null } as never,
    ...over,
  })
  const match = { factors: [{ label: 'Skills', value: 'Payroll', weight: 1, detail: 'Rhea Calloway has run payroll' }], basis: 'Rhea Calloway fits', unknowns: 'Whether Rhea Calloway relocates' } as never

  it('from a supplier, before her yes: title, skills and free date, no name, place or work authorization', () => {
    const s = shownTo(entry(), match, { buyer: true, masked: true })
    expect(s).toMatchObject({ name: null, headline: 'Payroll lead', skills: ['Payroll'], location: null, workAuth: null, rate: null })
    expect(JSON.stringify(s)).not.toContain('Rhea')
  })

  it('after her yes, read as before', () => {
    const s = shownTo(entry(), match, { buyer: true, masked: false })
    expect(s).toMatchObject({ name: 'Rhea Calloway', location: 'Austin, TX', workAuth: 'H1B' })
  })

  it('a firm\'s own people are never masked to it', () => {
    const s = shownTo(entry({ reach: 'OWN' }), match, { buyer: false, masked: true })
    expect(s.name).toBe('Rhea Calloway')
  })

  it('a prime reads the supplier\'s rate on a masked row, a buyer never', () => {
    expect(shownTo(entry({ reach: 'TRADING' }), match, { buyer: false, masked: true }).rate).toEqual({ min: 9000, max: 10000 })
    expect(shownTo(entry({ reach: 'TRADING' }), match, { buyer: true, masked: true }).rate).toBeNull()
  })
})

describe('the reveal lasts for the life of the submission chain', () => {
  const hop = (id: string, status: string, parent: string | null = null) => ({ id, status, parentSubmissionId: parent })
  const world = (hops: ReturnType<typeof hop>[]) => {
    const byId = new Map(hops.map((h) => [h.id, h]))
    const childrenOf = new Map<string, string[]>()
    for (const h of hops) if (h.parentSubmissionId) childrenOf.set(h.parentSubmissionId, [...(childrenOf.get(h.parentSubmissionId) ?? []), h.id])
    return { byId, childrenOf }
  }

  it('stands while the hop runs, and closes when it ends', () => {
    const w = world([hop('a', 'SUBMITTED')])
    expect(revealStands('a', w.byId, w.childrenOf)).toBe(true)
    for (const end of ['REJECTED', 'WITHDRAWN', 'NOT_SELECTED']) {
      const e = world([hop('a', end)])
      expect(revealStands('a', e.byId, e.childrenOf)).toBe(false)
    }
  })

  it('a placed hop still stands: she works there', () => {
    const w = world([hop('a', 'PLACED')])
    expect(revealStands('a', w.byId, w.childrenOf)).toBe(true)
  })

  it('closes when a hop before it ends', () => {
    const w = world([hop('a', 'WITHDRAWN'), hop('b', 'SUBMITTED', 'a')])
    expect(revealStands('b', w.byId, w.childrenOf)).toBe(false)
  })

  it('where it went on, stands while some hop after it runs, and closes when all have ended', () => {
    const live = world([hop('a', 'SUBMITTED'), hop('b', 'REJECTED', 'a'), hop('c', 'SHORTLISTED', 'a')])
    expect(revealStands('a', live.byId, live.childrenOf)).toBe(true)
    const done = world([hop('a', 'SUBMITTED'), hop('b', 'REJECTED', 'a'), hop('c', 'NOT_SELECTED', 'a')])
    expect(revealStands('a', done.byId, done.childrenOf)).toBe(false)
  })

  it('loads the chain up and down and answers per hop', async () => {
    const rows = [hop('a', 'SUBMITTED'), hop('b', 'SUBMITTED', 'a'), hop('c', 'REJECTED', 'b'), hop('x', 'SUBMITTED')]
    const db = {
      submission: {
        findMany: async (args: any) => {
          const w = args.where
          if (w.id) return rows.filter((r) => w.id.in.includes(r.id))
          return rows.filter((r) => r.parentSubmissionId && w.parentSubmissionId.in.includes(r.parentSubmissionId))
        },
      },
    }
    const open = await chainsOpen(['b', 'x'], db)
    expect([...open].sort()).toEqual(['x'])
  })
})

describe('the scorer’s sentences, read by a buyer before her yes', () => {
  const mask = maskedName('Pinnacle Resourcing')
  it('takes her whole name and each part of it out', () => {
    expect(sentenceWithoutName('Tamsin Okoro knows Workday; Okoro was free in May; tamsin has led two rollouts', 'Tamsin Okoro', mask))
      .toBe(`${mask} knows Workday; ${mask} was free in May; ${mask} has led two rollouts`)
  })
  it('leaves words that only contain her name alone', () => {
    expect(sentenceWithoutName('Tamsinate skills', 'Tamsin Okoro', mask)).toBe('Tamsinate skills')
  })
  it('never cuts the firm name it puts in her place', () => {
    expect(sentenceWithoutName('Ada Pinnacle fits', 'Ada Pinnacle', mask)).toBe(`${mask} fits`)
  })
  it('reaches every sentence in a list of factors', () => {
    const f = [{ label: 'Skills', says: 'Tamsin covers 4 of 5' }, { label: 'Rate', score: 3 }]
    expect(withoutName(f, 'Tamsin Okoro', mask)).toEqual([{ label: 'Skills', says: `${mask} covers 4 of 5` }, { label: 'Rate', score: 3 }])
  })
})
