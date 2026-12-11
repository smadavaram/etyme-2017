import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  mayRequestOnboarding, mergeEducation, onboardingOnCard, onboardingRequestedSays, onboardingState,
  ownEducationLines, profileBody, PROFILE_FIELDS,
} from '@/lib/candidate-onboarding/onboarding-request'

const root = process.cwd()
const src = (p: string) => readFileSync(join(root, p), 'utf8')
const d = new Date('2026-12-11T10:00:00Z')

describe('decision 211 addition 2: a supplier requests a candidate’s onboarding', () => {
  it('a record nobody asked reads Not started, an ask reads waiting for her yes, and her Accept reads accepted', () => {
    expect(onboardingState({ onboardingAskedAt: null, onboardingAcceptedAt: null })).toBe('NOT_ASKED')
    expect(onboardingState({ onboardingAskedAt: d, onboardingAcceptedAt: null })).toBe('ASKED')
    expect(onboardingState({ onboardingAskedAt: d, onboardingAcceptedAt: d })).toBe('ACCEPTED')
  })
  it('a firm reads only its own ask, never another firm’s', () => {
    const p = { onboardingAskedAt: d, onboardingAcceptedAt: null, onboardingAskedByCompanyId: 'firm-a' }
    expect(onboardingOnCard(p, 'firm-a').state).toBe('ASKED')
    expect(onboardingOnCard(p, 'firm-b').state).toBe('NOT_ASKED')
  })
  it('a second request while she has not answered is refused in a sentence', () => {
    const r = mayRequestOnboarding({ onboardingAskedAt: d, onboardingAcceptedAt: null }, 'Priya Rao')
    expect(r.ok).toBe(false)
    expect(!r.ok && r.says).toMatch(/Priya Rao was already asked/)
  })
  it('the firm is told an email went only when the send says it left', () => {
    expect(onboardingRequestedSays('Priya', 'SENT')).toMatch(/emailed/)
    expect(onboardingRequestedSays('Priya', 'NOT_SENT')).not.toMatch(/emailed|on its way/)
    expect(onboardingRequestedSays('Priya', 'NO_MAIL')).not.toMatch(/emailed|on its way/)
  })
  it('the request route reads mailLeaves and words the sentence from the send’s own result', () => {
    const r = src('src/app/api/consultants/[id]/onboarding/route.ts')
    expect(r).toMatch(/mailLeaves\(\)/)
    expect(r).toMatch(/sent\?\.state === 'SENT'/)
  })
  it('her Accept and her profile are written only through her own session', () => {
    const r = src('src/app/api/me/onboarding/route.ts')
    expect(r).toMatch(/getSessionEmail/)
    expect(r).not.toMatch(/getCallerContext/)
  })
})

describe('decision 211: she completes her profile, field by field', () => {
  it('her full name is needed and keeps its inner spaces', () => {
    expect(profileBody({ name: '' }).ok).toBe(false)
    const r = profileBody({ name: ' Anudeep  Kumar Panchireddy ' })
    expect(r.ok && r.data.name).toBe('Anudeep Kumar Panchireddy')
  })
  it('her title is saved, and a blank title is cleared', () => {
    expect((profileBody({ headline: 'Data Engineer' }) as any).data.headline).toBe('Data Engineer')
    expect((profileBody({ headline: '' }) as any).data.headline).toBeNull()
  })
  it('her phone takes digits, spaces, dashes and a leading +, and refuses words in a sentence', () => {
    expect((profileBody({ phone: '+1 555 0101' }) as any).data.phone).toBe('+1 555 0101')
    const bad = profileBody({ phone: 'call me' })
    expect(bad.ok).toBe(false)
    expect(!bad.ok && bad.field).toBe('phone')
  })
  it('her work authorization is saved as she wrote it', () => {
    expect((profileBody({ workAuth: 'US citizen' }) as any).data.workAuth).toBe('US citizen')
  })
  it('her location is saved', () => {
    expect((profileBody({ location: 'Austin, TX' }) as any).data.location).toBe('Austin, TX')
  })
  it('her skills are split on commas and keep their inner spaces', () => {
    expect((profileBody({ skills: 'Java Developer, SQL, SQL' }) as any).data.skills).toEqual(['Java Developer', 'SQL'])
  })
  it('her education is one line each and joins the résumé’s lines without replacing them', () => {
    const r = profileBody({ education: 'B.S. Computer Science, UT Austin\n' }) as any
    expect(r.data.education).toEqual(['B.S. Computer Science, UT Austin'])
    const stored = [{ quote: 'MIT 2010', source: 'RESUME' }, { quote: 'Old line', source: 'PERSON' }]
    const merged = mergeEducation(stored, r.data.education, '2026-12-11') as any[]
    expect(merged.map((m) => m.quote)).toEqual(['MIT 2010', 'B.S. Computer Science, UT Austin'])
    expect(ownEducationLines(merged)).toEqual(['B.S. Computer Science, UT Austin'])
  })
  it('her certifications are one line each', () => {
    expect((profileBody({ certifications: 'AWS Solutions Architect\nPMP' }) as any).data.certifications).toEqual([{ name: 'AWS Solutions Architect' }, { name: 'PMP' }])
  })
  it('her experience is one role per line', () => {
    expect((profileBody({ experience: 'Data Engineer at a bank' }) as any).data.experience).toEqual([{ title: 'Data Engineer at a bank' }])
  })
  it('a field she did not send is left as it was', () => {
    expect(profileBody({ phone: '+1 555 0101' })).toEqual({ ok: true, data: { phone: '+1 555 0101' } })
  })
})

describe('decision 211: every question her route asks, her screen has a field for', () => {
  const screen = src('src/app/dashboard/my-page/onboarding-panel.tsx')
  const route = src('src/lib/candidate-onboarding/onboarding-request.ts')
  for (const f of PROFILE_FIELDS) {
    it(`the route reads ${f.key} and the screen draws the field labeled ${f.label}`, () => {
      expect(route).toContain(`'${f.key}' in b`)
      expect(screen).toMatch(/PROFILE_FIELDS\.map/)
    })
  }
  it('the screen offers a résumé upload that calls her résumé route', () => {
    expect(screen).toMatch(/aria-label="Résumé" type="file"/)
    expect(screen).toContain("'/api/me/resumes'")
  })
  it('the screen’s Accept calls the route that takes it, and the record’s Request onboarding calls the request route', () => {
    expect(screen).toContain("call('POST', { accept: true })")
    const card = src('src/app/dashboard/consultants/page.tsx')
    expect(card).toContain('/onboarding`, { method: \'POST\' }')
    expect(card).toContain("'Request onboarding'")
  })
})
