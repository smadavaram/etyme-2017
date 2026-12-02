/**
 * The "Who is available" letter from the Bench (D-005), on the database,
 * through the real route, the real batch, the real runner and the real mail
 * ledger. Builds its own firm on reserved domains; the provider is a stub.
 */
import { describe, it, expect, beforeAll, afterEach } from 'vitest'
import { prisma, resetDatabase, as, req, json } from './harness'
import * as route from '@/app/api/outreach/bench-batches/route'
import * as item from '@/app/api/decision-items/[id]/route'
import { decideBody } from '@/lib/decision-queue'
import { runAgent, registerAgent, unregisterAgent } from '@/lib/agents/runner'
import { walkOutreachBatches } from '@/lib/agents/outreach-batch'
import { sendMail } from '@/lib/notify/mail-door'
import { FIRMS_ONLY_SAYS } from '@/lib/outreach/bench-letter-rules'

process.env.NEXTAUTH_SECRET ||= 'test-secret-for-bench-letter'
process.env.NEXTAUTH_URL = 'https://etyme.example'
const tag = `bl${Date.now()}`
const w: Record<string, any> = {}
const KEY = 'outreach-batch'
const day = (n: number) => new Date(Date.now() - n * 86_400_000)
const sent: { to: string[]; text: string }[] = []
const deps = {
  env: { NOTIFY_FROM_EMAIL: 'hello@etyme.example', RESEND_API_KEY: 'k' }, isDemo: () => false,
  hand: async (e: any) => { sent.push({ to: e.to, text: e.text }); return { provider: 'Resend' as const, messageId: 'm' } },
}
const setSwitch = (state: 'OFF' | 'DRAFT_ONLY' | 'ON') => prisma.agentSwitch.upsert({
  where: { companyId_agentKey: { companyId: w.firm.id, agentKey: KEY } },
  update: { state }, create: { companyId: w.firm.id, agentKey: KEY, state, changedById: w.owner.id },
})
const run = () => {
  registerAgent(KEY, { ruleVersion: 't', step: (ctx) => walkOutreachBatches(ctx, { send: (m) => sendMail(m, deps as any) }) })
  return runAgent(KEY, w.firm.id, new Date())
}
const draft = async () => { as(w.owner.primaryEmail); return json(await route.GET(req('GET', '/api/outreach/bench-batches'))) }
const preview = async (q: string) => { as(w.owner.primaryEmail); return json(await route.GET(req('GET', `/api/outreach/bench-batches?${q}`))) }
const create = async (body: unknown) => { as(w.owner.primaryEmail); return json(await route.POST(req('POST', '/api/outreach/bench-batches', body))) }
const say = async (decisionId: string) => {
  as(w.owner.primaryEmail)
  return json(await item.POST(req('POST', `/api/decision-items/${decisionId}`, decideBody('APPROVE', '', w.entity.id)), { params: Promise.resolve({ id: decisionId }) }))
}

async function benchPerson(name: string, skills: string[], tier: 'MARKETING' | 'RETAINED') {
  const person = await prisma.person.create({ data: { name, primaryEmail: `${name.split(' ')[0].toLowerCase()}.${tag}@example.invalid` } })
  const consultant = await prisma.consultantProfile.create({ data: { personId: person.id, skills } as any })
  await prisma.benchListing.create({ data: { companyId: w.firm.id, consultantId: consultant.id, tier, state: 'GRANTED', grantedAt: day(20), termsPayRateCents: 9_000 } as any })
  return person
}

beforeAll(async () => {
  await resetDatabase()
  w.firm = await prisma.company.create({ data: { name: `Win Firm ${tag}`, slug: `bl-win-${tag}`, kind: 'VENDOR', siteLiveAt: null, pluginsOn: ['OUTREACH'] } as any })
  w.entity = await prisma.legalEntity.create({ data: { companyId: w.firm.id, name: 'Win Firm LLC', country: 'US', currency: 'USD' } })
  await prisma.companyAddress.create({ data: { companyId: w.firm.id, kind: 'LEGAL', street: '12 Mill Road', city: 'Leeds', state: null, postalCode: 'LS1 4AB', country: 'GB' } })
  const ownerRole = await prisma.role.create({ data: { companyId: w.firm.id, name: 'Owner', permissions: ['*'] } })
  w.owner = await prisma.person.create({ data: { name: 'Dana Owner', primaryEmail: `dana.${tag}@example.invalid` } })
  // A seat-holder: internal staff by default (D-004), never on the bench.
  await prisma.context.create({ data: { personId: w.owner.id, companyId: w.firm.id, type: 'EMPLOYEE', roleId: ownerRole.id } as any })
  w.asha = await benchPerson('Asha Rao', ['Spark', 'SQL'], 'MARKETING')
  w.kept = await benchPerson('Dee Kept', ['Golang'], 'RETAINED')
  w.orchid = await prisma.company.create({ data: { name: `Orchid Foods ${tag}`, slug: `bl-orchid-${tag}`, kind: 'CLIENT' } as any })
  await prisma.counterparty.create({ data: { companyId: w.firm.id, otherCompanyId: w.orchid.id, relationship: 'CLIENT', status: 'ACTIVE', createdAt: day(400) } })
  w.mina = await prisma.companyContact.create({ data: { companyId: w.firm.id, atCompanyId: w.orchid.id, name: 'Mina Cho', email: `mina.${tag}@example.invalid`, kind: 'HIRING_MANAGER' } as any })
})
afterEach(() => { unregisterAgent(KEY); sent.length = 0 })

describe('the letter from the Bench', () => {
  it('the letter is built from today’s bench: skills and available now, for the people who said yes to being shown', async () => {
    const d = (await draft()).body.data
    expect(d.lines).toEqual([{ skills: 'Spark, SQL', availability: 'available now' }])
    expect(d).toMatchObject({ onBench: 2, shown: 1, kept: 1 })
  })
  it('internal staff are never in the letter', async () => {
    const d = (await draft()).body.data
    expect(JSON.stringify(d)).not.toMatch(/Dana/)
    expect(d.onBench).toBe(2)
  })
  it('the letter carries no name and no rate', async () => {
    const out = (await preview('audience=ALL_CUSTOMERS')).body.data
    expect(out.letter).toContain('Spark, SQL: available now')
    // The rate is 90 an hour; test firm names carry a run stamp whose
    // digits can contain "90", so the rate is matched as a whole number.
    expect(out.letter).not.toMatch(/Asha|Rao|Dee|Golang|\$|\b90\b/)
  })
  it('the letter goes to firms only: the contact recorded at a customer', async () => {
    const out = (await preview('audience=ALL_CUSTOMERS')).body.data
    expect(out.to.map((t: any) => t.name)).toEqual(['Mina Cho'])
  })
  it('a person in the audience is refused in a sentence and nothing is drafted', async () => {
    const before = await prisma.agentTask.count()
    const out = await create({ audience: 'ALL_CUSTOMERS', personIds: [w.asha.id] })
    expect(out.status).toBe(422); expect(out.body.error.message).toBe(FIRMS_ONLY_SAYS)
    const cand = await create({ audience: 'CANDIDATES' })
    expect(cand.body.error.message).toBe(FIRMS_ONLY_SAYS)
    expect(await prisma.agentTask.count()).toBe(before)
  })
  it('a name from the bench typed into the letter is refused naming the field', async () => {
    await setSwitch('DRAFT_ONLY')
    const out = await create({ audience: 'ALL_CUSTOMERS', body: 'Asha Rao is free now.' })
    expect(out.status).toBe(422); expect(out.body.error.field).toBe('body')
  })
  it('lines typed by the caller are never read: the batch carries today’s bench', async () => {
    const out = await create({ audience: 'ALL_CUSTOMERS', offer: { lines: [{ skills: 'Invented', availability: 'now' }] } })
    expect(out.status).toBe(201)
    w.task = await prisma.agentTask.findUniqueOrThrow({ where: { id: out.body.data.id } })
    expect((w.task.payload as any).offer).toEqual({ lines: [{ skills: 'Spark, SQL', availability: 'available now' }] })
  })
  it('the batch is one task and one card, and sends nothing before the yes', async () => {
    expect(await prisma.decisionItem.count({ where: { id: w.task.decisionId, state: 'OPEN' } })).toBe(1)
    await setSwitch('ON')
    await run()
    expect(sent).toHaveLength(0)
  })
  it('with the Outreach plugin off, an approved bench letter sends nothing', async () => {
    expect((await say(w.task.decisionId)).status).toBe(200)
    await prisma.company.update({ where: { id: w.firm.id }, data: { pluginsOn: [] } })
    await run()
    expect(sent).toHaveLength(0)
    await prisma.company.update({ where: { id: w.firm.id }, data: { pluginsOn: ['OUTREACH'] } })
  })
  it('one yes releases the letter, which names the firm, its postal address and an unsubscribe link', async () => {
    await run()
    expect(sent).toHaveLength(1)
    expect(sent[0].to).toEqual([w.mina.email])
    expect(sent[0].text).toContain(`Win Firm ${tag}\n12 Mill Road`)
    expect(sent[0].text).toMatch(/Unsubscribe here/)
    expect(sent[0].text).not.toMatch(/Asha|Rao/)
  })
})
