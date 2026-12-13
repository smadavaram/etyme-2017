import { describe, it, expect, vi } from 'vitest'
vi.mock('@/lib/db', () => ({ prisma: {} }))
import { maskedName, maskedProfile, titleWithoutName } from '@/lib/masked-profile'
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
