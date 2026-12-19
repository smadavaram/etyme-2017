import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { watchDays, watchOpen, noticeDueOn, clientAskSays, personAskSays, rematch, supplierSays, DEFAULT_WATCH_DAYS } from '@/lib/end-date-watch'

/**
 * Whole-app item 517: the end-date watch opens from the contract's notice
 * period, asks the client and the person, and lines up the next role.
 */

const day = (s: string) => new Date(`${s}T00:00:00Z`)

describe('when the watch opens', () => {
  it('opens notice plus two weeks before the last day', () => {
    expect(watchDays(30)).toBe(44)
    expect(watchDays(90)).toBe(104)
  })
  it('keeps 56 days where the agreement names no notice period', () => {
    expect(watchDays(null)).toBe(DEFAULT_WATCH_DAYS)
    expect(watchDays(0)).toBe(56)
  })
  it('is open inside the window and shut outside it or after the end', () => {
    const end = day('2027-03-31')
    expect(watchOpen(end, 90, day('2026-12-17'))).toBe(true)
    expect(watchOpen(end, 30, day('2026-12-17'))).toBe(false)
    expect(watchOpen(end, 30, day('2027-02-20'))).toBe(true)
    expect(watchOpen(end, 30, day('2027-04-01'))).toBe(false)
  })
  it('names the day notice falls due, or none', () => {
    expect(noticeDueOn(day('2027-03-31'), 30)?.toISOString().slice(0, 10)).toBe('2027-03-01')
    expect(noticeDueOn(day('2027-03-31'), null)).toBeNull()
  })
})

describe('who is asked what', () => {
  it('asks the client to extend, backfill or let it end, with the notice day', () => {
    const a = clientAskSays({ personName: 'Ada Reyes', supplierName: 'Tapin', endDate: day('2027-03-31'), noticeDays: 30 })
    expect(a.title).toBe('Ending 2027-03-31: extend, backfill or let it end?')
    expect(a.body).toContain('Ada Reyes finishes on 2027-03-31')
    expect(a.body).toContain('Notice is due by 2027-03-01')
  })
  it('never names the members of a team line the client does not see', () => {
    const a = clientAskSays({ personName: null, supplierName: 'Tapin', endDate: day('2027-03-31'), noticeDays: null })
    expect(a.body).toContain('The team Tapin runs for you finishes')
    expect(a.body).not.toContain('Notice is due')
  })
  it('asks the person, and says nothing goes out without their yes', () => {
    const p = personAskSays({ clientName: 'Larkspur Health', endDate: day('2027-03-31') })
    expect(p.body).toContain('Nothing is sent anywhere until you say yes.')
  })
})

describe('the rematch', () => {
  const roles = [
    { id: 'r1', title: 'Data engineer', skills: ['Python', 'Spark'] },
    { id: 'r2', title: 'Java developer', skills: ['Java'] },
    { id: 'r3', title: 'BI analyst', skills: ['Power BI', 'SQL', 'Python'] },
  ]
  it('lists the supplier own open roles that fit, best first', () => {
    expect(rematch(['Python', 'Spark', 'SQL'], roles).map((r) => r.id)).toEqual(['r1', 'r3'])
  })
  it('finds nothing for somebody with no skills on record, and says so', () => {
    expect(rematch([], roles)).toEqual([])
    expect(supplierSays({ personName: 'Ada', clientName: 'X', daysLeft: 40, next: [] })).toContain('None of your open roles fits')
  })
})

describe('the nightly scan', () => {
  const src = readFileSync('src/app/api/cron/rolloff-scan/route.ts', 'utf8')
  it('reads the notice period from the agreement and opens each watch by it', () => {
    expect(src).toMatch(/msa: \{ select: \{ noticeDays: true \} \}/)
    expect(src).toMatch(/watchOpen\(c\.endDate!, c\.msa\?\.noticeDays \?\? null, now\)/)
  })
  it('asks the approver named on the contract first, and the person', () => {
    expect(src).toMatch(/c\.approverPersonId\s*\n?\s*\? \[c\.approverPersonId\]/)
    expect(src).toMatch(/ask: 'EXTEND_BACKFILL_OR_END'/)
    expect(src).toMatch(/ask: 'PUT_FORWARD_NEXT'/)
  })
  it('tells the supplier first, then the client, then the person', () => {
    expect(src.indexOf('supplierSays(')).toBeLessThan(src.indexOf('clientAskSays('))
    expect(src.indexOf('clientAskSays(')).toBeLessThan(src.indexOf('personAskSays('))
  })
})
