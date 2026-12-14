import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'
import { IMPORTABLE, entityByKey, importableFor, mapColumnsFor, parseRows, previewOf } from '@/lib/importable'
import { importRecordsLoads } from '@/lib/team-structure/directory/words'
import {
  readCompanyRow,
  readCompanyRows,
  NAME_TOO_SHORT,
  NAME_TOO_LONG,
  filledOnListSays,
  alreadyOnListSays,
  onEtymeRowSays,
  sameNameOnEtymeRowSays,
  ROW_SLUG_RACE_SAYS,
} from '@/app/api/imports/sheets/company-row'

/**
 * A sheet of companies (Pax's ruling of 2026-12-14): the same pattern as
 * the candidate import, the same field set as the company record on
 * screen, the same validation, the same duplicate check by name. No
 * database here: the sheet's shape, how a row is read, and every sentence
 * a row can be answered with.
 */

const COMPANIES = entityByKey('COMPANIES')!
const src = (p: string) => readFileSync(join(__dirname, '../../', p), 'utf8')

describe('the Companies sheet is the company record on screen', () => {
  it('the Companies sheet has the three boxes the company record shows on screen and no others', () => {
    expect(COMPANIES.fields.map((f) => f.label)).toEqual(['Company name', 'Domain', 'Entity type'])
    const edit = src('src/app/dashboard/companies/page.tsx')
    for (const box of ['Company name', 'Domain', 'Entity type']) expect(edit).toContain(box)
  })

  it('only the company name is required, and the name is what a row is matched on', () => {
    expect(COMPANIES.fields.filter((f) => f.required).map((f) => f.key)).toEqual(['name'])
    expect(COMPANIES.naturalKey).toBe('name')
  })

  it('the Companies sheet is offered only to a seat that may add a company on the Companies screen', () => {
    expect(COMPANIES.permission).toBe('vendors.manage')
    expect(importableFor(['vendors.manage']).map((e) => e.key)).toEqual(['COMPANIES'])
    expect(importableFor(['consultants.write']).map((e) => e.key)).not.toContain('COMPANIES')
    expect(importableFor(['*']).map((e) => e.key)).toContain('COMPANIES')
    // The screen's own rule asks for the same permission.
    expect(src('src/lib/counterparty.ts')).toContain("if (!hasPermission(ask.permissions, 'vendors.manage'))")
  })

  it('the sheet says before any upload that nobody is emailed, nobody is seated and nothing is recorded twice', () => {
    expect(COMPANIES.blurb).toContain('not classified yet')
    expect(COMPANIES.blurb).toContain('nobody is emailed')
    expect(COMPANIES.blurb).toContain('nobody is seated')
    expect(COMPANIES.blurb).toContain('never recorded twice')
  })

  it('Import records names companies among what it loads', () => {
    expect(importRecordsLoads()).toBe('candidates, companies, sites, purchase orders, cost centers and holidays')
    expect(importRecordsLoads(IMPORTABLE)).toContain('companies')
  })
})

describe('reading the headings of a companies sheet', () => {
  it('the headings people type for a company, its website and its legal form are matched', () => {
    const m = mapColumnsFor(COMPANIES, ['Company', 'Website', 'Entity Type'])
    expect(m.columns.map((c) => c.field)).toEqual(['name', 'domain', 'entityType'])
    expect(m.ready).toBe(true)
  })

  it('a contact column on a companies sheet is not used, and is said as not used', () => {
    const m = mapColumnsFor(COMPANIES, ['Company name', 'Contact email', 'Phone'])
    expect(m.columns.find((c) => c.column === 'Contact email')).toMatchObject({ field: null, note: 'Not used' })
    expect(m.ignored).toEqual(['Contact email', 'Phone'])
  })

  it('a sheet with no company name column cannot be loaded, and the reply names the column', () => {
    const m = mapColumnsFor(COMPANIES, ['Domain', 'Entity type'])
    expect(m.ready).toBe(false)
    expect(m.missingRequired).toEqual(['Company name'])
  })
})

describe('a row is read the way the Companies screen reads its boxes', () => {
  it('a name of one letter is refused in the screen’s own sentence', () => {
    expect(readCompanyRow({ name: 'A' }).problems).toEqual([NAME_TOO_SHORT])
    expect(NAME_TOO_SHORT).toBe('Give the company’s name, at least two letters.')
    expect(src('src/app/api/companies/[id]/record/route.ts')).toContain(`'${NAME_TOO_SHORT}'`)
  })

  it('a name over 120 letters is refused in the screen’s own sentence', () => {
    expect(readCompanyRow({ name: 'N'.repeat(121) }).problems).toEqual([NAME_TOO_LONG])
    expect(readCompanyRow({ name: 'N'.repeat(120) }).problems).toEqual([])
    expect(src('src/app/api/companies/[id]/record/route.ts')).toContain(`'${NAME_TOO_LONG}'`)
  })

  it('a reserved name is refused for the row, as Add a company refuses it', () => {
    expect(readCompanyRow({ name: 'Admin' }).problems).toEqual(['The name "Admin" is reserved. Please choose another.'])
    expect(readCompanyRow({ name: 'Etyme' }).problems).toHaveLength(1)
  })

  it('the name is kept as typed, with the spaces around it removed', () => {
    expect(readCompanyRow({ name: '  Harrowgate Staffing  ' }).values.name).toBe('Harrowgate Staffing')
  })

  it('an email address in the Domain column gives its domain', () => {
    expect(readCompanyRow({ name: 'Harrowgate Staffing', domain: 'ops@harrowgate-staffing.example' }).values.domain).toBe('harrowgate-staffing.example')
  })

  it('a web address in the Domain column is kept as the company’s own domain', () => {
    expect(readCompanyRow({ name: 'Harrowgate Staffing', domain: 'https://www.harrowgate-staffing.example/about' }).values.domain).toBe('harrowgate-staffing.example')
  })

  it('a Domain cell that does not read as a domain is refused for the row, never dropped', () => {
    const read = readCompanyRow({ name: 'Harrowgate Staffing', domain: 'not a domain' })
    expect(read.problems).toHaveLength(1)
    expect(read.values.domain).toBeUndefined()
  })

  it('an empty Domain cell and an empty Entity type cell are simply left empty', () => {
    const read = readCompanyRow({ name: 'Harrowgate Staffing', domain: '  ', entityType: ' ' })
    expect(read).toEqual({ values: { name: 'Harrowgate Staffing' }, problems: [] })
  })

  it('the entity type is trimmed and kept to 60 letters, as the screen keeps it', () => {
    expect(readCompanyRow({ name: 'Harrowgate Staffing', entityType: '  LLC ' }).values.entityType).toBe('LLC')
    expect(readCompanyRow({ name: 'Harrowgate Staffing', entityType: 'x'.repeat(80) }).values.entityType).toHaveLength(60)
  })

  it('a row the sheet reader already refused for a missing name keeps that one sentence and gains no other', () => {
    const mapping = mapColumnsFor(COMPANIES, ['Company name', 'Domain'])
    const parsed = readCompanyRows(parseRows(COMPANIES, mapping, [{ 'Company name': '', Domain: 'not a domain' }]))
    expect(parsed[0].ok).toBe(false)
    expect(parsed[0].problems).toEqual(['Company name is missing'])
  })

  it('every problem with a row is collected, and a good row beside it still loads', () => {
    const mapping = mapColumnsFor(COMPANIES, ['Company name', 'Domain', 'Entity type'])
    const parsed = readCompanyRows(parseRows(COMPANIES, mapping, [
      { 'Company name': 'Harrowgate Staffing', Domain: 'harrowgate-staffing.example', 'Entity type': 'LLC' },
      { 'Company name': 'Q', Domain: 'not a domain', 'Entity type': '' },
    ]))
    expect(parsed[0]).toMatchObject({ ok: true, rowNumber: 2, values: { name: 'Harrowgate Staffing', domain: 'harrowgate-staffing.example', entityType: 'LLC' } })
    expect(parsed[1].ok).toBe(false)
    expect(parsed[1].problems).toHaveLength(2)
  })

  it('the preview counts a company already on the list as not new, whatever capitals the sheet uses', () => {
    const mapping = mapColumnsFor(COMPANIES, ['Company name'])
    const parsed = readCompanyRows(parseRows(COMPANIES, mapping, [{ 'Company name': 'HARROWGATE STAFFING' }, { 'Company name': 'Pellwick Group' }]))
    const preview = previewOf(COMPANIES, parsed, new Set(['harrowgate staffing']))
    expect(preview).toMatchObject({ willCreate: 1, willUpdate: 1, willSkip: 0 })
    expect(preview.summary).toContain('Companies are matched on name, so loading this twice changes nothing the second time.')
  })
})

describe('what a row is answered with', () => {
  it('a company already on the list is answered with no second record and nothing changed', () => {
    expect(alreadyOnListSays('Pellwick Group')).toBe('Pellwick Group is on your Companies list already, so no second record was made and nothing on it was changed.')
  })

  it('an empty box filled from the row is named, one box or two', () => {
    expect(filledOnListSays('Pellwick Group', ['entity type'])).toBe('Pellwick Group was on your Companies list already, so no second record was made. Its entity type was empty and is filled in from this row.')
    expect(filledOnListSays('Pellwick Group', ['domain', 'entity type'])).toContain('Its domain and entity type were empty and are filled in from this row.')
  })

  it('a firm on Etyme is answered in the screen’s own sentence, with where to ask', () => {
    expect(onEtymeRowSays()).toBe('That company is on Etyme already, so no copy of it was made. Ask them to link, as your supplier or your customer: they are asked, and nothing is on either list until they say yes. Ask from the Companies page.')
  })

  it('a name a firm on Etyme holds is answered with the typed name and how to tell the two apart', () => {
    const says = sameNameOnEtymeRowSays('Corriban Logistics')
    expect(says).toContain('A company called Corriban Logistics is on Etyme already.')
    expect(says).toContain('add its web domain to this row')
  })

  it('no sentence a row is answered with says desk or program office', () => {
    for (const says of [NAME_TOO_SHORT, NAME_TOO_LONG, alreadyOnListSays('X'), filledOnListSays('X', ['domain']), onEtymeRowSays(), sameNameOnEtymeRowSays('X'), ROW_SLUG_RACE_SAYS, COMPANIES.blurb]) {
      expect(says).not.toMatch(/\bdesk\b|program office/i)
    }
  })
})

describe('the sheet uses the Companies screen’s own door', () => {
  const row = src('src/app/api/imports/sheets/company-row.ts')
  const route = src('src/app/api/imports/sheets/route.ts')

  it('a row is looked up and written by the same pieces Add a company runs, never a second rule', () => {
    expect(row).toContain('await lookBeforeRecordingAmong(caller, { name, domain: typed, address: null }, own)')
    expect(row).toContain('writeRecord(tx, caller, { name, slug, domain: typed, entityType: values.entityType, country: null, currency: null })')
    expect(row).not.toMatch(/prisma\.company\.(create|update|upsert)/)
    expect(route).not.toMatch(/case 'COMPANIES': \{[^}]*prisma\.company\.(create|update|upsert)/)
  })

  it('a company already on the list is only ever filled where a box was empty', () => {
    expect(row).toContain('await keepNote(prisma, { me: mine.id, companyId: look.twin.id, domain: typed, entityType: values.entityType })')
    expect(src('src/app/api/companies/twins.ts')).toContain('where: { ...own, website: null }')
    expect(src('src/app/api/companies/twins.ts')).toContain('where: { ...own, entityType: null }')
  })

  it('a refused row about a firm on Etyme is written to the access log before the reply', () => {
    expect(row.match(/await refusedFound\(caller, /g)).toHaveLength(2)
  })

  it('the firm’s own list is read once for the whole sheet, not once per row', () => {
    expect(route).toContain("const ownCompanies: OwnRecord[] | null = spec.key === 'COMPANIES' ? await ownRecordsOf(companyId) : null")
    const record = src('src/app/api/companies/record.ts')
    // Both looks end in the one piece that asks Etyme, so they cannot drift.
    expect(record).toContain('return lookPastOwnList(caller, typed, read)')
    expect(record).toContain('return lookPastOwnList(caller, typed, twinOnOwnList({ name: typed.name, domain: typed.domain }, own))')
  })
})
