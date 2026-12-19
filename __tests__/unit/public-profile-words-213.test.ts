import { describe, it, expect } from 'vitest'
import { availabilityOf, readableDate, readableSkill } from '@/lib/consultant-portfolio'

describe('a public profile reads in people’s words (decision 213)', () => {
  const now = new Date('2026-12-12T00:00:00Z')
  it('says an engagement ends on "Feb 10, 2027", never the machine date 2027-02-10', () => {
    const line = availabilityOf(null, [{ endedAt: new Date('2027-02-10T00:00:00Z') } as never], now)
    expect(line).toContain('On an engagement until Feb 10, 2027')
    expect(line).not.toMatch(/\d{4}-\d{2}-\d{2}/)
  })
  it('says a future start as "Available from Jan 5, 2027."', () => {
    expect(availabilityOf(new Date('2027-01-05T00:00:00Z'), [], now)).toBe('Available from Jan 5, 2027.')
    expect(readableDate(new Date('2027-02-10T00:00:00Z'))).toBe('Feb 10, 2027')
  })
  it('title-cases a skill typed in raw capitals and keeps a short acronym', () => {
    expect(readableSkill('INTEGRATION')).toBe('Integration')
    expect(readableSkill('SQL')).toBe('SQL')
    expect(readableSkill('Kubernetes')).toBe('Kubernetes')
  })
})
