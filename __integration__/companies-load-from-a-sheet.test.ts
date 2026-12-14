import { describe, it, expect, beforeAll, vi } from 'vitest'
import { as, req, json, prisma, freshWorld } from './harness'

/**
 * A sheet of companies, walked through the routes (Pax's ruling of
 * 2026-12-14: the same pattern as the candidate import, the same field
 * set as the company record on screen, the same validation, the same
 * duplicate check by name). Every row goes through the door Add a company
 * uses, so a company from a sheet is the record the screen would have
 * made: not classified yet, nobody emailed, nobody seated, never a copy
 * of a firm on Etyme, never a second record of one already on the list.
 * The one sender is faked and counted.
 */

const sent: string[] = []
vi.mock('@/lib/senders', async (orig) => {
  const real: any = await orig()
  return {
    ...real,
    emailSender: () => ({ channel: 'EMAIL', send: async (to: string) => { sent.push(to) } }),
  }
})

const sheets = await import('@/app/api/imports/sheets/route')
const companies = await import('@/app/api/companies/route')

const D = '@demo.etyme.local'
const OWNER = `world-brightmoor${D}`
const RECRUITER = `world-brightmoor-recruiter${D}`

let brightmoor = ''
let stranger = ''
let notices = 0

type Row = { 'Company name': string; Domain?: string; 'Entity type'?: string }
const preview = async (rows: Row[]) => json(await sheets.POST(req('POST', '/api/imports/sheets', { entity: 'COMPANIES', rows })))
const load = async (rows: Row[]) => json(await sheets.POST(req('POST', '/api/imports/sheets', { entity: 'COMPANIES', rows, commit: true })))
const mine = () => prisma.company.findMany({
  where: { listedById: brightmoor, claimedAt: null },
  select: { id: true, name: true, kind: true, domain: true, website: true, entityType: true },
  orderBy: { name: 'asc' },
})
const named = async (name: string) => (await mine()).filter((c) => c.name === name)

beforeAll(async () => {
  await freshWorld()
  const me = await prisma.company.findUniqueOrThrow({ where: { slug: 'world-brightmoor' }, select: { id: true, isDemo: true } })
  brightmoor = me.id
  // A firm on Etyme, on its own proved domain, that Brightmoor does not work with.
  stranger = (await prisma.company.create({
    data: { name: 'Corriban Logistics', slug: 'corriban-sheet', kind: 'CLIENT', currency: 'USD', claimedAt: new Date(), isDemo: me.isDemo, domain: 'corriban-logistics.example', domainVerified: true },
    select: { id: true },
  })).id
  notices = await prisma.notification.count()
}, 600_000)

describe('who is offered the Companies sheet', () => {
  it('a seat that manages who the firm trades with is offered Companies, with the three boxes the screen shows', async () => {
    as(OWNER)
    const r = await json(await sheets.GET(req('GET', '/api/imports/sheets')))
    const sheet = r.body.data.sheets.find((s: any) => s.key === 'COMPANIES')
    expect(sheet.label).toBe('Companies')
    expect(sheet.fields.map((f: any) => [f.label, f.required])).toEqual([['Company name', true], ['Domain', false], ['Entity type', false]])
  })

  it('a recruiter is not offered Companies, and loading one anyway is refused and writes nothing', async () => {
    as(RECRUITER)
    const before = (await mine()).length
    const r = await json(await sheets.GET(req('GET', '/api/imports/sheets')))
    if (r.status === 200) expect(r.body.data.sheets.map((s: any) => s.key)).not.toContain('COMPANIES')
    else expect(r.status).toBe(403)
    const tried = await load([{ 'Company name': 'Slipway Partners' }])
    expect(tried.status).toBe(403)
    expect((await mine()).length).toBe(before)
    as(OWNER)
  })
})

describe('the preview says what a sheet would do and writes nothing', () => {
  it('a preview counts the new rows, names what is wrong with each bad row, and records no company', async () => {
    const before = (await mine()).length
    const r = await preview([
      { 'Company name': 'Harrowgate Staffing', Domain: 'harrowgate-staffing.example', 'Entity type': 'LLC' },
      { 'Company name': 'Q' },
      { 'Company name': 'Admin' },
      { 'Company name': 'Lindholm Works', Domain: 'not a domain' },
      { 'Company name': '' },
    ])
    expect(r.status).toBe(200)
    expect(r.body.data.committed).toBe(false)
    expect(r.body.data.preview).toMatchObject({ willCreate: 1, willUpdate: 0, willSkip: 4 })
    const problems = Object.fromEntries(r.body.data.preview.problems.map((p: any) => [p.row, p.problems]))
    expect(problems[3]).toEqual(['Give the company’s name, at least two letters.'])
    expect(problems[4]).toEqual(['The name "Admin" is reserved. Please choose another.'])
    expect(problems[5]).toHaveLength(1)
    expect(problems[6]).toEqual(['Company name is missing'])
    expect((await mine()).length).toBe(before)
  })
})

describe('loading a sheet of companies', () => {
  it('each good row lands on the Companies list as not classified yet, with its domain as a note and its entity type', async () => {
    const r = await load([
      { 'Company name': 'Harrowgate Staffing', Domain: 'harrowgate-staffing.example', 'Entity type': 'LLC' },
      { 'Company name': 'Pellwick Group' },
      { 'Company name': 'Q' },
    ])
    expect(r.status).toBe(200)
    expect(r.body.data).toMatchObject({ committed: true, created: 2, updated: 0, skipped: 1, failures: [] })
    expect(r.body.data.message).toBe('2 new, 0 updated, 1 skipped.')
    const [h] = await named('Harrowgate Staffing')
    // The domain is the firm's own note, never the column a company's people join by.
    expect(h).toMatchObject({ kind: 'UNCLASSIFIED', domain: null, website: 'harrowgate-staffing.example', entityType: 'LLC' })
    const [p] = await named('Pellwick Group')
    expect(p).toMatchObject({ kind: 'UNCLASSIFIED', domain: null, website: null, entityType: null })
  })

  it('a company loaded from a sheet has no position, no agreement, no role and nobody seated, and no domain is claimed for it', async () => {
    for (const c of [...(await named('Harrowgate Staffing')), ...(await named('Pellwick Group'))]) {
      expect(await prisma.counterparty.count({ where: { otherCompanyId: c.id } })).toBe(0)
      expect(await prisma.masterAgreement.count({ where: { OR: [{ vendorId: c.id }, { clientId: c.id }] } })).toBe(0)
      expect(await prisma.role.count({ where: { companyId: c.id } })).toBe(0)
      expect(await prisma.context.count({ where: { companyId: c.id } })).toBe(0)
      expect(await prisma.companyDomain.count({ where: { companyId: c.id } })).toBe(0)
    }
  })

  it('loading a sheet of companies sends no email and writes no notice', async () => {
    expect(sent).toEqual([])
    expect(await prisma.notification.count()).toBe(notices)
  })

  it('a company from a sheet reads on the Companies list exactly as one added on the screen does', async () => {
    const screen = await json(await companies.POST(req('POST', '/api/companies', { name: 'Tarnbrook Supply', kind: 'UNCLASSIFIED', domain: 'tarnbrook-supply.example', entityType: 'LLC' })))
    expect(screen.status).toBe(201)
    const list = (await json(await companies.GET(req('GET', '/api/companies?records=1')))).body.data.companies as any[]
    const fromSheet = list.find((c) => c.name === 'Harrowgate Staffing')
    const fromScreen = list.find((c) => c.name === 'Tarnbrook Supply')
    expect(fromSheet.notedDomain).toBe('harrowgate-staffing.example')
    const shape = (c: any) => Object.fromEntries(Object.entries(c).filter(([k]) => !['id', 'name', 'slug', 'notedDomain', 'createdAt', 'updatedAt'].includes(k)))
    expect(shape(fromSheet)).toEqual(shape(fromScreen))
  })

  it('each company loaded is on the activity log as recorded, and the load itself is logged once', async () => {
    const [h] = await named('Harrowgate Staffing')
    const recorded = await prisma.automationLog.findMany({ where: { companyId: brightmoor, action: 'COMPANY_CREATED', payload: { path: ['otherCompanyId'], equals: h.id } } })
    expect(recorded).toHaveLength(1)
    expect(recorded[0].summary).toContain('recorded Harrowgate Staffing')
    const loads = await prisma.automationLog.findMany({ where: { companyId: brightmoor, action: 'DATA_IMPORTED', payload: { path: ['entity'], equals: 'COMPANIES' } } })
    expect(loads).toHaveLength(1)
    expect(loads[0].summary).toContain('loaded companies — 2 new, 0 updated, 1 skipped')
  })
})

describe('a company is never recorded twice', () => {
  it('loading the same sheet a second time makes no new record and changes nothing', async () => {
    const before = await mine()
    const again = [
      { 'Company name': 'Harrowgate Staffing', Domain: 'harrowgate-staffing.example', 'Entity type': 'LLC' },
      { 'Company name': 'Pellwick Group' },
    ]
    const p = await preview(again)
    expect(p.body.data.preview).toMatchObject({ willCreate: 0, willUpdate: 2 })
    const r = await load(again)
    expect(r.body.data).toMatchObject({ created: 0, updated: 0, failures: [] })
    expect(r.body.data.kept.map((k: any) => k.says)).toEqual([
      'Harrowgate Staffing is on your Companies list already, so no second record was made and nothing on it was changed.',
      'Pellwick Group is on your Companies list already, so no second record was made and nothing on it was changed.',
    ])
    expect(await mine()).toEqual(before)
  })

  it('a name in other capitals and punctuation is the same company, and is not recorded again', async () => {
    const r = await load([{ 'Company name': 'PELLWICK-GROUP' }])
    expect(r.body.data).toMatchObject({ created: 0, updated: 0 })
    expect(await named('PELLWICK-GROUP')).toHaveLength(0)
    expect(await named('Pellwick Group')).toHaveLength(1)
  })

  it('the same domain under another name is the same company, and is not recorded again', async () => {
    const r = await load([{ 'Company name': 'Harrowgate Staffing LLC', Domain: 'www.harrowgate-staffing.example' }])
    expect(r.body.data).toMatchObject({ created: 0, updated: 0 })
    expect(await named('Harrowgate Staffing LLC')).toHaveLength(0)
  })

  it('a name twice in one file is recorded once', async () => {
    const r = await load([{ 'Company name': 'Oakhollow Talent', 'Entity type': '' }, { 'Company name': 'Oakhollow Talent', 'Entity type': 'LLP' }])
    expect(r.body.data).toMatchObject({ created: 1, updated: 1, failures: [] })
    const twice = await named('Oakhollow Talent')
    expect(twice).toHaveLength(1)
    // The second row filled the box the first left empty.
    expect(twice[0].entityType).toBe('LLP')
    expect(r.body.data.kept[0]).toEqual({ row: 3, says: 'Oakhollow Talent was on your Companies list already, so no second record was made. Its entity type was empty and is filled in from this row.' })
  })

  it('a row never overwrites an entity type somebody already typed', async () => {
    const r = await load([{ 'Company name': 'Harrowgate Staffing', Domain: 'harrowgate-staffing.example', 'Entity type': 'Corporation' }])
    expect(r.body.data).toMatchObject({ created: 0, updated: 0 })
    expect((await named('Harrowgate Staffing'))[0].entityType).toBe('LLC')
  })

  it('the same name on a different domain is a second company, and the reply says another shares the name', async () => {
    const r = await load([{ 'Company name': 'Harrowgate Staffing', Domain: 'harrowgate-north.example' }])
    expect(r.body.data).toMatchObject({ created: 1, updated: 0, failures: [] })
    expect(await named('Harrowgate Staffing')).toHaveLength(2)
    expect(r.body.data.kept[0].says).toBe('Another company on your list is also called Harrowgate Staffing, on harrowgate-staffing.example.')
  })
})

describe('what a sheet may not do, any more than the screen may', () => {
  it('a row naming a firm on Etyme by its domain makes no copy, is refused in the screen’s sentence and is logged before the reply', async () => {
    const before = await prisma.accessLog.count({ where: { allowed: false, subjectCompanyId: stranger } })
    const total = await prisma.company.count()
    const r = await load([{ 'Company name': 'Corriban', Domain: 'corriban-logistics.example' }, { 'Company name': 'Fennimore Freight' }])
    expect(r.body.data).toMatchObject({ created: 1, updated: 0 })
    expect(r.body.data.failures).toEqual([{ row: 2, reason: 'That company is on Etyme already, so no copy of it was made. Ask them to link, as your supplier or your customer: they are asked, and nothing is on either list until they say yes. Ask from the Companies page.' }])
    expect(JSON.stringify(r.body)).not.toContain('corriban-sheet')
    expect(JSON.stringify(r.body)).not.toContain(stranger)
    expect(await prisma.accessLog.count({ where: { allowed: false, subjectCompanyId: stranger } })).toBe(before + 1)
    // Only the good row beside it was written.
    expect(await prisma.company.count()).toBe(total + 1)
    expect(await prisma.counterparty.count({ where: { companyId: brightmoor, otherCompanyId: stranger } })).toBe(0)
  })

  it('a row with only a name that a firm on Etyme holds is not recorded, and says how to tell the two apart', async () => {
    const before = await prisma.accessLog.count({ where: { allowed: false, subjectCompanyId: stranger } })
    const r = await load([{ 'Company name': 'corriban logistics' }])
    expect(r.body.data).toMatchObject({ created: 0, updated: 0 })
    expect(r.body.data.failures[0].reason).toContain('A company called Corriban Logistics is on Etyme already.')
    expect(r.body.data.failures[0].reason).toContain('add its web domain to this row')
    expect(await named('corriban logistics')).toHaveLength(0)
    expect(await prisma.accessLog.count({ where: { allowed: false, subjectCompanyId: stranger } })).toBe(before + 1)
  })

  it('the firm’s own company on a row is not added to its own Companies list', async () => {
    await prisma.company.update({ where: { id: brightmoor }, data: { domain: 'brightmoor-sheet.example', domainVerified: true } })
    const own = await prisma.company.findUniqueOrThrow({ where: { id: brightmoor }, select: { name: true } })
    const before = (await mine()).length
    const r = await load([{ 'Company name': own.name, Domain: 'brightmoor-sheet.example' }])
    expect(r.body.data).toMatchObject({ created: 0, updated: 0 })
    expect(r.body.data.failures).toEqual([{ row: 2, reason: `${own.name} is your own company, so it is not added to your Companies list.` }])
    expect((await mine()).length).toBe(before)
  })

  it('a personal email domain on a row is not kept as the company’s domain, and the reply says so', async () => {
    const r = await load([{ 'Company name': 'Wrenfield Consulting', Domain: 'owner@gmail.com' }])
    expect(r.body.data).toMatchObject({ created: 1, failures: [] })
    expect((await named('Wrenfield Consulting'))[0]).toMatchObject({ website: null, domain: null })
    expect(r.body.data.kept[0].says).toBe('gmail.com is a personal email domain, so it was not kept as their company\'s domain.')
  })

  it('after every load in this file, still no email was sent and no notice written', async () => {
    expect(sent).toEqual([])
    expect(await prisma.notification.count()).toBe(notices)
  })
})
