import { describe, it, expect, beforeAll } from 'vitest'
import { readFileSync } from 'node:fs'
import { vi } from 'vitest'

vi.mock('next-auth/next', () => ({ getServerSession: async () => null }))
import { as, req, json, prisma, freshWorld } from './harness'
import { POST as consentPost } from '@/app/api/learnai/consent/route'
import { POST as progressPost } from '@/app/api/learn/[tenant]/progress/route'
import { POST as submitPost } from '@/app/api/learn/[tenant]/projects/route'
import { hasLearnConsent, CONSENT_EVENT } from '@/lib/public-site/learnai-consent'
import { trackOf } from '@/lib/training/courses/index'

/**
 * Sharath, 2026-12-07: "If user is logged into etyme -> transition them to
 * learnAI with permission", and "if not login positive, a free course will
 * continue to be accessible. But if logged in, it will save history and log."
 * Proved on the seeded world through the real routes.
 */
const MAKER = 'world-brightmoor@demo.etyme.local'
const s: Record<string, any> = {}
const src = (p: string) => readFileSync(p, 'utf8')
const consentEvents = () => prisma.event.count({ where: { type: CONSENT_EVENT, subjectId: s.person } })
const signOut = () => { delete process.env.DEV_BYPASS_AUTH }

describe('LearnAI: a free course opens signed out; signed in saves and logs; the move from Etyme asks once', () => {
  beforeAll(async () => {
    await freshWorld()
    // The course site is the seeded supplier with its learning site on, under the course tenant's name.
    const c = await prisma.company.update({ where: { slug: 'world-brightmoor' }, data: { slug: 'tapin', pluginsOn: ['TRAIN_TO_BENCH'] }, select: { id: true } })
    s.tenant = c.id
    s.person = (await prisma.person.findFirstOrThrow({ where: { primaryEmail: MAKER }, select: { id: true } })).id
    s.lesson = trackOf('non-it')!.levels[0].chapters[0].lessons[0].key
  }, 300_000)

  it('scenario 1 — a signed-in Etyme user says yes once: the consent is written once and she is sent to her course', async () => {
    as(MAKER)
    expect(await hasLearnConsent(s.person)).toBe(false)
    const r = await json(await consentPost(req('POST', '/api/learnai/consent', { course: 'non-it', next: '/learn/tapin/non-it' })))
    expect(r.status, JSON.stringify(r.body)).toBe(200)
    expect(r.body.data).toEqual({ written: true, next: '/learn/tapin/non-it' })
    expect(await consentEvents()).toBe(1)
    const ev = await prisma.event.findFirstOrThrow({ where: { type: CONSENT_EVENT, subjectId: s.person } })
    expect(ev.actorPersonId).toBe(s.person)
    expect((ev.payload as any).course).toBe('non-it')
  })

  it('scenario 2 — a second visit finds the yes on record: nothing is asked or written again', async () => {
    as(MAKER)
    expect(await hasLearnConsent(s.person)).toBe(true)
    const r = await json(await consentPost(req('POST', '/api/learnai/consent', { course: 'founder', next: '/learn/tapin/founder' })))
    expect(r.body.data.written).toBe(false)
    expect(await consentEvents()).toBe(1)
  })

  it('scenario 3 — "Not now" writes nothing and enrolls nobody: the card only closes', async () => {
    const view = src('src/lib/public-site/learn-directory-view.tsx')
    // The only write is behind Continue; Not now just closes the card.
    expect(view).toMatch(/data-consent-no>/)
    expect(view).toMatch(/onClick=\{\(\) => setAsk\(null\)\} data-consent-no/)
    expect(view.match(/\/api\/learnai\/consent/g)).toHaveLength(1)
    expect(await prisma.enrollment.count({ where: { personId: s.person } })).toBe(0)
  })

  it('scenario 4 — signed out: the yes is refused, nothing is saved on any record, and the lesson still opens', async () => {
    signOut()
    const before = await prisma.event.count()
    expect((await consentPost(req('POST', '/api/learnai/consent', { course: 'non-it' }))).status).toBe(401)
    const p = await progressPost(req('POST', '/api/learn/tapin/progress', { track: 'non-it', lessonKey: s.lesson }), { params: Promise.resolve({ tenant: 'tapin' }) })
    expect(p.status).toBe(401)
    expect(await prisma.event.count()).toBe(before)
    const page = src('src/app/learn/[tenant]/[track]/[lesson]/page.tsx')
    expect(page).toMatch(/if \(step\.kind === 'complete' && !\(await getSessionEmail\(\)\)\) redirect\(/)
    expect(src('src/app/learn/_components/use-progress.ts')).toContain("sessionStorage.setItem")
  })

  it('scenario 5 — a signed-in learner\'s lesson is saved on her record and logged', async () => {
    as(MAKER)
    const r = await json(await progressPost(req('POST', '/api/learn/tapin/progress', { track: 'non-it', lessonKey: s.lesson }), { params: Promise.resolve({ tenant: 'tapin' }) }))
    expect(r.status, JSON.stringify(r.body)).toBe(200)
    expect(r.body.data.progress.done).toContain(s.lesson)
    const log = await prisma.event.findFirstOrThrow({ where: { type: 'learn.progress_saved', actorPersonId: s.person } })
    expect((log.payload as any).lessonKey).toBe(s.lesson)
  })

  it('scenario 6 — a signed-out learner at a project is sent to sign in, and the submit route refuses her', async () => {
    signOut()
    const shell = src('src/app/learn/_components/lesson-shell.tsx')
    expect(shell).toContain('Sign in to submit your project')
    expect(shell).toMatch(/href=\{lessonSignInHref\(tenant, href\(step\.key\)\)\}>Sign in to submit your project/)
    const r = await submitPost(req('POST', '/api/learn/tapin/projects', { track: 'non-it', projectKey: 'x', answers: {} }), { params: Promise.resolve({ tenant: 'tapin' }) })
    expect(r.status).toBe(401)
  })

  it('scenario 7 — lessons done before signing in join her record only on her yes', async () => {
    const hook = src('src/app/learn/_components/use-progress.ts')
    // On load the hook only offers; the merge is sent from keep(), her yes.
    const load = hook.slice(hook.indexOf('useEffect('), hook.indexOf('const save'))
    expect(load).not.toContain('merge:')
    expect(hook.slice(hook.indexOf('keep: () =>'))).toContain('merge: o.local')
    as(MAKER)
    const other = trackOf('non-it')!.levels[0].chapters[0].lessons[1].key
    const r = await json(await progressPost(req('POST', '/api/learn/tapin/progress', { track: 'non-it', merge: { done: [other], ticks: {}, parts: {} } }), { params: Promise.resolve({ tenant: 'tapin' }) }))
    expect(r.status).toBe(200)
    expect(r.body.data.progress.done).toContain(other)
    const kept = await prisma.event.findFirstOrThrow({ where: { type: 'learn.progress_saved', actorPersonId: s.person }, orderBy: { seq: 'desc' } })
    expect((kept.payload as any).kept).toBe(1)
  })
})
