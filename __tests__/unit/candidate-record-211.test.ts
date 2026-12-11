import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { recordFacts, RECORD_FACT_LABELS, NOT_SET, currentResume, resumeUploadForm, workAuthWords } from '@/lib/consultant-portfolio/record-facts'
import { addConsultantBody, readAddConsultant, readProfileEdit, phoneRefusal, ADD_CONSULTANT_FIELDS } from '@/lib/consultant-portfolio/forms'
import { profileEditBody } from '@/lib/bench-filter'
import { PERSON_FIELDS, theirsToChangeSays } from '@/lib/consultant-portfolio/firm-view'

const page = readFileSync(join(process.cwd(), 'src/app/dashboard/consultants/page.tsx'), 'utf8')
const editor = readFileSync(join(process.cwd(), 'src/app/dashboard/consultants/profile-editor.tsx'), 'utf8')
const route = readFileSync(join(process.cwd(), 'src/app/api/consultants/route.ts'), 'utf8')

const typed = {
  name: 'Anudeep Kumar Panchireddy', email: 'a@walk.example', headline: 'Java Developer', skills: ['Java Developer'], skillDraft: '',
  location: '', workAuth: 'US_CITIZEN', phone: ' +1 555 0100 ', tier: 'MARKETING', termsEngagementType: '', termsPay: '', notes: 'Met at the meetup',
}

describe('decision 211: every candidate record carries the same lines', () => {
  it('a record shows title, work authorization, phone and notes, in that order', () => {
    expect(recordFacts({ headline: 'Data Engineer', workAuth: 'H1B', phone: '+1 555 0100', notes: 'Strong on SQL' }).map((f) => f.label)).toEqual([...RECORD_FACT_LABELS])
  })
  it('a record with nothing filled still shows every line, each reading "Not set" on the screen', () => {
    const facts = recordFacts({ headline: null, workAuth: null, phone: null, notes: null })
    expect(facts).toHaveLength(4)
    expect(facts.every((f) => f.value === null)).toBe(true)
    expect(NOT_SET).toBe('Not set')
  })
  it('the title line reads the record title', () => {
    expect(recordFacts({ headline: ' Java Developer ', workAuth: null })[0].value).toBe('Java Developer')
  })
  it('the work authorization line reads plain words, never a code', () => {
    expect(recordFacts({ headline: null, workAuth: 'US_CITIZEN' })[1].value).toBe('US citizen')
    expect(workAuthWords('H1B')).toBe('H-1B')
  })
  it('the phone line reads the phone as written', () => {
    expect(recordFacts({ headline: null, workAuth: null, phone: '+1 555 0100' })[2].value).toBe('+1 555 0100')
  })
  it('the notes line is called Notes, never "Your note"', () => {
    expect(recordFacts({ headline: null, workAuth: null, notes: 'Walk 211' })[3]).toEqual({ label: 'Notes', value: 'Walk 211' })
    expect(page).not.toMatch(/Your note:/)
    expect(editor).not.toMatch(/>Your note\b|Your note\n/)
  })
  it('the record draws the Profile lines on every record, not only where a note exists', () => {
    expect(page).toMatch(/<RecordFacts consultant=\{consultant\} \/>/)
  })
})

describe('decision 211: the résumé on the record', () => {
  it('the current résumé is the one the list marks current', () => {
    const body = { data: { versions: [{ label: 'Old', url: '/api/resumes/1/file', isCurrent: false }, { label: 'CV 2026', url: '/api/resumes/2/file', isCurrent: true }] } }
    expect(currentResume(body)).toEqual({ label: 'CV 2026', url: '/api/resumes/2/file' })
  })
  it('a record with no résumé reads none, and a deleted one is not shown as current', () => {
    expect(currentResume({ data: { versions: [] } })).toBeNull()
    expect(currentResume({ data: { versions: [{ label: 'x', url: 'u', isCurrent: true, deleted: true }] } })).toBeNull()
    expect(currentResume(null)).toBeNull()
  })
  it('an upload from the record names whose résumé it is, as the route reads it', () => {
    const f = resumeUploadForm('person_1', new Blob(['Java developer'], { type: 'text/plain' }))
    expect(f.get('personId')).toBe('person_1')
    expect(f.get('file')).toBeTruthy()
  })
  it('the record offers the upload as a labeled file field', () => {
    expect(page).toMatch(/aria-label="Upload résumé"/)
    expect(page).toMatch(/fetch\('\/api\/me\/resumes', \{ method: 'POST'/)
  })
})

describe('decision 211: the phone on the add form and on the record', () => {
  it('the add form draws a Phone field tied to its label', () => {
    expect(page).toMatch(/htmlFor="add-phone"[^>]*>Phone</)
    expect(page).toMatch(/id="add-phone"/)
  })
  it('the add form sends the phone it was typed, trimmed', () => {
    expect(addConsultantBody(typed, { rateMin: null, rateMax: null }).phone).toBe('+1 555 0100')
  })
  it('the add form sends no phone where none was typed', () => {
    expect(addConsultantBody({ ...typed, phone: '' }, { rateMin: null, rateMax: null }).phone).toBeNull()
  })
  it('every field the add form posts is one the form names', () => {
    const body = addConsultantBody(typed, { rateMin: null, rateMax: null })
    for (const k of Object.keys(body)) expect([...ADD_CONSULTANT_FIELDS, 'termsPayRateCents', 'termsPayCurrency']).toContain(k)
  })
  it('a phone with letters is refused in a sentence naming the field', () => {
    const r = readAddConsultant({ name: 'Ann Lee', email: 'a@b.example', phone: 'call me' })
    expect(r.ok).toBe(false)
    if (!r.ok) { expect(r.field).toBe('phone'); expect(r.message).toMatch(/not a phone number/) }
  })
  it('a phone with spaces, dashes and a leading plus is accepted', () => {
    expect(phoneRefusal('+91 98765-43210')).toBeNull()
    expect(phoneRefusal('(555) 010-0100')).toBeNull()
    expect(phoneRefusal(null)).toBeNull()
  })
  it('the add route writes the phone onto a new profile', () => {
    expect(route).toMatch(/phone: typeof body\.phone === 'string'/)
  })
  it('before her yes, on a record whose words are not its own, a firm reads only the phone it typed (Pax ruling 5)', () => {
    expect(route).toMatch(/phone: typed \? typed\.phone : p\.phone/)
  })
})

describe('decision 211: the name and phone are editable on the record', () => {
  it('the record editor draws Name and Phone', () => {
    expect(editor).toMatch(/>Name\n/)
    expect(editor).toMatch(/>Phone\n/)
  })
  it('a name edited with three words keeps every space', () => {
    const out = profileEditBody({ skills: 'Java Developer', availableFrom: '', rateFloor: '', name: 'Anudeep  Kumar Panchireddy', phone: '' }, false)
    expect(out.ok && out.body.name).toBe('Anudeep Kumar Panchireddy')
    expect(out.ok && out.body.skills).toEqual(['Java Developer'])
    expect(out.ok && out.body.phone).toBeNull()
  })
  it('a name shorter than two letters is refused in a sentence', () => {
    const out = profileEditBody({ skills: '', availableFrom: '', rateFloor: '', name: 'A' }, false)
    expect(out.ok).toBe(false)
  })
  it('the route reads the name and the phone the editor sends', () => {
    const r = readProfileEdit({ name: 'Anudeep Kumar Panchireddy', phone: '+1 555 0100' })
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.personUpdate).toEqual({ name: 'Anudeep Kumar Panchireddy' })
      expect(r.updateData.phone).toBe('+1 555 0100')
      expect(r.fields).toEqual(expect.arrayContaining(['name', 'phone']))
    }
  })
  it('the route refuses a phone with letters, naming the field', () => {
    const r = readProfileEdit({ phone: 'abc' })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.field).toBe('phone')
  })
  it('her phone is hers to change once the record is hers, said in words', () => {
    expect(PERSON_FIELDS).toContain('phone')
    expect(theirsToChangeSays({ name: 'Ann', firm: 'Corvane', fields: ['phone'] })).toMatch(/Ann’s phone is theirs to change/)
  })
})

describe('decision 211: the add form’s first two boxes are tied to their labels', () => {
  const page = readFileSync(join(process.cwd(), 'src/app/dashboard/consultants/page.tsx'), 'utf8')
  it('Full name is a label for its own box', () => {
    expect(page).toMatch(/<label htmlFor="add-name"[^>]*>Full name \*<\/label>/)
    expect(page).toMatch(/id="add-name"/)
  })
  it('Email is a label for its own box', () => {
    expect(page).toMatch(/<label htmlFor="add-email"[^>]*>Email \*<\/label>/)
    expect(page).toMatch(/id="add-email"/)
  })
})
