import { describe, it, expect, beforeAll } from 'vitest'
import { NextRequest } from 'next/server'
import { prisma, freshWorld } from './harness'
import { middleware } from '@/middleware'
import { createCompany } from '@/lib/company-create'
import { publicSite } from '@/lib/public-site'

/**
 * Decision 174: a tenant's address is always its own door. Five scenarios
 * on the seeded world, each through the real middleware and the real door
 * route the address is rewritten to.
 */

const at = (host: string, path = '/') => new NextRequest(new URL(`https://${host}${path}`), { headers: { host } })
const rewrittenTo = async (host: string) => (await middleware(at(host))).headers.get('x-middleware-rewrite')

/**
 * What the door route draws for a slug. The page (`app/site/[slug]/page.tsx`)
 * renders the firm's page when this reader answers and calls notFound()
 * otherwise, which serves the 404 "not set up" page; a unit test holds the
 * page to that, so here the reader stands for the route.
 */
async function door(slug: string): Promise<'PAGE' | 'NOT_SET_UP'> {
  return (await publicSite(slug)) ? 'PAGE' : 'NOT_SET_UP'
}

let existing = ''


beforeAll(async () => {
  await freshWorld()
  // The seed gives no world firm a live page; Vertex Global opens its own,
  // as an Owner who switched the Website on would.
  existing = 'world-vertex-global'
  await prisma.company.update({ where: { slug: existing }, data: { siteLiveAt: new Date(), claimedAt: new Date(), pluginsOn: ['WEBSITE'] } })
  expect(await publicSite(existing), 'the seeded world holds a firm with a live door').not.toBeNull()
}, 300_000)

describe('a tenant address is always its own door (decision 174)', () => {
  it('a brand-new tenant created now has its site on its record and its address opens its own door, never the home page', async () => {
    const owner = await prisma.person.create({ data: { name: 'Nadia Okafor', primaryEmail: 'nadia@brightfield.example' } })
    const made = await createCompany({ name: 'Brightfield Talent', kind: 'VENDOR', slug: 'brightfield-talent', domain: 'brightfield.example', byPersonId: owner.id, seatAsOwner: true, claimDomain: true, startsSetup: true })
    const row = await prisma.company.findUniqueOrThrow({ where: { id: made.company.id }, select: { siteLiveAt: true, siteTemplate: true } })
    expect(row.siteLiveAt, 'the site is on the record the moment the tenant exists').not.toBeNull()
    expect(row.siteTemplate).toBe('STATIC')
    expect(await rewrittenTo('brightfield-talent.etyme.com')).toBe('https://brightfield-talent.etyme.com/site/brightfield-talent')
    // Off by default (records 121, 123): the door says it is not set up yet.
    expect(await door('brightfield-talent')).toBe('NOT_SET_UP')
    // The Owner switches the Website on: the same address draws her page, nothing else to provision.
    await prisma.company.update({ where: { id: made.company.id }, data: { pluginsOn: { push: 'WEBSITE' } } })
    expect(await door('brightfield-talent')).toBe('PAGE')
    expect((await publicSite('brightfield-talent'))?.name).toBe('Brightfield Talent')
  })

  it('an existing tenant with a live site opens its own page at its address', async () => {
    expect(await rewrittenTo(`${existing}.etyme.com`)).toBe(`https://${existing}.etyme.com/site/${existing}`)
    expect(await door(existing)).toBe('PAGE')
  })

  it('a firm another firm wrote down has no site, and its address says it is not set up rather than showing the home page', async () => {
    const lister = await prisma.person.create({ data: { name: 'Owen Hart', primaryEmail: 'owen@listing.example' } })
    const shell = await createCompany({ name: 'Quillfield Labor', kind: 'VENDOR', slug: 'quillfield-labor', domain: null, byPersonId: lister.id, seatAsOwner: false, claimDomain: false, startsSetup: false })
    const row = await prisma.company.findUniqueOrThrow({ where: { id: shell.company.id }, select: { siteLiveAt: true } })
    expect(row.siteLiveAt).toBeNull()
    expect(await rewrittenTo('quillfield-labor.etyme.com')).toBe('https://quillfield-labor.etyme.com/site/quillfield-labor')
    expect(await door('quillfield-labor')).toBe('NOT_SET_UP')
  })

  it('an address no firm holds says it is not set up, never the home page and never another firm’s door', async () => {
    expect(await rewrittenTo('nobody-holds-this.etyme.com')).toBe('https://nobody-holds-this.etyme.com/site/nobody-holds-this')
    expect(await door('nobody-holds-this')).toBe('NOT_SET_UP')
  })

  it('www and the bare address keep Etyme’s own home page', async () => {
    expect(await rewrittenTo('www.etyme.com')).toBeNull()
    expect(await rewrittenTo('etyme.com')).toBeNull()
  })
})
