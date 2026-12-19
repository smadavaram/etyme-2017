import { describe, it, expect } from 'vitest'
import { firmsOnboardingHer, paperOnCard } from '@/lib/candidate-onboarding/onboarding-papers'
import { docsOnCard } from '@/lib/candidate-onboarding/her-documents'

const ask = (companyId: string, name: string, listings: { companyId: string; state: string; revokedAt: Date | null }[]) =>
  ({ companyId, company: { name }, consultant: { listings } })

function fakeDb(rows: ReturnType<typeof ask>[], seen: any[] = []) {
  return { onboardingAsk: { findMany: async (q: any) => { seen.push(q); return rows } } } as any
}

describe('firmsOnboardingHer: where a paper she files during onboarding goes', () => {
  it('reads only asks she accepted, for her own person', async () => {
    const seen: any[] = []
    await firmsOnboardingHer('p1', fakeDb([], seen))
    expect(seen[0].where).toEqual({ acceptedAt: { not: null }, consultant: { personId: 'p1' } })
  })
  it('a firm holding her bench yes gets it', async () => {
    const out = await firmsOnboardingHer('p1', fakeDb([ask('f1', 'Firm One', [{ companyId: 'f1', state: 'GRANTED', revokedAt: null }])]))
    expect(out).toEqual([{ id: 'f1', name: 'Firm One' }])
  })
  it('a bench yes she took back sends nothing', async () => {
    const out = await firmsOnboardingHer('p1', fakeDb([ask('f1', 'Firm One', [{ companyId: 'f1', state: 'GRANTED', revokedAt: new Date() }])]))
    expect(out).toEqual([])
  })
  it('a listing she has not granted sends nothing', async () => {
    for (const state of ['INVITED', 'DECLINED']) {
      const out = await firmsOnboardingHer('p1', fakeDb([ask('f1', 'Firm One', [{ companyId: 'f1', state, revokedAt: null }])]))
      expect(out).toEqual([])
    }
  })
  it("another firm's listing does not count for this firm", async () => {
    const out = await firmsOnboardingHer('p1', fakeDb([ask('f1', 'Firm One', [{ companyId: 'f2', state: 'GRANTED', revokedAt: null }])]))
    expect(out).toEqual([])
  })
})

describe('paperOnCard: what the firm card shows of a paper', () => {
  const p = { id: 'd1', examinedAt: null, template: { name: 'Professional license' } }
  it('id', () => expect(paperOnCard(p).id).toBe('d1'))
  it('name', () => expect(paperOnCard(p).name).toBe('Professional license'))
  it('examined', () => {
    expect(paperOnCard(p).examined).toBe(false)
    expect(paperOnCard({ ...p, examinedAt: new Date() }).examined).toBe(true)
  })
  it('url is the logged paperwork door, never the bytes', () => expect(paperOnCard(p).url).toBe('/api/documents/d1/file'))
  it('carries nothing else', () => expect(Object.keys(paperOnCard(p)).sort()).toEqual(['examined', 'id', 'name', 'url']))
})

describe('docsOnCard papers', () => {
  const card = { id: 'd1', name: 'Certification', examined: false, url: '/api/documents/d1/file' }
  it('before her yes the card shows nothing, papers included', () => {
    expect(docsOnCard('ASKED', { section1CompletedAt: null, consentAt: null, papers: [card] })).toBeNull()
    expect(docsOnCard('NOT_ASKED', { section1CompletedAt: null, consentAt: null, papers: [card] })).toBeNull()
  })
  it('after her yes the card carries her papers', () => {
    expect(docsOnCard('ACCEPTED', { section1CompletedAt: null, consentAt: null, papers: [card] })?.papers).toEqual([card])
  })
  it('no papers is an empty list', () => {
    expect(docsOnCard('ACCEPTED', { section1CompletedAt: null, consentAt: null })?.papers).toEqual([])
  })
})
