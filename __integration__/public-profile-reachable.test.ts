import { describe, it, expect, beforeAll, vi } from 'vitest'

vi.mock('next-auth/next', () => ({ getServerSession: async () => null }))
import { renderToStaticMarkup } from 'react-dom/server'
import * as React from 'react'
import { as, req, json, freshWorld, prisma } from './harness'
import { GET as candidates } from '@/app/api/consultants/route'
import { GET as bench } from '@/app/api/bench/route'
import { GET as herAnswerGet, POST as herAnswer } from '@/app/api/me/public-profile/route'
import { GET as publicData } from '@/app/api/c/[slug]/route'
import PublicPage from '@/app/c/[slug]/page'
import { PUBLIC_PAGE_FIELDS } from '@/lib/public-profile-link'

/**
 * The public candidate profile, reachable (Pax, 2026-12-13).
 *
 * A firm's candidate, on the seeded world. Before her yes the firm's
 * profile screen shows no link and her address answers "not found". With
 * her yes the screen carries the link, and the page and its data address
 * answer with the six safe fields only: never her rate, phone, email, work
 * authorization, the firm's notes, or her free-text intro, location or
 * availability. The moment she withdraws, both answer "not found" again and
 * the screen's link is gone.
 *
 * Her record is filled with a value for every forbidden field first, so a
 * leak would show up as that value on the page.
 */

// The integration config compiles JSX to React.createElement, so the page's
// own components need React in scope when this file renders them.
;(globalThis as any).React = React

const FIRM = 'world-brightmoor@demo.etyme.local'
const SLUG = 'public-profile-reachable'
const LEAKS = {
  phone: '+1 555 010 7788',
  email: 'reachable-check@example.invalid',
  intro: 'Call me on 555 010 7788 any evening.',
  location: 'Lakeview Heights',
  workAuth: 'H-1B',
  notes: 'Prefers remote; negotiable below floor',
}

let profileId = ''
let herEmail = ''
let herName = ''

const firmRow = async () => {
  as(FIRM)
  const c = await json(await candidates(req('GET', '/api/consultants?limit=100')))
  expect(c.status, JSON.stringify(c.body).slice(0, 300)).toBe(200)
  return (c.body.data.consultants as any[]).find((x) => x.id === profileId)
}
// Her row on the firm's own bench, wherever the tiers file it (Pax, 2026-12-13:
// the link shows from the candidate record and from the bench).
const benchRow = async () => {
  as(FIRM)
  const b = await json(await bench(req('GET', '/api/bench')))
  expect(b.status, JSON.stringify(b.body).slice(0, 300)).toBe(200)
  const rows = Object.values(b.body.data.tiers ?? {}).flat() as any[]
  return rows.find((r) => r.consultant?.id === profileId || r.consultantId === profileId)
}
const data = async (slug = SLUG) => json(await publicData(req('GET', `/api/c/${slug}`), { params: Promise.resolve({ slug }) }))
const page = async (slug = SLUG) => {
  try {
    return { html: renderToStaticMarkup(await PublicPage({ params: Promise.resolve({ slug }) })), notFound: false }
  } catch (err: any) {
    if (err?.digest === 'NEXT_NOT_FOUND' || err?.message === 'NEXT_NOT_FOUND') return { html: '', notFound: true }
    throw err
  }
}
const answer = async (yes: boolean) => {
  as(herEmail)
  const r = await json(await herAnswer(req('POST', '/api/me/public-profile', { yes })))
  expect(r.status, JSON.stringify(r.body)).toBe(200)
  return r.body.data
}

beforeAll(async () => {
  await freshWorld()
  const l = await prisma.benchListing.findFirstOrThrow({
    where: { company: { slug: 'world-brightmoor' }, state: 'GRANTED', revokedAt: null, consultant: { person: { primaryEmail: { not: '' } } } },
    select: { id: true, consultant: { select: { id: true, personId: true, person: { select: { name: true, primaryEmail: true } } } } },
  })
  await prisma.benchListing.update({ where: { id: l.id }, data: { firmNotes: LEAKS.notes } })
  profileId = l.consultant.id
  herEmail = l.consultant.person.primaryEmail
  herName = l.consultant.person.name
  await prisma.consultantProfile.update({
    where: { id: profileId },
    data: {
      slug: SLUG, pageLiveAt: null, publicAskedAt: null, publicAskedByCompanyId: null,
      phone: LEAKS.phone, bioIntro: LEAKS.intro, location: LEAKS.location, workAuth: LEAKS.workAuth,
      rateFloor: 9_700,
    },
  })
}, 600_000)

describe('before her yes: no link and no page', () => {
  it('her row on the firm’s bench carries no public page', async () => {
    const row = await benchRow()
    expect(row, 'she is on the firm’s bench').toBeTruthy()
    expect(row.publicPage).toBeNull()
  })

  it('the firm’s profile screen shows Private and no link', async () => {
    const row = await firmRow()
    expect(row, 'her record is on the firm’s Candidates list').toBeTruthy()
    expect(row.publicLink.state).toBe('PRIVATE')
    expect(row.publicLink.url).toBeNull()
  })
  it('her address answers "not found", page and data alike, without saying she exists', async () => {
    expect((await page()).notFound).toBe(true)
    const d = await data()
    expect(d.status).toBe(404)
    expect(JSON.stringify(d.body)).not.toContain(herName)
  })
})

describe('with her yes: the link on the firm’s screen, and the page serves the six safe fields', () => {
  beforeAll(async () => {
    const out = await answer(true)
    expect(out.url).toBe(`/c/${SLUG}`)
  })

  it('the firm’s profile screen carries the public link, ready to copy', async () => {
    const row = await firmRow()
    expect(row.publicLink.state).toBe('PUBLIC')
    expect(row.publicLink.url).toBe(`/c/${SLUG}`)
  })

  it('her row on the firm’s bench carries the same link, which opens her page', async () => {
    const row = await benchRow()
    expect(row.publicPage).toBe(`/c/${SLUG}`)
  })

  it('the page serves (no 404) and shows her name and title', async () => {
    const p = await page()
    expect(p.notFound).toBe(false)
    expect(p.html).toContain(herName)
    expect(p.html).toMatch(/title="?Skills|>Skills</)
  })

  it('the page shows none of the forbidden fields, nor her intro, location or availability', async () => {
    const { html } = await page()
    for (const v of Object.values(LEAKS)) expect(html).not.toContain(v)
    expect(html).not.toContain(herEmail)
    expect(html).not.toContain('$97')
    expect(html).not.toMatch(/Available now|Available from|Courses completed/)
  })

  it('the data address sends exactly the six safe fields, and none of the forbidden values', async () => {
    const d = await data()
    expect(d.status).toBe(200)
    expect(Object.keys(d.body.data).sort()).toEqual([...PUBLIC_PAGE_FIELDS].sort())
    const text = JSON.stringify(d.body)
    for (const v of Object.values(LEAKS)) expect(text).not.toContain(v)
    expect(text).not.toContain(herEmail)
    expect(text).not.toMatch(/9700|rateFloor|availability|intro|photo/)
  })
})

describe('the moment she withdraws, the link dies', () => {
  beforeAll(async () => {
    const out = await answer(false)
    expect(out.url).toBeNull()
  })

  it('the page answers "not found" at once', async () => {
    expect((await page()).notFound).toBe(true)
  })
  it('the data address answers 404 at once', async () => {
    expect((await data()).status).toBe(404)
  })
  it('her row on the firm’s bench no longer carries the link', async () => {
    const row = await benchRow()
    expect(row.publicPage).toBeNull()
  })

  it('the firm’s profile screen no longer carries the link', async () => {
    const row = await firmRow()
    expect(row.publicLink.state).toBe('PRIVATE')
    expect(row.publicLink.url).toBeNull()
  })
  it('her own page says it is private', async () => {
    as(herEmail)
    const r = await json(await herAnswerGet(req('GET', '/api/me/public-profile')))
    expect(r.body.data.state).toBe('PRIVATE')
  })
})
