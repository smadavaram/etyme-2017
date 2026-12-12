import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { looksScripted } from '@/lib/public-site/leads'

const FORM = readFileSync('src/lib/public-site/compliance-check-form.tsx', 'utf8')

// Decision 213, round-4 audit item 4.
describe('the free compliance check form is fair to a browser that fills the email for you', () => {
  it('counts the typing time from the first focus on the email box, never from page load', () => {
    expect(FORM).not.toMatch(/useRef\(Date\.now\(\)\)/)
    expect(FORM).toMatch(/onFocus=/)
  })
  it('sends no timer when nobody focused the email box, so an autofilled address is not refused', () => {
    expect(FORM).toMatch(/filledInMs: started\.current === null \? undefined/)
  })
  it('asks a person sent too fast to try once more, in plain words', () => {
    const r = looksScripted({ filledInMs: 10 } as Parameters<typeof looksScripted>[0])
    expect(r.scripted).toBe(true)
    expect(r.says).toMatch(/Please try once more\.$/)
    expect(r.says).not.toMatch(/human speed/)
  })
  it('an empty email shows one line on the page under the box, not only the browser bubble', () => {
    expect(FORM).toContain('noValidate')
    expect(FORM).toMatch(/Type your email address\./)
  })
})
