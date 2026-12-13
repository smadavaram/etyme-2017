import { describe, it, expect, beforeAll, vi } from 'vitest'
import { as, req, json, prisma, resetDatabase } from './harness'

import { GET as list, POST as create } from '@/app/api/candidate-groups/route'
import { PATCH as rename, DELETE as remove } from '@/app/api/candidate-groups/[id]/route'
import { POST as addMany, DELETE as takeOff } from '@/app/api/candidate-groups/[id]/members/route'
import { GROUP_BATCH_MAX, GROUP_COPY, GROUP_NAME_MAX } from '@/lib/candidate-groups'

/**
 * Legacy parity B14: a firm keeps named groups of its own candidates and
 * adds many to one at once. A group is the firm's alone; it never widens
 * who the firm may read, and a candidate the firm can no longer read
 * drops out of what it is shown. Made-up firms on reserved domains.
 */
const s: Record<string, string> = {}
const seat = {
  owner: 'ines@northlight-staffing.example',
  reader: 'paul@northlight-staffing.example',
  none: 'rae@northlight-staffing.example',
  other: 'june@pine-row-talent.example',
}

const firm = async (key: string, name: string, slug: string) => {
  const co = await prisma.company.create({ data: { name, slug, kind: 'VENDOR', currency: 'USD', domain: `${slug}.example`, claimedAt: new Date() } })
  s[key] = co.id
}
const seatAt = async (company: string, email: string, name: string, permissions: string[]) => {
  const role = await prisma.role.create({ data: { companyId: company, name: `${name} role`, permissions } })
  const p = await prisma.person.create({ data: { name, primaryEmail: email } })
  await prisma.context.create({ data: { personId: p.id, companyId: company, type: 'EMPLOYEE', roleId: role.id } })
}
/** A candidate with a live bench listing to one firm. */
const candidate = async (key: string, name: string, company: string) => {
  const p = await prisma.person.create({ data: { name, primaryEmail: `${key}@candidates.example` } })
  const profile = await prisma.consultantProfile.create({ data: { personId: p.id, skills: ['Procurement'], visibility: 'INTERNAL' } })
  const listing = await prisma.benchListing.create({ data: { consultantId: profile.id, companyId: company, tier: 'RETAINED', state: 'GRANTED', grantedAt: new Date() } })
  s[key] = profile.id
  s[`${key}Listing`] = listing.id
}
const at = (id: string) => ({ params: Promise.resolve({ id }) })
const groupsOf = async (who: string) => {
  as(who)
  return json(await list(req('GET', '/api/candidate-groups')))
}
const make = async (who: string, body: unknown) => {
  as(who)
  return json(await create(req('POST', '/api/candidate-groups', body)))
}
const add = async (who: string, id: string, body: unknown) => {
  as(who)
  return json(await addMany(req('POST', `/api/candidate-groups/${id}/members`, body), at(id)))
}
const off = async (who: string, id: string, body: unknown) => {
  as(who)
  return json(await takeOff(req('DELETE', `/api/candidate-groups/${id}/members`, body), at(id)))
}
const members = async (groupId: string) =>
  (await prisma.candidateGroupMember.findMany({ where: { groupId }, select: { consultantId: true } })).map((m) => m.consultantId).sort()

beforeAll(async () => {
  await resetDatabase()
  process.env.NEXTAUTH_SECRET = process.env.NEXTAUTH_SECRET || 'integration-test-secret'
  await firm('a', 'Northlight Staffing', 'northlight-staffing')
  await firm('b', 'Pine Row Talent', 'pine-row-talent')
  await seatAt(s.a, seat.owner, 'Ines North', ['*'])
  await seatAt(s.a, seat.reader, 'Paul North', ['consultants.read'])
  await seatAt(s.a, seat.none, 'Rae North', ['requirements.read'])
  await seatAt(s.b, seat.other, 'June Pine', ['*'])
  for (const [key, name] of [['c1', 'Ana Ruiz'], ['c2', 'Ben Okoro'], ['c3', 'Cara Lind'], ['c4', 'Dev Shah'], ['c5', 'Eli Voss']] as const) {
    await candidate(key, name, s.a)
  }
  // One candidate only the other firm may read.
  await candidate('theirs', 'Fay Marsh', s.b)
}, 180_000)

describe('who may read and change a firm’s groups', () => {
  it('a firm with no group yet is answered an empty list, and told whether this seat may change it', async () => {
    const r = await groupsOf(seat.owner)
    expect(r.status).toBe(200)
    expect(r.body.data).toEqual({ groups: [], mayChange: true })
  })

  it('a seat that may only read candidates reads the groups and is told it may not change them', async () => {
    const r = await groupsOf(seat.reader)
    expect(r.status).toBe(200)
    expect(r.body.data.mayChange).toBe(false)
  })

  it('a seat that may not read candidates is refused the groups', async () => {
    const r = await groupsOf(seat.none)
    expect(r.status).toBe(403)
    expect(r.body.error.code).toBe('FORBIDDEN')
  })

  it('a seat that may only read candidates cannot create a group, and none is written', async () => {
    const r = await make(seat.reader, { name: 'Analysts' })
    expect(r.status).toBe(403)
    expect(await prisma.candidateGroup.count()).toBe(0)
  })
})

describe('a name that is refused writes nothing', () => {
  it('a missing, blank, non-text or over-long name is refused in a sentence beside the name', async () => {
    for (const [name, says] of [
      [undefined, GROUP_COPY.nameMissing], ['   ', GROUP_COPY.nameMissing],
      [{ $ne: null }, GROUP_COPY.nameNotText], ['x'.repeat(GROUP_NAME_MAX + 1), GROUP_COPY.nameTooLong],
    ] as const) {
      const r = await make(seat.owner, { name })
      expect(r.status).toBe(422)
      expect(r.body.error).toMatchObject({ field: 'name', message: says })
    }
    expect(await prisma.candidateGroup.count()).toBe(0)
  })

  it('a good name with a bad list of candidates is refused whole, and no group is written', async () => {
    const r = await make(seat.owner, { name: 'Analysts', candidateIds: [s.c1, { id: s.c2 }] })
    expect(r.status).toBe(422)
    expect(r.body.error).toMatchObject({ field: 'candidateIds', message: GROUP_COPY.idsNotList })
    expect(await prisma.candidateGroup.count()).toBe(0)
  })
})

describe('creating a group and adding many at once', () => {
  it('a group is created with its tidied name and no members', async () => {
    const r = await make(seat.owner, { name: '  Purchasing   analysts ' })
    expect(r.status).toBe(201)
    expect(r.body.data.group).toMatchObject({ name: 'Purchasing analysts', members: [] })
    expect(r.body.data.says).toBe('Created Purchasing analysts.')
    s.g1 = r.body.data.group.id
    expect((await prisma.candidateGroup.findUniqueOrThrow({ where: { id: s.g1 } })).companyId).toBe(s.a)
  })

  it('the same name in another case is refused as taken', async () => {
    const r = await make(seat.owner, { name: 'PURCHASING ANALYSTS' })
    expect(r.status).toBe(409)
    expect(r.body.error).toMatchObject({ code: 'NAME_TAKEN', field: 'name', message: GROUP_COPY.nameTaken })
    expect(await prisma.candidateGroup.count()).toBe(1)
  })

  it('another firm may keep a group of the same name', async () => {
    const r = await make(seat.other, { name: 'Purchasing analysts', candidateIds: [s.theirs] })
    expect(r.status).toBe(201)
    s.gOther = r.body.data.group.id
    expect(r.body.data.group.members).toEqual([s.theirs])
  })

  it('three candidates are added in one call, and the answer counts them', async () => {
    const r = await add(seat.owner, s.g1, { candidateIds: [s.c1, s.c2, s.c3] })
    expect(r.status).toBe(200)
    expect(r.body.data).toMatchObject({ added: 3, already: 0, leftOut: 0, says: 'Added 3 candidates to Purchasing analysts.' })
    expect([...r.body.data.group.members].sort()).toEqual([s.c1, s.c2, s.c3].sort())
    expect(await members(s.g1)).toEqual([s.c1, s.c2, s.c3].sort())
  })

  it('adding again counts who was already in it and writes no second row', async () => {
    const r = await add(seat.owner, s.g1, { candidateIds: [s.c3, s.c4, s.c3] })
    expect(r.status).toBe(200)
    expect(r.body.data).toMatchObject({ added: 1, already: 1, leftOut: 0 })
    expect(r.body.data.says).toBe('Added 1 candidate to Purchasing analysts. 1 was already in it.')
    expect(await members(s.g1)).toEqual([s.c1, s.c2, s.c3, s.c4].sort())
  })

  it('a candidate only another firm may read, and an id that is nobody, are left out and counted, never named', async () => {
    const r = await add(seat.owner, s.g1, { candidateIds: [s.c5, s.theirs, 'nobody-at-all'] })
    expect(r.status).toBe(200)
    expect(r.body.data).toMatchObject({ added: 1, already: 0, leftOut: 2 })
    expect(r.body.data.says).toBe('Added 1 candidate to Purchasing analysts. 2 are not on your candidates list and were left out.')
    expect(JSON.stringify(r.body)).not.toContain(s.theirs)
    expect(JSON.stringify(r.body)).not.toContain('Fay')
    expect(await members(s.g1)).not.toContain(s.theirs)
  })

  it('a real candidate of another firm and a made-up id are answered the same way', async () => {
    const real = await add(seat.owner, s.g1, { candidateIds: [s.theirs] })
    const made = await add(seat.owner, s.g1, { candidateIds: ['made-up-id'] })
    expect(real.status).toBe(made.status)
    expect(real.body.data.says).toBe(made.body.data.says)
    expect({ ...real.body.data, group: null }).toEqual({ ...made.body.data, group: null })
  })

  it('a new group can be made with its first candidates in the same call', async () => {
    const r = await make(seat.owner, { name: 'March starts', candidateIds: [s.c1, s.c2, s.theirs] })
    expect(r.status).toBe(201)
    expect(r.body.data).toMatchObject({ added: 2, already: 0, leftOut: 1 })
    expect(r.body.data.says).toBe('Added 2 candidates to March starts. 1 is not on your candidates list and was left out.')
    s.g2 = r.body.data.group.id
    expect(await members(s.g2)).toEqual([s.c1, s.c2].sort())
  })

  it('an empty list, a list that is not one, and more than the most at once are each refused and add nobody', async () => {
    const before = await members(s.g1)
    for (const [candidateIds, says] of [
      [[], GROUP_COPY.noneChosen], ['c1', GROUP_COPY.idsNotList],
      [Array.from({ length: GROUP_BATCH_MAX + 1 }, (_, i) => `id${i}`), GROUP_COPY.tooMany],
    ] as const) {
      const r = await add(seat.owner, s.g1, { candidateIds })
      expect(r.status).toBe(422)
      expect(r.body.error).toMatchObject({ field: 'candidateIds', message: says })
    }
    expect(await members(s.g1)).toEqual(before)
  })

  it('a seat that may only read candidates cannot add anybody', async () => {
    const before = await members(s.g2)
    const r = await add(seat.reader, s.g2, { candidateIds: [s.c3] })
    expect(r.status).toBe(403)
    expect(await members(s.g2)).toEqual(before)
  })
})

describe('reading the groups back', () => {
  it('the firm reads its groups by name, each with the ids of its members and nothing else about them', async () => {
    const r = await groupsOf(seat.owner)
    expect(r.status).toBe(200)
    expect(r.body.data.groups.map((g: any) => g.name)).toEqual(['March starts', 'Purchasing analysts'])
    const g1 = r.body.data.groups.find((g: any) => g.id === s.g1)
    expect([...g1.members].sort()).toEqual([s.c1, s.c2, s.c3, s.c4, s.c5].sort())
    expect(Object.keys(g1).sort()).toEqual(['id', 'members', 'name'])
    expect(JSON.stringify(r.body)).not.toMatch(/Ana|Ruiz|candidates\.example/)
  })

  it('the read-only seat of the same firm reads the same groups', async () => {
    const r = await groupsOf(seat.reader)
    expect(r.body.data.groups.map((g: any) => g.id).sort()).toEqual([s.g1, s.g2].sort())
  })

  it('the other firm reads only its own group, and never this firm’s', async () => {
    const r = await groupsOf(seat.other)
    expect(r.body.data.groups).toEqual([{ id: s.gOther, name: 'Purchasing analysts', members: [s.theirs] }])
  })

  it('a candidate whose listing is revoked drops out of what the firm is shown, though the row is kept', async () => {
    await prisma.benchListing.update({ where: { id: s.c5Listing }, data: { revokedAt: new Date() } })
    const r = await groupsOf(seat.owner)
    expect(r.body.data.groups.find((g: any) => g.id === s.g1).members).not.toContain(s.c5)
    expect(await members(s.g1)).toContain(s.c5)
  })

  it('and comes back when the listing stands again', async () => {
    await prisma.benchListing.update({ where: { id: s.c5Listing }, data: { revokedAt: null } })
    const r = await groupsOf(seat.owner)
    expect(r.body.data.groups.find((g: any) => g.id === s.g1).members).toContain(s.c5)
  })
})

describe('another firm’s group is the same nothing as no group', () => {
  it('adding to it, removing from it, renaming it and deleting it are each answered not found, and it is untouched', async () => {
    const before = await prisma.candidateGroup.findUniqueOrThrow({ where: { id: s.gOther }, include: { members: true } })
    const answers = [
      await add(seat.owner, s.gOther, { candidateIds: [s.c1] }),
      await off(seat.owner, s.gOther, { candidateIds: [s.theirs] }),
      (as(seat.owner), await json(await rename(req('PATCH', `/api/candidate-groups/${s.gOther}`, { name: 'Taken over' }), at(s.gOther)))),
      (as(seat.owner), await json(await remove(req('DELETE', `/api/candidate-groups/${s.gOther}`), at(s.gOther)))),
    ]
    for (const r of answers) {
      expect(r.status).toBe(404)
      expect(r.body.error.message).toBe(GROUP_COPY.notFound)
    }
    const missing = await add(seat.owner, 'no-such-group', { candidateIds: [s.c1] })
    expect(missing.status).toBe(404)
    expect(missing.body).toEqual(answers[0].body)
    expect(await prisma.candidateGroup.findUniqueOrThrow({ where: { id: s.gOther }, include: { members: true } })).toEqual(before)
  })
})

describe('taking candidates off, renaming and deleting', () => {
  it('two candidates are taken off in one call, and somebody not in it is not counted', async () => {
    const r = await off(seat.owner, s.g1, { candidateIds: [s.c1, s.c2, s.theirs] })
    expect(r.status).toBe(200)
    expect(r.body.data).toMatchObject({ removed: 2, says: 'Removed 2 candidates from Purchasing analysts.' })
    expect(await members(s.g1)).toEqual([s.c3, s.c4, s.c5].sort())
  })

  it('taking them off one group leaves them on the other', async () => {
    expect(await members(s.g2)).toEqual([s.c1, s.c2].sort())
  })

  it('taking off somebody who is not in it says so and changes nothing', async () => {
    const r = await off(seat.owner, s.g1, { candidateIds: [s.c1] })
    expect(r.status).toBe(200)
    expect(r.body.data).toMatchObject({ removed: 0, says: 'Nobody named was in Purchasing analysts.' })
  })

  it('a rename to another group’s name is refused, and to its own name in another case is taken', async () => {
    as(seat.owner)
    const taken = await json(await rename(req('PATCH', `/api/candidate-groups/${s.g2}`, { name: 'purchasing analysts' }), at(s.g2)))
    expect(taken.status).toBe(409)
    expect(taken.body.error).toMatchObject({ code: 'NAME_TAKEN', field: 'name' })
    const own = await json(await rename(req('PATCH', `/api/candidate-groups/${s.g2}`, { name: 'MARCH STARTS' }), at(s.g2)))
    expect(own.status).toBe(200)
    expect(own.body.data.group).toMatchObject({ id: s.g2, name: 'MARCH STARTS' })
    expect(own.body.data.says).toBe('Renamed to MARCH STARTS.')
    expect([...own.body.data.group.members].sort()).toEqual([s.c1, s.c2].sort())
  })

  it('a rename to a bad name is refused and the name stands', async () => {
    as(seat.owner)
    const r = await json(await rename(req('PATCH', `/api/candidate-groups/${s.g2}`, { name: '' }), at(s.g2)))
    expect(r.status).toBe(422)
    expect((await prisma.candidateGroup.findUniqueOrThrow({ where: { id: s.g2 } })).name).toBe('MARCH STARTS')
  })

  it('a seat that may only read candidates cannot rename, take off or delete', async () => {
    as(seat.reader)
    expect((await json(await rename(req('PATCH', `/api/candidate-groups/${s.g2}`, { name: 'Mine' }), at(s.g2)))).status).toBe(403)
    expect((await off(seat.reader, s.g2, { candidateIds: [s.c1] })).status).toBe(403)
    as(seat.reader)
    expect((await json(await remove(req('DELETE', `/api/candidate-groups/${s.g2}`), at(s.g2)))).status).toBe(403)
    expect(await members(s.g2)).toEqual([s.c1, s.c2].sort())
  })

  it('deleting a group removes the list and its memberships and leaves every candidate and listing as they were', async () => {
    const profiles = await prisma.consultantProfile.count()
    const listings = await prisma.benchListing.count()
    as(seat.owner)
    const r = await json(await remove(req('DELETE', `/api/candidate-groups/${s.g2}`), at(s.g2)))
    expect(r.status).toBe(200)
    expect(r.body.data).toEqual({ id: s.g2, says: 'Deleted MARCH STARTS. The candidates are unchanged.' })
    expect(await prisma.candidateGroup.findUnique({ where: { id: s.g2 } })).toBeNull()
    expect(await prisma.candidateGroupMember.count({ where: { groupId: s.g2 } })).toBe(0)
    expect(await prisma.consultantProfile.count()).toBe(profiles)
    expect(await prisma.benchListing.count()).toBe(listings)
    expect(await members(s.g1)).toEqual([s.c3, s.c4, s.c5].sort())
  })

  it('deleting it a second time is answered not found', async () => {
    as(seat.owner)
    expect((await json(await remove(req('DELETE', `/api/candidate-groups/${s.g2}`), at(s.g2)))).status).toBe(404)
  })
})

describe('when the record store fails', () => {
  it('the route answers a plain failure, writes an incident, and leaks no cause', async () => {
    const before = await prisma.incident.count()
    const real = prisma.candidateGroup.findMany
    vi.spyOn(prisma.candidateGroup, 'findMany')
      .mockImplementation(((args: any) => real.call(prisma.candidateGroup, args)) as any)
      .mockRejectedValueOnce(new Error('connection to 10.0.0.7 refused'))
    const r = await groupsOf(seat.owner)
    expect(r.status).toBe(500)
    expect(JSON.stringify(r.body)).not.toContain('10.0.0.7')
    expect(await prisma.incident.count()).toBe(before + 1)
    expect((await groupsOf(seat.owner)).status).toBe(200)
  })
})
