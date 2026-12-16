import { describe, it, expect, beforeAll } from 'vitest'
import { as, req, json, prisma, freshWorld } from './harness'

import { GET as duplicateCheck, POST as decide } from '@/app/api/identity/route'
import { GET as tenure } from '@/app/api/tenure/route'
import { linksTo, isTombstone, liveFusionFor, type FuseManifest } from '@/lib/person-fuse'
import { daysOnSite } from '@/lib/tenure-days'

/**
 * Two records a client confirms as one person are joined into ONE
 * record, and the join can be split again.
 *
 * Ruled by the owner, 2026-12-15: "Fuse with undo". A hidden copy of
 * both originals is kept so a wrong match is split back into two, with
 * history on the right person.
 *
 *   Northbend Athletic  the client. An eighteen-month limit, BLOCK.
 *   Maya Okafor         the older record: 270 days through one supplier, ended.
 *   M Okafor            the newer record: on site from the next day through another.
 *   Nobody signs in to either.
 *
 *   Dele Adeyemi / D Adeyemi   the same shape, but Dele signs in. That
 *                              pair is never joined on the client's word.
 */

const OFFICER = 'world-northbend-compliance@demo.etyme.local'
const DAY = 86_400_000
const today = new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00Z')
const ago = (days: number) => new Date(today.getTime() - days * DAY)
const ahead = (days: number) => new Date(today.getTime() + days * DAY)

// A placement still running is counted to this moment, so the figures
// are worked out the way the page works them out, not typed here.
const FIRST = { startDate: ago(560), endDate: ago(291) }
const SECOND = { startDate: ago(290), endDate: ahead(60) }
const days = (...lines: { startDate: Date; endDate: Date }[]) => daysOnSite(lines, new Date())
// The link itself and the two logs are never moved, and reading a page writes a log row.
const NEVER_MOVED = /^(IdentityMatch|AccessLog|Event)\./

let northbend = ''
let otherClient = ''
let officerId = ''
let vendors: { id: string }[] = []
let maya = ''
let mOkafor = ''
let mayaProfile = ''
let mOkaforProfile = ''
let requirementId = ''

async function person(name: string, createdAt: Date, extra: Record<string, unknown> = {}) {
  const slug = name.toLowerCase().replace(/[^a-z]+/g, '-')
  return (await prisma.person.create({ data: { name, primaryEmail: `${slug}@fuse.test`, createdAt, ...extra } })).id
}

async function line(personId: string, vendor: number, startDate: Date, endDate: Date | null, state: string) {
  return prisma.sellContract.create({
    data: {
      companyId: vendors[vendor].id, clientCompanyId: northbend, personId,
      billRate: 10_000, startDate, endDate, state: state as any,
    },
  })
}

async function post(body: Record<string, unknown>) {
  as(OFFICER)
  return json(await decide(req('POST', '/api/identity', body)))
}

async function decideOn(body: Record<string, unknown>) {
  const r = await post(body)
  expect(r.body?.error, JSON.stringify(r.body)).toBeUndefined()
  return r.body.data as { state: string; joined: boolean; says: string }
}

async function ledgerRows(ids: string[]) {
  as(OFFICER)
  const r = await json(await tenure(req('GET', '/api/tenure')))
  expect(r.body?.error, JSON.stringify(r.body)).toBeUndefined()
  return (r.body.data.people as any[]).filter((p) => ids.includes(p.personId))
}

async function joinedOnThePage() {
  as(OFFICER)
  const r = await json(await duplicateCheck(req('GET', '/api/identity')))
  expect(r.body?.error, JSON.stringify(r.body)).toBeUndefined()
  return r.body.data.joined as { aId: string; bId: string; name: string; otherName: string; says: string }[]
}

/**
 * Every row, in every table, that names one of these records (or one of
 * these profiles), as "Table.column.rowId" → the id it names. Read from
 * the data model, so it covers tables this file has never heard of.
 */
async function everyRowNaming(personIds: string[], profileIds: string[]) {
  const out: Record<string, string> = {}
  for (const [anchor, ids] of [['Person', personIds], ['ConsultantProfile', profileIds]] as const) {
    for (const { model, column } of linksTo(anchor)) {
      const rows = await prisma.$queryRawUnsafe<{ id: string; names: string }[]>(
        `SELECT "id", "${column}" AS "names" FROM "${model}" WHERE "${column}" = ANY($1::text[]) ORDER BY "id"`, ids
      )
      for (const r of rows) if (!NEVER_MOVED.test(`${model}.`)) out[`${model}.${column}.${r.id}`] = r.names
    }
  }
  return out
}

const fusionOf = async (a: string, b: string) => {
  const [personAId, personBId] = [a, b].sort()
  const match = await prisma.identityMatch.findUniqueOrThrow({
    where: { companyId_personAId_personBId: { companyId: northbend, personAId, personBId } },
  })
  return { match, fusions: await prisma.personFusion.findMany({ where: { identityMatchId: match.id }, orderBy: { fusedAt: 'asc' } }) }
}

let before: Record<string, string> = {}
let lateLineId = ''

beforeAll(async () => {
  await freshWorld()
  northbend = (await prisma.company.findFirstOrThrow({ where: { name: 'Northbend Athletic' }, select: { id: true } })).id
  otherClient = (await prisma.company.findFirstOrThrow({ where: { kind: 'CLIENT', id: { not: northbend } }, select: { id: true } })).id
  officerId = (await prisma.person.findFirstOrThrow({ where: { primaryEmail: OFFICER }, select: { id: true } })).id
  vendors = await prisma.company.findMany({ where: { kind: { in: ['VENDOR', 'GSI'] } }, select: { id: true }, take: 2 })

  maya = await person('Maya Okafor', ago(700))
  mOkafor = await person('M Okafor', ago(300))
  await line(maya, 0, FIRST.startDate, FIRST.endDate, 'ENDED')
  await line(mOkafor, 1, SECOND.startDate, SECOND.endDate, 'IN_PROGRESS')

  // Each supplier added her as its own candidate: a seat, a profile, a
  // place on its bench, and a paper on file.
  await prisma.context.create({ data: { personId: maya, companyId: vendors[0].id, type: 'CONSULTANT', grantReason: 'added by the firm' } })
  await prisma.context.create({ data: { personId: mOkafor, companyId: vendors[1].id, type: 'CONSULTANT', grantReason: 'added by the firm' } })
  mayaProfile = (await prisma.consultantProfile.create({ data: { personId: maya, headline: 'Warehouse systems lead', skills: ['WMS'] } })).id
  mOkaforProfile = (await prisma.consultantProfile.create({ data: { personId: mOkafor, headline: 'Supply chain analyst', skills: ['SQL'] } })).id
  await prisma.benchListing.create({ data: { consultantId: mayaProfile, companyId: vendors[0].id, tier: 'RETAINED' } })
  await prisma.benchListing.create({ data: { consultantId: mOkaforProfile, companyId: vendors[1].id, tier: 'RETAINED' } })
  await prisma.verification.create({ data: { personId: mOkafor, type: 'BACKGROUND_CHECK', status: 'CLEAR', provider: 'On file', uploadedById: officerId } })

  // Both suppliers put her forward for the same job: one job takes one
  // submission a person, so the second cannot move onto the first.
  requirementId = (await prisma.requirement.create({ data: { companyId: northbend, title: 'Warehouse systems analyst' } })).id
  await prisma.submission.create({ data: { requirementId, personId: maya, fromCompanyId: vendors[0].id, toCompanyId: northbend, kind: 'BENCH', rate: 9_000 } })
  await prisma.submission.create({ data: { requirementId, personId: mOkafor, fromCompanyId: vendors[1].id, toCompanyId: northbend, kind: 'BENCH', rate: 9_500 } })

  before = await everyRowNaming([maya, mOkafor], [mayaProfile, mOkaforProfile])
}, 120_000)

describe('before anybody confirms, there are two records', () => {
  it('the Tenure page shows two rows, 270 days and about 290 days, neither past the limit', async () => {
    const rows = await ledgerRows([maya, mOkafor])
    expect(rows).toHaveLength(2)
    expect(rows.find((r) => r.personId === maya).cumulativeDays).toBe(270)
    expect(rows.every((r) => r.pastLimit === false)).toBe(true)
  })

  it('nothing is listed as joined on the Duplicate check', async () => {
    expect(await joinedOnThePage()).toEqual([])
  })
})

describe('confirming two records nobody signs in to joins them into one record', () => {
  let said = ''

  beforeAll(async () => {
    const answer = await decideOn({ aId: mOkafor, bId: maya, same: true })
    said = answer.says
    expect(answer.joined).toBe(true)
  }, 120_000)

  it('the answer says they were joined, names the record that stands, and says it can be split', async () => {
    expect(said).toContain('Joined into one record, Maya Okafor.')
    expect(said).toContain('this can be split again')
  })

  it('the older record stands and the newer one is the copy', async () => {
    const { fusions } = await fusionOf(maya, mOkafor)
    expect(fusions).toHaveLength(1)
    expect(fusions[0].survivorId).toBe(maya)
    expect(fusions[0].absorbedId).toBe(mOkafor)
    expect(fusions[0].companyId).toBe(northbend)
    expect(fusions[0].fusedById).toBe(officerId)
    expect(fusions[0].splitAt).toBeNull()
  })

  it('the copy is not deleted: it keeps its name, and its address is parked where nothing can be sent', async () => {
    const copy = await prisma.person.findUniqueOrThrow({ where: { id: mOkafor } })
    expect(copy.name).toBe('M Okafor')
    expect(isTombstone(copy.primaryEmail)).toBe(true)
    expect((await prisma.person.findUniqueOrThrow({ where: { id: maya } })).primaryEmail).toBe('maya-okafor@fuse.test')
  })

  it('her placements, her seat at the second supplier and her paper on file are all on the one record', async () => {
    expect(await prisma.sellContract.count({ where: { personId: maya, clientCompanyId: northbend } })).toBe(2)
    expect(await prisma.sellContract.count({ where: { personId: mOkafor } })).toBe(0)
    expect(await prisma.context.count({ where: { personId: maya, companyId: { in: vendors.map((v) => v.id) } } })).toBe(2)
    expect(await prisma.verification.count({ where: { personId: maya, type: 'BACKGROUND_CHECK' } })).toBe(1)
  })

  it('no row in any table still names the copy, except the link itself, the logs, and what could not move', async () => {
    const { fusions } = await fusionOf(maya, mOkafor)
    const manifest = fusions[0].manifest as unknown as FuseManifest
    const heldKeys = new Set(manifest.held.flatMap((h) => h.ids.map((id) => `${h.model}.${h.column}.${id}`)))
    const still = Object.keys(await everyRowNaming([mOkafor], []))
    const unexplained = still.filter((key) => !heldKeys.has(key))
    expect(unexplained).toEqual([])
  })

  it('nothing is blended: where both had one of something only one may have, the copy keeps its own', async () => {
    // Two profiles, and two submissions to one job.
    expect((await prisma.consultantProfile.findUniqueOrThrow({ where: { id: mOkaforProfile } })).personId).toBe(mOkafor)
    expect((await prisma.consultantProfile.findUniqueOrThrow({ where: { id: mayaProfile } })).headline).toBe('Warehouse systems lead')
    expect(await prisma.submission.count({ where: { requirementId, personId: mOkafor } })).toBe(1)
    const { fusions } = await fusionOf(maya, mOkafor)
    const held = (fusions[0].manifest as unknown as FuseManifest).held.map((h) => h.model).sort()
    expect(held).toEqual(['ConsultantProfile', 'Submission'])
  })

  it('the second supplier still finds her on its bench: the listing hangs from the profile that stands', async () => {
    const listing = await prisma.benchListing.findFirstOrThrow({ where: { companyId: vendors[1].id, consultant: { personId: maya } } })
    expect(listing.consultantId).toBe(mayaProfile)
    expect(await prisma.benchListing.count({ where: { consultantId: mOkaforProfile } })).toBe(0)
  })

  it('the Tenure page shows one row, one record, 560 days, past the limit', async () => {
    const rows = await ledgerRows([maya, mOkafor])
    expect(rows).toHaveLength(1)
    expect(rows[0].personId).toBe(maya)
    expect(rows[0].cumulativeDays).toBe(days(FIRST, SECOND))
    expect(rows[0].cumulativeDays).toBeGreaterThanOrEqual(560)
    expect(rows[0].pastLimit).toBe(true)
    // One record now, not two read as one.
    expect(rows[0].records).toBe(1)
    expect(rows[0].countedAcross).toBeNull()
  })

  it('the Duplicate check lists the join, with both names, so it can be split', async () => {
    const joined = await joinedOnThePage()
    expect(joined).toHaveLength(1)
    expect(joined[0]).toMatchObject({ aId: maya, bId: mOkafor, name: 'Maya Okafor', otherName: 'M Okafor' })
    expect(joined[0].says).toMatch(/^Joined into one record on /)
  })

  it('confirming the same pair again joins nothing twice', async () => {
    const again = await decideOn({ aId: maya, bId: mOkafor, same: true })
    expect(again.joined).toBe(true)
    expect(again.says).toContain('already joined')
    expect((await fusionOf(maya, mOkafor)).fusions).toHaveLength(1)
  })

  it('the join belongs to the client that confirmed it: another company has no join to split', async () => {
    const { match } = await fusionOf(maya, mOkafor)
    expect(await liveFusionFor(prisma, otherClient, match.id)).toBeNull()
    expect(await liveFusionFor(prisma, northbend, match.id)).not.toBeNull()
  })
})

describe('a wrong match is split back into two records', () => {
  it('splitting needs a reason, and without one nothing changes', async () => {
    const r = await post({ aId: maya, bId: mOkafor, same: false })
    expect(r.status).toBe(422)
    expect((await fusionOf(maya, mOkafor)).fusions[0].splitAt).toBeNull()
    expect(await prisma.sellContract.count({ where: { personId: mOkafor } })).toBe(0)
  })

  it('saying they are two people splits the join and says how much went back', async () => {
    // Written after the join, to the one record there was.
    lateLineId = (await line(maya, 0, ago(900), ago(880), 'ENDED')).id

    const answer = await decideOn({ aId: maya, bId: mOkafor, same: false, note: 'Different people: two dates of birth on file.' })
    expect(answer.state).toBe('DISMISSED')
    expect(answer.joined).toBe(false)
    expect(answer.says).toContain('Split back into two records.')
    expect(answer.says).toContain('went back to M Okafor')
    expect(answer.says).toContain('Recorded as two people.')
  })

  it('every row in every table names the record it named before the join', async () => {
    const after = await everyRowNaming([maya, mOkafor], [mayaProfile, mOkaforProfile])
    const { [`SellContract.personId.${lateLineId}`]: late, ...rest } = after
    expect(rest).toEqual(before)
    // What was written after the join stays on the record it was written to.
    expect(late).toBe(maya)
  })

  it('the second record has its own address back', async () => {
    expect((await prisma.person.findUniqueOrThrow({ where: { id: mOkafor } })).primaryEmail).toBe('m-okafor@fuse.test')
  })

  it('the Tenure page shows two rows again, and neither is past the limit', async () => {
    const rows = await ledgerRows([maya, mOkafor])
    expect(rows).toHaveLength(2)
    expect(rows.find((r) => r.personId === mOkafor).cumulativeDays).toBe(days(SECOND))
    expect(rows.every((r) => r.pastLimit === false && r.records === 1)).toBe(true)
  })

  it('the copy is kept as the record of what happened: who split it, when and why', async () => {
    const { fusions, match } = await fusionOf(maya, mOkafor)
    expect(match.state).toBe('DISMISSED')
    expect(fusions).toHaveLength(1)
    expect(fusions[0].splitAt).not.toBeNull()
    expect(fusions[0].splitById).toBe(officerId)
    expect(fusions[0].splitNote).toBe('Different people: two dates of birth on file.')
    expect(await joinedOnThePage()).toEqual([])
  })
})

describe('a record somebody signs in to is never joined on a company’s word', () => {
  let dele = ''
  let dAdeyemi = ''

  beforeAll(async () => {
    dele = await person('Dele Adeyemi', ago(700))
    dAdeyemi = await person('D Adeyemi', ago(300))
    await prisma.credential.create({ data: { personId: dele, provider: 'GOOGLE' as any, providerId: 'fuse-test-dele', email: 'dele-adeyemi@fuse.test' } })
    await line(dele, 0, FIRST.startDate, FIRST.endDate, 'ENDED')
    await line(dAdeyemi, 1, SECOND.startDate, SECOND.endDate, 'IN_PROGRESS')
  })

  it('confirming them records one person, joins nothing, and says the join waits for that person’s yes', async () => {
    const answer = await decideOn({ aId: dele, bId: dAdeyemi, same: true })
    expect(answer.state).toBe('CONFIRMED')
    expect(answer.joined).toBe(false)
    expect(answer.says).toContain('needs that person’s own yes')
    expect((await fusionOf(dele, dAdeyemi)).fusions).toEqual([])
  })

  it('both records are untouched: each keeps its address and its own placement', async () => {
    expect((await prisma.person.findUniqueOrThrow({ where: { id: dAdeyemi } })).primaryEmail).toBe('d-adeyemi@fuse.test')
    expect(await prisma.sellContract.count({ where: { personId: dele } })).toBe(1)
    expect(await prisma.sellContract.count({ where: { personId: dAdeyemi } })).toBe(1)
  })

  it('tenure still counts them as one person: one row, across two records, past the limit', async () => {
    const rows = await ledgerRows([dele, dAdeyemi])
    expect(rows).toHaveLength(1)
    expect(rows[0].records).toBe(2)
    expect(rows[0].cumulativeDays).toBe(days(FIRST, SECOND))
    expect(rows[0].pastLimit).toBe(true)
  })

  it('a password alone counts as signing in', async () => {
    const withPassword = await person('Efe Nwosu', ago(700), { passwordHash: 'set' })
    const without = await person('E Nwosu', ago(300))
    await line(withPassword, 0, ago(100), ago(50), 'ENDED')
    await line(without, 1, ago(40), ahead(10), 'IN_PROGRESS')
    const answer = await decideOn({ aId: withPassword, bId: without, same: true })
    expect(answer.joined).toBe(false)
    expect(await prisma.personFusion.count({ where: { OR: [{ survivorId: withPassword }, { absorbedId: without }] } })).toBe(0)
  })
})

describe('three records joined one after another come apart in reverse order', () => {
  let a = ''
  let b = ''
  let c = ''

  beforeAll(async () => {
    a = await person('Tunde Bello', ago(900))
    b = await person('T Bello', ago(600))
    c = await person('Tunde B', ago(300))
    await line(a, 0, ago(500), ago(401), 'ENDED')
    await line(b, 1, ago(400), ago(301), 'ENDED')
    await line(c, 0, ago(300), ago(201), 'ENDED')
  })

  it('the second and third join first, then that record joins the first: all three placements are on one record', async () => {
    expect((await decideOn({ aId: b, bId: c, same: true })).joined).toBe(true)
    expect(await prisma.sellContract.count({ where: { personId: b } })).toBe(2)
    expect((await decideOn({ aId: a, bId: b, same: true })).joined).toBe(true)
    expect(await prisma.sellContract.count({ where: { personId: a } })).toBe(3)
    const rows = await ledgerRows([a, b, c])
    expect(rows).toHaveLength(1)
    expect(rows[0].personId).toBe(a)
    expect(rows[0].records).toBe(1)
  })

  it('a record that is already a copy cannot be joined again', async () => {
    const r = await decideOn({ aId: a, bId: c, same: true })
    expect(r.joined).toBe(false)
    expect(r.says).toContain('already joined into another')
  })

  it('the earlier join cannot be split while the later one stands, and says which to split first', async () => {
    const r = await post({ aId: b, bId: c, same: false, note: 'Not the same person.' })
    expect(r.status).toBe(409)
    expect(r.body.error.message).toContain('Split that later join first')
    expect((await fusionOf(b, c)).match.state).toBe('CONFIRMED')
  })

  it('split in reverse order, each record has exactly its own placement back', async () => {
    await decideOn({ aId: a, bId: b, same: false, note: 'Not the same person.' })
    expect(await prisma.sellContract.count({ where: { personId: a } })).toBe(1)
    expect(await prisma.sellContract.count({ where: { personId: b } })).toBe(2)
    await decideOn({ aId: b, bId: c, same: false, note: 'Not the same person.' })
    for (const id of [a, b, c]) expect(await prisma.sellContract.count({ where: { personId: id } })).toBe(1)
    expect((await prisma.person.findUniqueOrThrow({ where: { id: c } })).primaryEmail).toBe('tunde-b@fuse.test')
  })
})
