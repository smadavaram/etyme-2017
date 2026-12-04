import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it, expect } from 'vitest'
import { CONSENT_LINE, OFFER_LINE, COMPLETION_WORDS, NEXT_STEP_WORDS, DOOR_WORDS } from '@/lib/public-site/course-door-page'
import { CONSENT_WORDS, thanksSays } from '@/lib/public-site/course-door'

const root = join(__dirname, '..', '..')
const read = (p: string) => readFileSync(join(root, p), 'utf8')
const PAGE = read('src/app/(site)/learnai/page.tsx')
const FORM = read('src/app/(site)/learnai/door-form.tsx')
const DOOR_LIB = read('src/lib/public-site/course-door.ts')
const allWords = JSON.stringify({ COMPLETION_WORDS, NEXT_STEP_WORDS, DOOR_WORDS })

describe('/learnai as the trailer', () => {
  it('the email tick says exactly "Email me about Etyme\'s free training. I can stop anytime."', () => {
    expect(CONSENT_LINE).toBe("Email me about Etyme's free training. I can stop anytime.")
    expect(CONSENT_WORDS).toBe(CONSENT_LINE)
  })

  it('no line on the door says "when the course opens" any more', () => {
    for (const text of [PAGE, FORM, DOOR_LIB, allWords, thanksSays(true), thanksSays(false)]) {
      expect(text).not.toMatch(/course opens/i)
    }
  })

  it('the offer line under the headline is exactly "Free for the first 100 learners. $7.99 after." and names no list price', () => {
    expect(OFFER_LINE).toBe('Free for the first 100 learners. $7.99 after.')
    expect(PAGE + allWords).not.toMatch(/\$299|<s>|<del>|line-through/)
    expect(PAGE).toContain('offerLine={OFFER_LINE}')
  })

  it('the page carries no price block and no certification language', () => {
    expect((PAGE + allWords)).not.toMatch(/\$\d|per month|pricing/i)
    expect(allWords).not.toMatch(/certif/i)
  })

  it('a completion is said to be a lookup on the learner\'s own record', () => {
    expect(COMPLETION_WORDS.lead).toMatch(/your own record/)
    expect(COMPLETION_WORDS.lead).toMatch(/look it up/)
  })

  it('no sample completion page is linked, because no learner has said yes to showing one', () => {
    expect(allWords).not.toMatch(/\/credential\//)
    expect(PAGE).not.toMatch(/\/credential\//)
  })

  it('the closing section has two plain doors: the learner\'s bench and the owner\'s record, with no filled button', () => {
    expect(PAGE).toMatch(/id="next-step"[\s\S]*?links=\{\[NEXT_STEP_WORDS\.link, NEXT_STEP_WORDS\.owner\.link\]\}/)
    expect(NEXT_STEP_WORDS.owner.link.href).toBe('/signup')
    expect(PAGE).toMatch(/note=\{NEXT_STEP_WORDS\.owner\.line\}/)
    const nextStep = PAGE.slice(PAGE.indexOf('id="next-step"'))
    expect(nextStep.slice(0, nextStep.indexOf('/>'))).not.toMatch(/primary=/)
    expect(NEXT_STEP_WORDS.lead).toMatch(/bench/)
  })

  it('the owner\'s line says only where a firm\'s people\'s completions live, and claims no yes the code does not ask', () => {
    expect(NEXT_STEP_WORDS.owner.line).toBe("When your firm adopts the course, your people's completions are written on your firm's record.")
    expect(NEXT_STEP_WORDS.owner.line).not.toMatch(/yes|consent|free|\$/i)
  })

  it('every section of the door has one job and its own next action', () => {
    for (const id of ['course', 'syllabus', 'what-are-you', 'completion', 'next-step']) {
      expect(PAGE).toContain(`id="${id}"`)
    }
    expect(PAGE.match(/primary=/g) ?? []).toHaveLength(0)
  })
})
