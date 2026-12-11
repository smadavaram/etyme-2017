import { describe, it, expect } from 'vitest'
import { mayReadResume, onboardingRequest, RESUME_READING_TASK } from '@/lib/candidate-onboarding/resume-reading'

const base = { herYes: true, companyModelOn: true, modelSetUp: true, documentType: 'RESUME', text: 'Java developer, ten years.' }

describe('decision 211: reading a résumé into the profile', () => {
  it('a résumé is read only after her own yes', () => {
    const v = mayReadResume({ ...base, herYes: false })
    expect(v.kind).toBe('ASK_HER')
  })
  it('a résumé is not read while the company model switch is off', () => {
    expect(mayReadResume({ ...base, companyModelOn: false }).kind).toBe('SWITCH_OFF')
  })
  it('with no model keys the reading says it is waiting and the screen still works', () => {
    const v = mayReadResume({ ...base, modelSetUp: false })
    expect(v.kind).toBe('WAITING')
    expect(v.says).toMatch(/waiting/i)
  })
  it('a résumé holding a social security number reaches no model', () => {
    expect(mayReadResume({ ...base, text: 'SSN 123-45-6789' }).kind).toBe('LANE_C')
  })
  it('a résumé that passes every rule is read on the volume lane and confirmed on a card before it is written', () => {
    const v = mayReadResume(base)
    expect(v.kind).toBe('READ')
    if (v.kind === 'READ') { expect(v.lane).toBe('VOLUME'); expect(v.confirmOnCard).toBe(true) }
    expect(RESUME_READING_TASK).toBe('EXTRACTION')
  })
})

describe('decision 211 addition 2: a supplier requests her onboarding', () => {
  it('the invitation is sent only when email can leave', () => {
    expect(onboardingRequest({ mailLeaves: true }).sendInvitation).toBe(true)
    const off = onboardingRequest({ mailLeaves: false })
    expect(off.sendInvitation).toBe(false)
    expect(off.says).not.toMatch(/sent/i)
  })
  it('the request starts her onboarding flow either way', () => {
    expect(onboardingRequest({ mailLeaves: false }).startFlow).toBe(true)
  })
})
