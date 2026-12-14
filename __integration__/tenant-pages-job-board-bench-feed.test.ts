import { describe, it, expect, beforeAll, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import * as React from 'react'
import { createElement } from 'react'
import { NextRequest } from 'next/server'
import { prisma, resetDatabase } from './harness'

const h = vi.hoisted(() => ({ caller: null as any }))
vi.mock('@/lib/api-context', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api-context')>()),
  getCallerContext: async () => ({ caller: h.caller, error: null }),
}))

import { publicSite } from '@/lib/public-site'
import { SiteView } from '@/app/site/[slug]/site-view'
import { POST as apply } from '@/app/api/site/[slug]/apply/route'
import { POST as ask } from '@/app/api/site/[slug]/ask/route'
import { POST as join } from '@/app/api/site/[slug]/join/route'
import { GET as boardGet, POST as boardDraft, PATCH as boardSay, PUT as boardAreas } from '@/app/api/settings/job-board/route'
import { internalStateWords, POOL_SAYS } from '@/lib/public-site/board'

/**
 * Record 157: a tenant page is a job board, a bench and a feed, made from
 * the tenant's record only. Made-up firms on reserved domains.
 */

// The integration config compiles JSX to React.createElement, so the page's
// own components need React in scope when this file renders them.
;(globalThis as any).React = React

const SLUG = 'board-walk-staffing'
const s: Record<string, string> = {}

const post = (url: string, body: unknown) =>
  new NextRequest(`http://x${url}`, { method: 'POST', body: JSON.stringify({ filledInMs: 6000, ...body as object }) })
const params = { params: Promise.resolve({ slug: SLUG }) }
const owner = () => ({
  person: { id: s.owner, name: 'Rae Owner', primaryEmail: 'rae@board-walk.example', timezone: null },
  company: { id: s.firm, name: 'Board Walk Staffing', kind: 'VENDOR' },
  context: { id: 'ctx-owner', type: 'VENDOR', companyId: s.firm, roleId: s.ownerRole },
  permissions: ['*'], isService: false,
})
const admin = () => ({ ...owner(), person: { ...owner().person, id: s.admin }, context: { ...owner().context, roleId: s.adminRole } })
const settings = (method: 'POST' | 'PATCH' | 'PUT', body: unknown) =>
  new NextRequest('http://x/api/settings/job-board', { method, body: JSON.stringify(body) })
const page = async () => renderToStaticMarkup(createElement(SiteView, { site: (await publicSite(SLUG))! }))

beforeAll(async () => {
  await resetDatabase()
  process.env.NEXTAUTH_SECRET = process.env.NEXTAUTH_SECRET || 'integration-test-secret'
  const firm = await prisma.company.create({
    data: { name: 'Board Walk Staffing', slug: SLUG, kind: 'VENDOR', currency: 'USD', domain: 'board-walk.example', claimedAt: new Date(), siteLiveAt: new Date(), pluginsOn: ['WEBSITE'] },
  })
  s.firm = firm.id
  const client = await prisma.company.create({ data: { name: 'Harlow Mills', slug: 'harlow-mills-test', kind: 'CLIENT', currency: 'USD', domain: 'harlow.example' } })
  s.client = client.id
  s.ownerRole = (await prisma.role.create({ data: { companyId: firm.id, name: 'Owner', permissions: ['*'] } })).id
  s.adminRole = (await prisma.role.create({ data: { companyId: firm.id, name: 'Admin', permissions: ['company.manage'] } })).id
  s.owner = (await prisma.person.create({ data: { name: 'Rae Owner', primaryEmail: 'rae@board-walk.example' } })).id
  s.admin = (await prisma.person.create({ data: { name: 'Ada Admin', primaryEmail: 'ada@board-walk.example' } })).id
  await prisma.context.create({ data: { personId: s.owner, companyId: firm.id, type: 'EMPLOYEE', roleId: s.ownerRole } })

  // Jobs: one public, one never flagged, one client job mirrored from a real
  // request at the client, one naming a client with nothing behind it.
  s.publicJob = (await prisma.requirement.create({ data: { companyId: firm.id, title: 'Data engineer', skills: ['Spark'], openToNetwork: true, workMode: 'REMOTE' } })).id
  s.privateJob = (await prisma.requirement.create({ data: { companyId: firm.id, title: 'Secret payroll analyst', skills: ['Payroll'] } })).id
  const real = await prisma.requirement.create({ data: { companyId: client.id, title: 'Plant controls engineer', skills: ['PLC'] } })
  s.clientJob = (await prisma.requirement.create({
    data: { companyId: firm.id, title: 'Controls engineer', skills: ['PLC'], openToNetwork: true, endClientCompanyId: client.id, endClientVisible: true, mirroredFromId: real.id },
  })).id
  s.invented = (await prisma.requirement.create({
    data: { companyId: firm.id, title: 'Invented client role', skills: ['Excel'], openToNetwork: true, endClientCompanyId: client.id, endClientVisible: true },
  })).id

  // Bench: one shown (yes to being shown beyond the firm), one only asked.
  const shown = await prisma.person.create({ data: { name: 'Priya Shown', primaryEmail: 'priya@bench.example' } })
  const sp = await prisma.consultantProfile.create({ data: { personId: shown.id, headline: 'SAP FICO consultant', skills: ['SAP FICO'], location: 'Austin, TX' } })
  s.shownListing = (await prisma.benchListing.create({
    data: { consultantId: sp.id, companyId: firm.id, tier: 'MARKETING', state: 'GRANTED', showInMatches: true, firmName: 'Priya S.' },
  })).id
  const asked = await prisma.person.create({ data: { name: 'Quinn Asked', primaryEmail: 'quinn@bench.example' } })
  const ap = await prisma.consultantProfile.create({ data: { personId: asked.id, headline: 'Java developer', skills: ['Java'] } })
  s.askedListing = (await prisma.benchListing.create({ data: { consultantId: ap.id, companyId: firm.id, tier: 'MARKETING', state: 'INVITED', invitedAt: new Date() } })).id
}, 180_000)

describe('the job board', () => {
  it('a public-flagged job appears and an unflagged job does not', async () => {
    const site = (await publicSite(SLUG))!
    const ids = site.board.map((j) => j.id)
    expect(ids).toContain(s.publicJob)
    expect(ids).not.toContain(s.privateJob)
    const html = await page()
    expect(html).toContain('Data engineer')
    expect(html).not.toContain('Secret payroll analyst')
  })

  it('a client-named job appears only when that client’s requirement is real', async () => {
    const site = (await publicSite(SLUG))!
    expect(site.board.find((j) => j.id === s.clientJob)!.client).toBe('Harlow Mills')
    expect(site.board.find((j) => j.id === s.invented)!.client).toBeNull()
  })

  it('a drafted pipeline role is not public until the owner says yes', async () => {
    h.caller = owner()
    const made = await boardDraft(settings('POST', { skillFamily: 'SAP FICO' }))
    expect(made.status).toBe(201)
    s.pool = (await made.json()).data.id
    expect((await publicSite(SLUG))!.board.map((j) => j.id)).not.toContain(s.pool)
    expect(await prisma.automationLog.count({ where: { action: 'POOL_ROLE_DRAFTED', companyId: s.firm } })).toBe(1)

    h.caller = admin()
    expect((await boardSay(settings('PATCH', { id: s.pool, public: true }))).status).toBe(403)
    expect((await publicSite(SLUG))!.board.map((j) => j.id)).not.toContain(s.pool)

    h.caller = owner()
    const yes = await boardSay(settings('PATCH', { id: s.pool, public: true }))
    expect(yes.status).toBe(200)
    expect((await publicSite(SLUG))!.board.map((j) => j.id)).toContain(s.pool)
    const ev = await prisma.event.findFirst({ where: { type: 'requirement.published', subjectId: s.pool } })
    expect(ev?.actorPersonId).toBe(s.owner)
    const list = await (await boardGet(new NextRequest('http://x/api/settings/job-board'))).json()
    expect(list.data.jobs.find((j: any) => j.id === s.pool)).toMatchObject({ pool: true, onPage: true })
  })

  it('a pipeline role says it is a talent pool and names no client', async () => {
    // Even a pool role that carries a real client underneath names nobody.
    await prisma.requirement.update({ where: { id: s.pool }, data: { endClientCompanyId: s.client, endClientVisible: true } })
    const site = (await publicSite(SLUG))!
    const pool = site.board.find((j) => j.id === s.pool)!
    expect(pool).toMatchObject({ kind: 'POOL', client: null })
    const html = await page()
    const card = html.slice(html.indexOf(`data-job="${s.pool}"`), html.indexOf('</details>', html.indexOf(`data-job="${s.pool}"`)))
    expect(card).toContain(POOL_SAYS)
    expect(card).not.toContain('Harlow')
  })

  it('Apply writes the candidate to the firm’s record with their own yes', async () => {
    const without = await apply(post(`/api/site/${SLUG}/apply`, { requirementId: s.publicJob, name: 'Lee Applicant', email: 'lee@apply.example' }), params)
    expect(without.status).toBe(422)
    expect(await prisma.pageAsk.count({ where: { requirementId: s.publicJob } })).toBe(0)

    const res = await apply(post(`/api/site/${SLUG}/apply`, { requirementId: s.publicJob, name: 'Lee Applicant', email: 'lee@apply.example', consent: true }), params)
    expect(res.status, JSON.stringify(await res.clone().json())).toBe(200)
    const row = await prisma.pageAsk.findFirst({ where: { requirementId: s.publicJob } })
    expect(row).toMatchObject({ companyId: s.firm, replyTo: 'lee@apply.example', name: 'Lee Applicant' })
    expect(row!.consentAt).not.toBeNull()
    // Her yes to being put forward is still the letter's: the listing waits.
    const listing = await prisma.benchListing.findFirst({ where: { companyId: s.firm, consultant: { person: { primaryEmail: 'lee@apply.example' } } } })
    expect(listing?.state).toBe('INVITED')
  })

  it('Apply carries her start day, rate, years and work type, and a wrong one is named (parity B8)', async () => {
    const base = { requirementId: s.publicJob, name: 'Kim Applicant', email: 'kim@apply.example', consent: true }
    const bad = await apply(post(`/api/site/${SLUG}/apply`, { ...base, years: '7.5' }), params)
    expect(bad.status).toBe(422)
    expect((await bad.json()).error.field).toBe('years')
    expect(await prisma.pageAsk.count({ where: { replyTo: 'kim@apply.example' } })).toBe(0)

    const res = await apply(post(`/api/site/${SLUG}/apply`, {
      ...base, availableFrom: '2027-01-04', expectedRate: '85', currency: 'usd', years: '7', workType: 'REMOTE',
    }), params)
    expect(res.status, JSON.stringify(await res.clone().json())).toBe(200)
    const row = await prisma.pageAsk.findFirst({ where: { replyTo: 'kim@apply.example' } })
    expect(row!.asked).toContain('Available from 2027-01-04.')
    expect(row!.asked).toContain('Expects 85 USD an hour.')
    expect(row!.asked).toContain('7 years of experience.')
    expect(row!.asked).toContain('Wants remote work.')
  })

  it('an unflagged job cannot be applied to', async () => {
    const res = await apply(post(`/api/site/${SLUG}/apply`, { requirementId: s.privateJob, name: 'Lee Applicant', email: 'lee@apply.example', consent: true }), params)
    expect(res.status).toBe(404)
    expect(await prisma.pageAsk.count({ where: { requirementId: s.privateJob } })).toBe(0)
  })
})

describe('the bench', () => {
  it('a bench card without consent shows no name or photo', async () => {
    const html = await page()
    expect(html).toContain('SAP FICO consultant')
    expect(html).not.toContain('Priya')
    expect(html).not.toContain('<img')
    expect(html).not.toContain('Quinn')
    expect(html).not.toContain('Java developer')
  })

  it('the bench count on the page equals the record', async () => {
    const site = (await publicSite(SLUG))!
    const onRecord = await prisma.benchListing.count({
      where: { companyId: s.firm, state: 'GRANTED', revokedAt: null, showInMatches: true },
    })
    expect(site.comingFree.length).toBe(onRecord)
    expect(await page()).toContain(`data-bench-count="${onRecord}"`)
  })

  it('Join the bench and Ask about this consultant land on the record', async () => {
    const before = await prisma.benchListing.count({ where: { companyId: s.firm } })
    const j = await join(post(`/api/site/${SLUG}/join`, { name: 'Mo Joiner', email: 'mo@join.example' }), params)
    expect(j.status).toBe(200)
    expect(await prisma.benchListing.count({ where: { companyId: s.firm } })).toBe(before + 1)

    const a = await ask(post(`/api/site/${SLUG}/ask`, { email: 'buyer@harlow.example', asked: 'Is she free in March?', benchListingId: s.shownListing }), params)
    expect(a.status, JSON.stringify(await a.clone().json())).toBe(200)
    expect(await prisma.pageAsk.count({ where: { benchListingId: s.shownListing } })).toBe(1)

    const hidden = await ask(post(`/api/site/${SLUG}/ask`, { email: 'buyer@harlow.example', asked: 'And this one?', benchListingId: s.askedListing }), params)
    expect(hidden.status).toBe(404)
    expect(await prisma.pageAsk.count({ where: { benchListingId: s.askedListing } })).toBe(0)
  })
})

describe('the feed', () => {
  it('every feed item traces to a real ledger event', async () => {
    const site = (await publicSite(SLUG))!
    expect(site.feed.length).toBeGreaterThan(0)
    for (const f of site.feed) {
      const model = (prisma as any)[f.source.type[0].toLowerCase() + f.source.type.slice(1)]
      const row = await model.findUnique({ where: { id: f.source.id }, select: { id: true } })
      expect(row, `${f.source.type} ${f.source.id}`).not.toBeNull()
    }
    expect(site.feed.map((f) => f.source.id)).not.toContain(s.privateJob)
    expect(site.feed.map((f) => f.source.id)).not.toContain(s.askedListing)
    const days = site.feed.map((f) => f.on)
    expect([...days].sort().reverse()).toEqual(days)
  })
})

describe('her name and photo on the card (record 158)', () => {
  beforeAll(async () => {
    const yes = new Date()
    const mk = async (name: string, email: string, headline: string, photoUrl: string | null, nameYes: boolean, photoYes: boolean) => {
      const p = await prisma.person.create({ data: { name, primaryEmail: email } })
      const c = await prisma.consultantProfile.create({ data: { personId: p.id, headline, skills: ['Python'], photoUrl } })
      return (await prisma.benchListing.create({
        data: {
          consultantId: c.id, companyId: s.firm, tier: 'MARKETING', state: 'GRANTED', showInMatches: true,
          showNameOnPageAt: nameYes ? yes : null, showPhotoOnPageAt: photoYes ? yes : null,
        },
      })).id
    }
    s.named = await mk('Nia Named', 'nia@bench.example', 'Data analyst', 'https://img.example/nia.jpg', true, true)
    s.photoOnly = await mk('Otto Photoless', 'otto@bench.example', 'QA engineer', 'https://img.example/otto.jpg', false, true)
    s.plainHttp = await mk('Pat Plain', 'pat@bench.example', 'Data steward', 'http://img.example/pat.jpg', false, true)
    s.noYes = await mk('Rob Quiet', 'rob@bench.example', 'ETL developer', 'https://img.example/rob.jpg', false, false)
  })

  it('a bench card shows the name only when cardIdentity allows it', async () => {
    const site = (await publicSite(SLUG))!
    expect(site.comingFree.find((c) => c.listingId === s.named)!.name).toBe('Nia Named')
    expect(site.comingFree.find((c) => c.listingId === s.photoOnly)!.name).toBeNull()
    const html = await page()
    expect(html).toContain('Nia Named')
    expect(html).not.toContain('Otto')
    expect(html).not.toContain('Rob Quiet')
  })

  it('a card without consent still shows no name or photo', async () => {
    const html = await page()
    expect(html).not.toContain('Priya')
    expect(html).not.toContain('rob.jpg')
    const site = (await publicSite(SLUG))!
    const priya = site.comingFree.find((c) => c.listingId === s.shownListing)!
    expect(priya).toMatchObject({ name: null, photoUrl: null })
  })

  it('a photo renders only from her consented https address', async () => {
    const html = await page()
    expect(html).toMatch(/<img[^>]*src="https:\/\/img\.example\/nia\.jpg"[^>]*alt="Nia Named"/)
    expect(html).toMatch(/<img[^>]*src="https:\/\/img\.example\/otto\.jpg"[^>]*alt="Consultant photo"/)
    expect(html).toMatch(/<img[^>]*nia\.jpg[^>]*loading="lazy"/)
    expect(html).not.toContain('pat.jpg')
    expect(html).not.toContain('rob.jpg')
  })
})

describe('the feed dates and take-downs', () => {
  it('job posted is dated by the owner’s yes', async () => {
    await prisma.requirement.update({ where: { id: s.pool }, data: { createdAt: new Date('2026-01-05T12:00:00Z') } })
    const ev = await prisma.event.findFirst({ where: { type: 'requirement.published', subjectId: s.pool }, orderBy: { occurredAt: 'desc' } })
    const site = (await publicSite(SLUG))!
    const day = ev!.occurredAt.toISOString().slice(0, 10)
    expect(site.board.find((j) => j.id === s.pool)!.postedOn).toBe(day)
    const line = site.feed.find((f) => f.kind === 'JOB_POSTED' && f.source.id === s.pool)!
    expect(line.on).toBe(day)
    expect(line.on).not.toBe('2026-01-05')
    // A job with no yes on the record carries no posted date and no line.
    expect(site.board.find((j) => j.id === s.publicJob)!.postedOn).toBeNull()
    expect(site.feed.map((f) => f.source.id)).not.toContain(s.publicJob)
  })

  it('taking a job off the page writes an unpublished event, not a settings change', async () => {
    h.caller = owner()
    const before = (await publicSite(SLUG))!.feed.find((f) => f.source.id === s.pool)!
    const off = await boardSay(settings('PATCH', { id: s.pool, public: false }))
    expect(off.status).toBe(200)
    const ev = await prisma.event.findFirst({ where: { type: 'requirement.unpublished', subjectId: s.pool } })
    expect(ev?.actorPersonId).toBe(s.owner)
    expect(await prisma.event.count({ where: { type: 'site.settings_saved', subjectId: s.pool } })).toBe(0)
    const site = (await publicSite(SLUG))!
    expect(site.board.map((j) => j.id)).not.toContain(s.pool)
    const after = site.feed.find((f) => f.source.id === s.pool)!
    expect(after.on).toBe(before.on)
    expect(after.says).toBe('Job posted')
  })
})

describe('specialization areas (Amendment 3)', () => {
  /** The ids drawn under one area, in the order drawn: the slice between its own marker and the next. */
  const under = (html: string, kind: string, area: string) => {
    const mark = `data-area="${area}" data-area-of="${kind}"`
    const at = html.indexOf(mark)
    if (at < 0) return null
    const next = html.indexOf('data-area-of=', at + mark.length)
    return html.slice(at, next < 0 ? undefined : next)
  }

  it('the board groups postings by the firm’s specialization areas', async () => {
    h.caller = owner()
    expect((await boardSay(settings('PATCH', { id: s.pool, public: true }))).status).toBe(200)
    const site = (await publicSite(SLUG))!
    // The record proves SAP FICO (a person on the bench who granted the firm her listing).
    expect(site.areas.map((a) => a.name)).toContain('SAP FICO')
    const html = await page()
    // The pool role drafted from the SAP FICO family is filed under its area.
    expect(under(html, 'board', 'SAP FICO')).toContain(`data-job="${s.pool}"`)
    // The bench card with that skill is grouped under the same area.
    expect(under(html, 'bench', 'SAP FICO')).toContain(`data-bench-card="${s.shownListing}"`)
    // A job with no proven area is still on the page, under the plain group.
    expect(under(html, 'board', '')).toContain(`data-job="${s.publicJob}"`)
  })

  it('an area is shown only with evidence on the record or the owner’s own naming', async () => {
    const site = (await publicSite(SLUG))!
    // Java has an asked listing and no yes: not evidence, so no area.
    expect(site.areas.map((a) => a.name)).not.toContain('Java')
    for (const a of site.areas) expect(a.evidence).toBeGreaterThan(0)
  })

  it('the owner names, renames and orders the areas, and her yes is on the ledger', async () => {
    h.caller = admin()
    expect((await boardAreas(settings('PUT', { areas: [{ name: 'Made up', skills: [] }] }))).status).toBe(403)
    h.caller = owner()
    const r = await boardAreas(settings('PUT', { areas: [{ name: 'Data', skills: ['Spark'] }, { name: 'SAP Finance', skills: ['SAP FICO'] }] }))
    expect(r.status).toBe(200)
    const site = (await publicSite(SLUG))!
    expect(site.areas.map((a) => a.name)).toEqual(['Data', 'SAP Finance'])
    expect(site.areas.every((a) => a.by === 'OWNER')).toBe(true)
    const html = await page()
    expect(under(html, 'board', 'Data')).toContain(`data-job="${s.publicJob}"`)
    expect(under(html, 'board', 'SAP Finance')).toContain(`data-job="${s.pool}"`)
    expect(html.indexOf('data-area="Data"')).toBeLessThan(html.indexOf('data-area="SAP Finance"'))
    const ev = await prisma.event.findFirst({ where: { type: 'site.settings_saved', companyId: s.firm, subjectType: 'Company' }, orderBy: { occurredAt: 'desc' } })
    expect(ev?.actorPersonId).toBe(s.owner)
    // Settings shows Etyme's suggestion beside her own naming; the suggestion is not an area.
    const got = await (await boardGet(new NextRequest('http://x/api/settings/job-board'))).json()
    expect(got.data.named.map((a: any) => a.name)).toEqual(['Data', 'SAP Finance'])
    expect(got.data.suggested.map((a: any) => a.name)).toContain('SAP FICO')
    // An empty list goes back to the areas the record proves.
    expect((await boardAreas(settings('PUT', { areas: [] }))).status).toBe(200)
    expect((await publicSite(SLUG))!.areas.every((a) => a.by === 'RECORD')).toBe(true)
  })
})

describe('the words', () => {
  it('no tenant page carries internal-state language', async () => {
    const text = (await page()).replace(/<[^>]+>/g, ' ')
    expect(internalStateWords(text)).toEqual([])
    // And empty: a firm with nothing on its board says what it is and what to do.
    await prisma.requirement.updateMany({ where: { companyId: s.firm }, data: { openToNetwork: false } })
    await prisma.benchListing.updateMany({ where: { companyId: s.firm }, data: { showInMatches: false } })
    const empty = (await page()).replace(/<[^>]+>/g, ' ')
    expect(internalStateWords(empty)).toEqual([])
    // Decision 213: an empty shelf is one line, its title and the next step.
    expect(empty).toContain('Ask what is coming')
    expect(empty).toContain('Join the bench')
  })
})
