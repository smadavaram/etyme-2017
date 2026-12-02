/**
 * "Send who is available" on Our bench (D-005 a): what the control draws, says and sends.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'
import { OUTREACH_SWITCH_HREF, benchAsk, keptLine, raisedSays, whoIsAvailableShows } from '@/app/dashboard/bench/who-is-available-rules'
import { outreachNotYours } from '@/lib/outreach/rules-of-access'
import { benchAudienceRefusal } from '@/lib/outreach/bench-letter-rules'

const reads = ['vendors.read']
const root = join(__dirname, '..', '..', 'src')

describe('who sees the Send who is available control', () => {
  it('a seat at a selling firm that reads suppliers and customers, with Outreach on, sees the control', () => {
    expect(whoIsAvailableShows({ permissions: reads, companyKind: 'VENDOR', pluginsOn: ['OUTREACH'] })).toBe('CONTROL')
  })
  it('a client seat never sees the control, because a client sends no outreach', () => {
    expect(whoIsAvailableShows({ permissions: reads, companyKind: 'CLIENT', pluginsOn: ['OUTREACH'] })).toBe('NONE')
  })
  it('a seat that does not read suppliers and customers never sees the control', () => {
    expect(whoIsAvailableShows({ permissions: ['consultants.read'], companyKind: 'VENDOR', pluginsOn: ['OUTREACH'] })).toBe('NONE')
  })
  it('the control is drawn exactly where the route’s own door lets the seat in', () => {
    const cases = [
      { permissions: reads, companyKind: 'VENDOR' }, { permissions: reads, companyKind: 'CLIENT' },
      { permissions: [], companyKind: 'VENDOR' }, { permissions: reads, companyKind: 'GSI' }, { permissions: reads, companyKind: 'MSP' },
    ]
    for (const c of cases) {
      const routeTakes = outreachNotYours({ permissions: c.permissions, company: { kind: c.companyKind } }) === null
      expect(whoIsAvailableShows({ ...c, pluginsOn: ['OUTREACH'] }) === 'CONTROL').toBe(routeTakes)
    }
  })
  it('where Outreach is off the screen says so and links to where the Owner switches it on', () => {
    expect(whoIsAvailableShows({ permissions: reads, companyKind: 'VENDOR', pluginsOn: [] })).toBe('SWITCHED_OFF')
    expect(OUTREACH_SWITCH_HREF).toBe('/dashboard/settings?tab=company')
    const settings = readFileSync(join(root, 'app/dashboard/settings/page.tsx'), 'utf8')
    expect(settings).toMatch(/'Company'/)
    expect(settings).toMatch(/<PluginsPanel \/>/)
  })
})

describe('what the control says', () => {
  it('the draft line says how many people on the bench are kept to the firm', () => {
    expect(keptLine({ says: null, onBench: 5, shown: 3, kept: 2 })).toBe('On your bench today: 5. In the letter: 3. Kept to your firm: 2.')
  })
  it('an empty bench shows the route’s own sentence instead of a count', () => {
    expect(keptLine({ says: 'Nobody is on your bench today.', onBench: 0, shown: 0, kept: 0 })).toBe('Nobody is on your bench today.')
  })
  it('after the batch is raised the sentence says a card waits for a yes and who decides, and never says a letter went', () => {
    const s = raisedSays({ contacts: 4, held: 1 })
    expect(s).toMatch(/card now waits for a yes from your Account Manager, or the Owner/)
    expect(s).not.toMatch(/\b(sent|went|emailed|delivered)\b/i)
  })
})

describe('what the control sends', () => {
  it('the ask always carries the audience the route refuses without', () => {
    const a = benchAsk('ALL_SUPPLIERS', { subject: 'S', body: 'B' }, { subject: 'S', body: 'B' })
    expect(a).toEqual({ audience: 'ALL_SUPPLIERS' })
    expect(benchAudienceRefusal(a)).toBeNull()
  })
  it('a subject or letter the person changed is sent, and an unchanged one is left to the server’s draft', () => {
    expect(benchAsk('ALL_CUSTOMERS', { subject: 'New', body: 'B' }, { subject: 'S', body: 'B' })).toEqual({ audience: 'ALL_CUSTOMERS', subject: 'New' })
  })
  it('the ask never names a person, so the firms-only rule never refuses it', () => {
    for (const w of ['ALL_CUSTOMERS', 'ALL_SUPPLIERS'] as const) {
      const a = benchAsk(w, { subject: 'x', body: 'y' }, { subject: null, body: null })
      expect(Object.keys(a).sort()).toEqual(['audience', 'body', 'subject'])
      expect(benchAudienceRefusal(a)).toBeNull()
    }
  })
})

describe('the screen and its route agree', () => {
  const screen = readFileSync(join(root, 'app/dashboard/bench/who-is-available.tsx'), 'utf8')
  const page = readFileSync(join(root, 'app/dashboard/bench/page.tsx'), 'utf8')
  it('every field the route refuses without, the screen sends: the audience, from a choice of customers or suppliers', () => {
    expect(screen).toMatch(/benchAsk\(audience/)
    expect(screen).toMatch(/new URLSearchParams\(\{ audience \}\)/)
  })
  it('the Bench page draws the control from the seat’s permissions, company kind and plugins', () => {
    expect(page).toMatch(/<WhoIsAvailable permissions=\{session\.permissions\} companyKind=\{session\.company\?\.kind\} pluginsOn=\{session\.company\?\.pluginsOn\} \/>/)
  })
  it('the control adds no filled button, so the page keeps one', () => {
    expect(screen).not.toMatch(/btn-primary/)
  })
})
