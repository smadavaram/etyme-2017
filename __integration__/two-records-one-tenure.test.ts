import { describe, it, expect, beforeAll } from 'vitest'
import { as, req, json, prisma, freshWorld } from './harness'

import { POST as decide } from '@/app/api/identity/route'
import { GET as tenure } from '@/app/api/tenure/route'
import { GET as horizon } from '@/app/api/governance/horizon/route'
import { GET as personPage } from '@/app/api/people/[id]/route'
import { POST as askBack } from '@/app/api/alumni/ask-back/route'
import { evaluateGovernance, endsPastLimit } from '@/lib/governance'
import { tenureWarnings as nightlyWarnings } from '@/lib/agents/compliance-watch'
import { tenureWarnings as twinWarnings } from '@/lib/twin/rules/tenure'
import { daysOnSite, monthsOf } from '@/lib/tenure-days'

/**
 * Two records confirmed as the same person have ONE tenure.
 *
 * Ruled by Pax, 2026-12-14: "when two records are confirmed as the same
 * person, they merge into ONE person record ... the merged record's
 * tenure spans all of that person's placements automatically. There is
 * no separate tenure to combine; if the merge leaves two placement sets
 * on one record, the computed tenure must read across both."
 *
 *   Northbend Athletic  an eighteen-month limit and a ninety-day break, both BLOCK.
 *   Asha Varma          record one: 270 days through one supplier, ended.
 *   A Varma             record two: on site from the next day through another supplier.
 *
 * Apart, neither record is near the limit. As one person she has been
 * on site 560 days without a break, which is past it.
 */

const OFFICER = 'world-northbend-compliance@demo.etyme.local'
const HIRING = 'world-northbend-hiring@demo.etyme.local'
const DAY = 86_400_000
const SAYS = 'Counted across 2 records confirmed as one person.'

// Midnight today, so every date below is a whole day.
const today = new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00Z')
const ago = (days: number) => new Date(today.getTime() - days * DAY)
const ahead = (days: number) => new Date(today.getTime() + days * DAY)

let northbend = ''
let otherClient = ''
let vendors: { id: string }[] = []
let asha = ''
let aVarma = ''

async function person(name: string) {
  const slug = name.toLowerCase().replace(/[^a-z]+/g, '-')
  // Each of these people signs in (a password is set). Since the owner's
  // "Fuse with undo" ruling (2026-12-15), a confirmed pair nobody signs
  // in to is joined into one record; a pair somebody signs in to stays
  // two records read as one, which is what this file walks. The join
  // and the split are walked in two-records-fuse-and-split.test.ts.
  return (await prisma.person.create({ data: { name, primaryEmail: `${slug}@one-tenure.test`, passwordHash: 'set' } })).id
}

async function line(personId: string, vendor: number, startDate: Date, endDate: Date | null, state: string) {
  return prisma.sellContract.create({
    data: {
      companyId: vendors[vendor].id, clientCompanyId: northbend, personId,
      billRate: 10_000, startDate, endDate, state: state as any,
    },
  })
}

async function decideOn(body: Record<string, unknown>) {
  as(OFFICER)
  const r = await json(await decide(req('POST', '/api/identity', body)))
  expect(r.body?.error, JSON.stringify(r.body)).toBeUndefined()
  return r
}

async function ledgerRows(ids: string[]) {
  as(OFFICER)
  const r = await json(await tenure(req('GET', '/api/tenure')))
  expect(r.body?.error, JSON.stringify(r.body)).toBeUndefined()
  return (r.body.data.people as any[]).filter((p) => ids.includes(p.personId))
}

async function pageOf(id: string) {
  as(OFFICER)
  const r = await json(await personPage(req('GET', `/api/people/${id}`), { params: Promise.resolve({ id }) }))
  expect(r.body?.error, JSON.stringify(r.body)).toBeUndefined()
  return r.body.data
}

async function forecastFor(ids: string[]) {
  as(OFFICER)
  const r = await json(await horizon(req('GET', '/api/governance/horizon?days=365')))
  expect(r.body?.error, JSON.stringify(r.body)).toBeUndefined()
  return (r.body.data.horizon as any[]).filter((i) => ids.includes(i.subject.id) && i.kind === 'TENURE_CAP')
}

const atStart = (personId: string) =>
  evaluateGovernance({
    personId, endClientCompanyId: northbend, triggerPoint: 'CONTRACT_START',
    subjectType: 'PERSON', subjectId: personId,
  })
const capRule = (g: Awaited<ReturnType<typeof atStart>>) => g.evaluations.find((e) => e.ruleType === 'TENURE_CAP')!

/** A confirmed link written straight to the table, the pair stored once in id order. */
async function link(companyId: string, a: string, b: string, state: string) {
  const [personAId, personBId] = [a, b].sort()
  const decider = await prisma.person.findFirstOrThrow({ where: { primaryEmail: OFFICER }, select: { id: true } })
  return prisma.identityMatch.create({
    data: {
      companyId, personAId, personBId, confidence: 'LIKELY', score: 80, signals: [], monthsIfSame: 0,
      state, decidedById: state === 'SUGGESTED' ? null : decider.id, decidedAt: state === 'SUGGESTED' ? null : new Date(),
    },
  })
}

beforeAll(async () => {
  await freshWorld()
  northbend = (await prisma.company.findFirstOrThrow({ where: { name: 'Northbend Athletic' }, select: { id: true } })).id
  otherClient = (await prisma.company.findFirstOrThrow({ where: { kind: 'CLIENT', id: { not: northbend } }, select: { id: true } })).id
  vendors = await prisma.company.findMany({ where: { kind: { in: ['VENDOR', 'GSI'] } }, select: { id: true }, take: 2 })

  asha = await person('Asha Varma')
  aVarma = await person('A Varma')
  await line(asha, 0, ago(560), ago(291), 'ENDED')
  await line(aVarma, 1, ago(290), ahead(60), 'IN_PROGRESS')
}, 120_000)

describe('before anybody confirms, the two records are two people', () => {
  it('the Tenure page shows two rows, each counting its own record, neither past the limit', async () => {
    const rows = await ledgerRows([asha, aVarma])
    expect(rows).toHaveLength(2)
    for (const row of rows) {
      expect(row.records).toBe(1)
      expect(row.countedAcross).toBeNull()
      expect(row.pastLimit).toBe(false)
    }
    expect(rows.find((r) => r.personId === asha).cumulativeDays).toBe(270)
  })

  it('the award’s time-limit rule passes the first record, who served her break', async () => {
    expect(capRule(await atStart(asha)).outcome).toBe('PASS')
  })

  it('a four-month extension for the first record is not refused', async () => {
    expect(await endsPastLimit({ personId: asha, clientId: northbend, startDate: ahead(1), endDate: ahead(120) })).toBeNull()
  })

  it('neither the nightly watch nor the twin warns about either record', async () => {
    const nightly = await nightlyWarnings(northbend, new Date())
    expect(nightly.filter((w) => [asha, aVarma].includes(w.personId))).toEqual([])
    const twin = await twinWarnings(northbend)
    expect(twin.filter((w) => [asha, aVarma].includes(w.personId))).toEqual([])
  })
})

describe('once the compliance officer confirms they are the same person, there is one tenure', () => {
  let row: any

  beforeAll(async () => {
    await decideOn({ aId: asha, bId: aVarma, same: true })
    const rows = await ledgerRows([asha, aVarma])
    expect(rows, 'one row for the two records').toHaveLength(1)
    row = rows[0]
  })

  it('the Tenure page shows one row for the person, and says it is counted across two records', async () => {
    expect(row.records).toBe(2)
    expect(row.countedAcross).toBe(SAYS)
  })

  it('the row holds the placements of both records', async () => {
    expect(row.contractCount).toBe(2)
    expect(row.contracts).toHaveLength(2)
  })

  it('her days span every placement: 270 on one record and 290 on the other are 560', async () => {
    const worked = daysOnSite(
      [{ startDate: ago(560), endDate: ago(291) }, { startDate: ago(290), endDate: ahead(60) }],
      new Date()
    )
    expect(row.cumulativeDays).toBe(worked)
    expect(row.cumulativeDays).toBeGreaterThanOrEqual(560)
    expect(row.cumulativeMonths).toBe(monthsOf(worked))
  })

  it('she is past the eighteen-month limit, where neither record was', async () => {
    expect(row.pastLimit).toBe(true)
    expect(row.countedDays).toBe(row.cumulativeDays)
  })

  it('no tenure figure was stored for her: the link row carries no days, and no person row changed', async () => {
    const [first, second] = [asha, aVarma].sort()
    const saved = await prisma.identityMatch.findUniqueOrThrow({
      where: { companyId_personAId_personBId: { companyId: northbend, personAId: first, personBId: second } },
    })
    expect(saved.state).toBe('CONFIRMED')
    // The months on the link are worked out from the dates at the moment
    // of the decision, for the sentence the screen prints; no reader of
    // tenure takes them.
    expect(saved.monthsIfSame).toBe(monthsOf(row.cumulativeDays))
    expect(await prisma.person.count({ where: { id: { in: [asha, aVarma] } } })).toBe(2)
    expect(await prisma.sellContract.count({ where: { personId: asha } })).toBe(1)
    expect(await prisma.sellContract.count({ where: { personId: aVarma } })).toBe(1)
  })

  it('her page reads the same months from either record, and says it is counted across both', async () => {
    const one = await pageOf(asha)
    const two = await pageOf(aVarma)
    expect(one.tenure.months).toBe(row.cumulativeMonths)
    expect(two.tenure.months).toBe(row.cumulativeMonths)
    expect(one.tenure.countedAcross).toBe(SAYS)
    expect(two.tenure.countedAcross).toBe(SAYS)
    expect(one.engagements.length).toBe(two.engagements.length)
  })

  it('the award’s time-limit rule now blocks her, asked about either record', async () => {
    expect(capRule(await atStart(asha)).outcome).toBe('BLOCK')
    expect(capRule(await atStart(aVarma)).outcome).toBe('BLOCK')
  })

  it('an extension is refused for either record, because it is measured against all her time here', async () => {
    expect(await endsPastLimit({ personId: asha, clientId: northbend, startDate: ahead(1), endDate: ahead(120) })).not.toBeNull()
    expect(await endsPastLimit({ personId: aVarma, clientId: northbend, startDate: ahead(61), endDate: ahead(120) })).not.toBeNull()
  })

  it('the forecast lists her once, not once a record', async () => {
    expect(await forecastFor([asha, aVarma])).toHaveLength(1)
  })

  it('the nightly watch warns about her once, past the limit', async () => {
    const mine = (await nightlyWarnings(northbend, new Date())).filter((w) => [asha, aVarma].includes(w.personId))
    expect(mine).toHaveLength(1)
    expect(mine[0].daysLeft).toBeLessThan(0)
  })

  it('the twin raises her once, as reached, counting both suppliers', async () => {
    const mine = (await twinWarnings(northbend)).filter((w) => [asha, aVarma].includes(w.personId))
    expect(mine).toHaveLength(1)
    expect(mine[0].tier).toBe('BREACH')
    expect(mine[0].daysOnSite).toBe(row.cumulativeDays)
  })

  it('asking the first record back is refused, because the person is on site through the second', async () => {
    as(HIRING)
    const r = await json(await askBack(req('POST', '/api/alumni/ask-back', { personId: asha, clientCompanyId: northbend })))
    expect(r.status).toBe(409)
    expect(r.body.error.code).toBe('CONFLICT')
    expect(r.body.error.message).toContain('already on contract')
  })
})

describe('a confirmation can be taken back, and the two records are two people again', () => {
  it('saying they are not the same person puts both rows back exactly as they were', async () => {
    await decideOn({ aId: asha, bId: aVarma, same: false, note: 'Two different people after all.' })
    const rows = await ledgerRows([asha, aVarma])
    expect(rows).toHaveLength(2)
    for (const row of rows) {
      expect(row.records).toBe(1)
      expect(row.countedAcross).toBeNull()
      expect(row.pastLimit).toBe(false)
    }
    expect(rows.find((r) => r.personId === asha).cumulativeDays).toBe(270)
    expect(capRule(await atStart(asha)).outcome).toBe('PASS')
  })
})

describe('only a confirmed link at this client joins two records', () => {
  let ben = ''
  let bVarga = ''

  beforeAll(async () => {
    ben = await person('Ben Varga')
    bVarga = await person('B Varga')
    await line(ben, 0, ago(400), ago(201), 'ENDED')
    await line(bVarga, 1, ago(200), ahead(30), 'IN_PROGRESS')
  })

  it('a suggestion nobody has decided changes nothing', async () => {
    const row = await link(northbend, ben, bVarga, 'SUGGESTED')
    expect(await ledgerRows([ben, bVarga])).toHaveLength(2)
    await prisma.identityMatch.delete({ where: { id: row.id } })
  })

  it('a pair somebody said are two people stays two people', async () => {
    const row = await link(northbend, ben, bVarga, 'DISMISSED')
    expect(await ledgerRows([ben, bVarga])).toHaveLength(2)
    await prisma.identityMatch.delete({ where: { id: row.id } })
  })

  it('another client’s confirmation of the same pair changes nothing at this client', async () => {
    const row = await link(otherClient, ben, bVarga, 'CONFIRMED')
    const rows = await ledgerRows([ben, bVarga])
    expect(rows).toHaveLength(2)
    expect(rows.every((r) => r.records === 1)).toBe(true)
    await prisma.identityMatch.delete({ where: { id: row.id } })
  })

  it('this client’s own confirmation joins them, and leaves everybody else’s rows alone', async () => {
    as(OFFICER)
    const before = (await json(await tenure(req('GET', '/api/tenure')))).body.data.people.length
    await link(northbend, ben, bVarga, 'CONFIRMED')
    const rows = await ledgerRows([ben, bVarga])
    expect(rows).toHaveLength(1)
    // 200 days on one record, then on site from the next day on the other.
    expect(rows[0].cumulativeDays).toBe(
      daysOnSite([{ startDate: ago(400), endDate: ago(201) }, { startDate: ago(200), endDate: ahead(30) }], new Date())
    )
    expect(rows[0].cumulativeDays).toBeGreaterThanOrEqual(400)
    as(OFFICER)
    const after = (await json(await tenure(req('GET', '/api/tenure')))).body.data.people.length
    expect(after).toBe(before - 1)
  })
})

describe('three records linked in a chain are one person', () => {
  it('A confirmed with B, and B with C, is one row counted across three records', async () => {
    const a = await person('Cara Lindqvist')
    const b = await person('C Lindqvist')
    const c = await person('Cara L')
    await line(a, 0, ago(300), ago(201), 'ENDED')
    await line(b, 1, ago(200), ago(101), 'ENDED')
    await line(c, 0, ago(100), ahead(30), 'IN_PROGRESS')
    await link(northbend, a, b, 'CONFIRMED')
    await link(northbend, b, c, 'CONFIRMED')
    const rows = await ledgerRows([a, b, c])
    expect(rows).toHaveLength(1)
    expect(rows[0].records).toBe(3)
    expect(rows[0].countedAcross).toBe('Counted across 3 records confirmed as one person.')
    expect(rows[0].cumulativeDays).toBe(
      daysOnSite(
        [{ startDate: ago(300), endDate: ago(201) }, { startDate: ago(200), endDate: ago(101) }, { startDate: ago(100), endDate: ahead(30) }],
        new Date()
      )
    )
    expect(rows[0].cumulativeDays).toBeGreaterThanOrEqual(300)
    expect(rows[0].contractCount).toBe(3)
  })
})
