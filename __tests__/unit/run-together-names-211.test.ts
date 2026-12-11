import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { addSkillTags } from '@/lib/bench-filter'
import { inlineConsultantBody } from '@/components/inline-add/rules'
import { correctionFor, correctionLogRow, recordsOf, looksRunTogether, CONFIRMED_NAMES, CONFIRMED_SKILLS } from '@/lib/corrections/run-together'

describe('decision 211: spaces are kept in names and skills', () => {
  it('a skill typed as "Java Developer" is saved with its space', () => {
    expect(addSkillTags([], 'Java Developer')).toEqual(['Java Developer'])
  })
  it('a name typed with three words keeps every space on the inline form', () => {
    const r = inlineConsultantBody({ name: 'Anudeep Kumar Panchireddy', email: 'a@b.example', skills: 'Java Developer' })
    expect('body' in r && r.body.name).toBe('Anudeep Kumar Panchireddy')
    expect('body' in r && r.body.skills).toEqual(['Java Developer'])
  })
})

describe('decision 211: the live correction changes only the confirmed values', () => {
  it('the confirmed values are the three the owner named', () => {
    expect(CONFIRMED_NAMES).toEqual(['Anudeep Kumar Panchireddy', 'Sowjanya Kuppili'])
    expect(CONFIRMED_SKILLS).toEqual(['Java Developer'])
  })
  it('"Anudeep KumarPanchireddy" is corrected to "Anudeep Kumar Panchireddy"', () => {
    expect(correctionFor('Anudeep KumarPanchireddy', CONFIRMED_NAMES)).toBe('Anudeep Kumar Panchireddy')
  })
  it('"SowjanyaKuppili" is corrected to "Sowjanya Kuppili"', () => {
    expect(correctionFor('SowjanyaKuppili', CONFIRMED_NAMES)).toBe('Sowjanya Kuppili')
  })
  it('the skill "JavaDeveloper" is corrected to "Java Developer"', () => {
    expect(correctionFor('JavaDeveloper', CONFIRMED_SKILLS)).toBe('Java Developer')
  })
  it('a value already correct is left alone, so a second run changes nothing', () => {
    expect(correctionFor('Sowjanya Kuppili', CONFIRMED_NAMES)).toBeNull()
  })
  it('any other run-together name is listed and never corrected', () => {
    expect(correctionFor('MaryJane Smith', CONFIRMED_NAMES)).toBeNull()
    expect(looksRunTogether('MaryJane Smith')).toBe(true)
  })
  it('an acronym or a normal word is not listed as run-together', () => {
    expect(looksRunTogether('SQL')).toBe(false)
    expect(looksRunTogether('Data Engineer')).toBe(false)
  })
})

describe('decision 211: the live correction touches nothing the owner did not confirm', () => {
  it('a confirmed name typed in capitals, with its spaces, is left alone', () => {
    expect(correctionFor('SOWJANYA KUPPILI', CONFIRMED_NAMES)).toBeNull()
    expect(correctionFor('sowjanya kuppili', CONFIRMED_NAMES)).toBeNull()
  })
  it('a confirmed name with a doubled space is left alone', () => {
    expect(correctionFor('Sowjanya  Kuppili', CONFIRMED_NAMES)).toBeNull()
  })
  it('a name that lost only one of its two spaces is still corrected', () => {
    expect(correctionFor('AnudeepKumar Panchireddy', CONFIRMED_NAMES)).toBe('Anudeep Kumar Panchireddy')
  })
  it('only the named firm\'s records are read: its listings, and the people and profiles on them', () => {
    const s = recordsOf('firm_1')
    expect(s.listings).toEqual({ companyId: 'firm_1' })
    expect(s.profiles).toEqual({ listings: { some: { companyId: 'firm_1' } } })
    expect(s.people).toEqual({ consultant: { listings: { some: { companyId: 'firm_1' } } } })
  })
  it('the script reads no table without the firm it was given', () => {
    const src = readFileSync(join(process.cwd(), 'scripts/fix-run-together-211.ts'), 'utf8')
    const reads = src.match(/findMany\(\{[^\n]*/g) ?? []
    expect(reads.length).toBe(3)
    for (const r of reads) expect(r).toMatch(/where: scope\./)
  })
  it('every correction is a row on the firm\'s log with the old value, the new value and the source of the new one', () => {
    const row = correctionLogRow({ companyId: 'firm_1', record: 'person', recordId: 'p1', field: 'name', before: 'SowjanyaKuppili', after: 'Sowjanya Kuppili' })
    expect(row.companyId).toBe('firm_1')
    expect(row.action).toBe('RUN_TOGETHER_CORRECTED')
    expect(row.summary).toBe('Name corrected from "SowjanyaKuppili" to "Sowjanya Kuppili".')
    expect(row.reason).toMatch(/source data/)
    expect(row.payload).toEqual({ record: 'person', recordId: 'p1', field: 'name', before: 'SowjanyaKuppili', after: 'Sowjanya Kuppili' })
  })
  it('the log row says honestly that the log does not undo it', () => {
    expect(correctionLogRow({ companyId: 'f', record: 'listing', recordId: 'l1', field: 'skill', before: 'JavaDeveloper', after: 'Java Developer' }).reversible).toBe(false)
  })
  it('the script writes each change and its log row together, or neither', () => {
    const src = readFileSync(join(process.cwd(), 'scripts/fix-run-together-211.ts'), 'utf8')
    expect(src.match(/\.update\(/g)?.length).toBe(3)
    expect(src.match(/db\.\$transaction\(\[/g)?.length).toBe(3)
    expect(src).toMatch(/automationLog\.create/)
  })
})
