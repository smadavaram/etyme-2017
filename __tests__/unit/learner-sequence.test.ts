import { describe, it, expect } from 'vitest'
import {
  LETTERS, SAYS, STAGES, dueStage, packFingerprint, approvalCovers, sequenceBlock, writeLetter, trackKeyForLabel,
  type DoorLeadFacts, type LearnerFacts,
} from '@/lib/notify/learner-sequence'
import { OPENING_CARDS } from '@/lib/training/courses/opening'

const now = new Date('2026-12-10T12:00:00Z')
const daysAgo = (n: number) => new Date(now.getTime() - n * 86_400_000)
const door = (o: Partial<DoorLeadFacts> = {}): DoorLeadFacts => ({ kind: 'DOOR', consentAt: daysAgo(1), unsubscribed: false, bounced: false, sent: {}, trackOpen: true, ...o })
const learner = (o: Partial<LearnerFacts> = {}): LearnerFacts => ({ kind: 'LEARNER', saidYes: true, unsubscribed: false, bounced: false, sent: {}, trackOpen: true, done: 0, total: 10, ...o })
const ready = { approval: { fingerprint: packFingerprint() }, postal: '3201 Yorktown Ave, Ste 110B, Durham, NC 27713, US', base: 'https://etyme.example', mail: true }

describe('the learner letter pack', () => {
  it('nothing sends before the pack is approved', () => {
    expect(sequenceBlock({ ...ready, approval: null })).toBe(SAYS.notApproved)
  })

  it('an edited letter voids the approval on record', () => {
    const edited = { ...LETTERS, PROGRESS: { ...LETTERS.PROGRESS, body: LETTERS.PROGRESS.body + ' Keep going!' } }
    const approvedBefore = { fingerprint: packFingerprint() }
    expect(approvalCovers(approvedBefore, packFingerprint(edited))).toBe(false)
    expect(sequenceBlock({ ...ready, approval: approvedBefore, fingerprint: packFingerprint(edited) })).toBe(SAYS.textChanged)
  })

  it('an approved pack with an address, links and mail is ready to send', () => {
    expect(sequenceBlock(ready)).toBeNull()
  })

  it('a tenant with no postal address in Settings sends nothing and is told to add one', () => {
    expect(sequenceBlock({ ...ready, postal: null })).toBe(SAYS.noPostal)
  })

  it('a deployment that cannot send email sends nothing and says so', () => {
    expect(sequenceBlock({ ...ready, mail: false })).toBe(SAYS.noMail)
  })

  it('no letter promises a countdown, a price, a discount, urgency or a certification', () => {
    for (const s of STAGES) {
      const t = `${LETTERS[s].subject} ${LETTERS[s].body}`
      expect(t).not.toMatch(/\$|price|discount|free trial|hurry|only \d|days left|last chance|today only|soon|certif/i)
    }
  })
})

describe('who is due which letter', () => {
  it('a door lead with a yes gets the starting point letter first', () => {
    expect(dueStage(door(), now)).toBe('STARTING_POINT')
  })

  it('a door lead gets the first lesson letter only three days after the first', () => {
    expect(dueStage(door({ sent: { STARTING_POINT: daysAgo(1) } }), now)).toBeNull()
    expect(dueStage(door({ sent: { STARTING_POINT: daysAgo(3) } }), now)).toBe('FIRST_LESSON')
  })

  it('a door lead never gets a progress or completion letter, because the door records no progress', () => {
    expect(dueStage(door({ sent: { STARTING_POINT: daysAgo(9), FIRST_LESSON: daysAgo(5) } }), now)).toBeNull()
  })

  it('a door lead without a recorded yes gets nothing', () => {
    expect(dueStage(door({ consentAt: null }), now)).toBeNull()
  })

  it('an unsubscribed or bounced address gets nothing more', () => {
    expect(dueStage(door({ unsubscribed: true }), now)).toBeNull()
    expect(dueStage(learner({ bounced: true }), now)).toBeNull()
  })

  it('a learner whose yes to updates is withdrawn gets nothing', () => {
    expect(dueStage(learner({ saidYes: false }), now)).toBeNull()
  })

  it('a learner with lessons done gets the progress letter once', () => {
    expect(dueStage(learner({ done: 3 }), now)).toBe('PROGRESS')
    expect(dueStage(learner({ done: 5, sent: { PROGRESS: daysAgo(2) } }), now)).toBeNull()
  })

  it('a learner who finished gets the completion letter once', () => {
    expect(dueStage(learner({ done: 10 }), now)).toBe('COMPLETION')
    expect(dueStage(learner({ done: 10, sent: { COMPLETION: daysAgo(1) } }), now)).toBeNull()
  })

  it('a track not open to learners gets no letter', () => {
    expect(dueStage(door({ trackOpen: false }), now)).toBeNull()
  })
})

describe('writing a letter', () => {
  const base = { firm: 'Tapin', postal: '3201 Yorktown Ave, Ste 110B, Durham, NC 27713, US', stopUrl: 'https://etyme.example/stop', track: 'IT — Upgrade', trackUrl: 'https://etyme.example/learn/tapin/it-upgrade', firstLesson: 'What a model is' }

  it('every letter names the sender, carries the postal address it is given and ends with the stop link', () => {
    for (const s of STAGES) {
      const l = writeLetter(s, { ...base, learner: { done: 2, total: 10, nextLesson: 'Prompts', homeUrl: 'https://etyme.example/learn/tapin/home', completionUrl: null } })
      expect(l.body).toContain('This email came from Tapin, 3201 Yorktown Ave, Ste 110B, Durham, NC 27713, US.')
      expect(l.body).toContain('https://etyme.example/stop')
      expect(l.body).not.toMatch(/\{\w+\}/)
    }
  })

  it('the progress letter states her own count of lessons finished', () => {
    const l = writeLetter('PROGRESS', { ...base, learner: { done: 4, total: 12, nextLesson: 'Prompts', homeUrl: 'h', completionUrl: null } })
    expect(l.body).toContain('Your record shows 4 of 12 lessons finished')
  })

  it('the completion letter links her Course completion page only if she has shown it', () => {
    const hidden = writeLetter('COMPLETION', { ...base, learner: { done: 12, total: 12, nextLesson: null, homeUrl: 'https://etyme.example/learn/tapin/home', completionUrl: null } })
    expect(hidden.body).toContain('https://etyme.example/learn/tapin/home')
    expect(hidden.body).not.toContain('Course completion page')
    const shown = writeLetter('COMPLETION', { ...base, learner: { done: 12, total: 12, nextLesson: null, homeUrl: 'h', completionUrl: 'https://etyme.example/learn/tapin/credential/abc' } })
    expect(shown.body).toContain('Your Course completion page, which you chose to show, is here: https://etyme.example/learn/tapin/credential/abc')
  })

  it('a door lead’s first lesson letter claims nothing about her progress', () => {
    expect(writeLetter('FIRST_LESSON', base).body).not.toContain('Your record shows')
  })

  it('the door’s track names map to the course tracks', () => {
    expect(trackKeyForLabel('Kids/student', OPENING_CARDS)).toBe('kids')
    expect(trackKeyForLabel('IT — Upgrade', OPENING_CARDS)).toBe('it-upgrade')
    expect(trackKeyForLabel('Non-IT', OPENING_CARDS)).toBe('non-it')
    expect(trackKeyForLabel('Entry Level', OPENING_CARDS)).toBe('entry')
  })
})
