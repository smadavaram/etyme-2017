import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { jobRequestBody, readJobRequestExtras, JOB_WORK_AUTH_OPTIONS, type JobRequestTyped } from '@/lib/job-request-body'

const page = readFileSync(join(process.cwd(), 'src/app/dashboard/requirements/page.tsx'), 'utf8')
const route = readFileSync(join(process.cwd(), 'src/app/api/requirements/route.ts'), 'utf8')

const C = { billMin: 6000, billMax: 8000 }
const typed: JobRequestTyped = {
  title: 'Java Developer', skills: 'Java Developer, Spring  Boot', location: 'Remote', billMin: '60', billMax: '80', months: '6',
  marginClass: '', rateVisible: false, description: '  Build the claims service.  ', workAuthRequired: 'H1B', sourcePartner: ' Corvane  Packaging ',
}

describe('decision 211: the job request form gains description, work authorization and source partner', () => {
  it('the form draws a Job description box', () => { expect(page).toMatch(/<Field label="Job description">/) })
  it('the form draws a Work authorization needed picker', () => { expect(page).toMatch(/<Field label="Work authorization needed">/) })
  it('the form draws a Source partner box', () => { expect(page).toMatch(/<Field label="Source partner">/) })
  it('the form posts what jobRequestBody builds', () => { expect(page).toMatch(/JSON\.stringify\(jobRequestBody\(form, \{ billMin: centsTyped\(form\.billMin\), billMax: centsTyped\(form\.billMax\) \}\)\)/) })
  it('the description is sent trimmed', () => { expect(jobRequestBody(typed, C).description).toBe('Build the claims service.') })
  it('the work authorization is sent as its code', () => { expect(jobRequestBody(typed, C).workAuthRequired).toBe('H1B') })
  it('"Any" sends no work authorization', () => { expect(jobRequestBody({ ...typed, workAuthRequired: '' }, C).workAuthRequired).toBeNull() })
  it('the source partner keeps its spaces, doubled ones folded', () => { expect(jobRequestBody(typed, C).sourcePartner).toBe('Corvane Packaging') })
  it('a skill keeps its spaces', () => { expect(jobRequestBody(typed, C).skills).toEqual(['Java Developer', 'Spring Boot']) })
  it('the title, location, bill rates and months are sent as before', () => {
    const b = jobRequestBody(typed, C)
    expect(b.title).toBe('Java Developer'); expect(b.location).toBe('Remote'); expect(b.months).toBe(6)
    expect(b.billMin).toBe(6000); expect(b.billMax).toBe(8000)
  })
  it('the picker offers the candidate record\'s own work authorizations, Any first', () => {
    expect(JOB_WORK_AUTH_OPTIONS[0]).toEqual({ value: '', label: 'Any' })
    expect(JOB_WORK_AUTH_OPTIONS.map((o) => o.value)).toEqual(expect.arrayContaining(['US_CITIZEN', 'GC', 'H1B']))
  })
})

describe('decision 211: the route reads every field the job request form sends', () => {
  it('the route reads the three new fields', () => {
    expect(readJobRequestExtras(jobRequestBody(typed, C))).toEqual({ ok: true, description: 'Build the claims service.', workAuthRequired: 'H1B', sourcePartner: 'Corvane Packaging' })
  })
  it('a work authorization not on the list is refused, naming the field', () => {
    const r = readJobRequestExtras({ workAuthRequired: 'MARTIAN' })
    expect(r.ok).toBe(false); if (!r.ok) expect(r.field).toBe('workAuthRequired')
  })
  it('a source partner over 200 characters is refused, naming the field', () => {
    const r = readJobRequestExtras({ sourcePartner: 'x'.repeat(201) })
    expect(r.ok).toBe(false); if (!r.ok) expect(r.field).toBe('sourcePartner')
  })
  it('every value the picker offers is one the route accepts', () => {
    for (const o of JOB_WORK_AUTH_OPTIONS) expect(readJobRequestExtras({ workAuthRequired: o.value }).ok).toBe(true)
  })
  it('the route writes the three fields onto the job', () => {
    expect(route).toMatch(/description: extras\.description/)
    expect(route).toMatch(/workAuthRequired: extras\.workAuthRequired/)
    expect(route).toMatch(/sourcePartner: extras\.sourcePartner/)
  })
})
