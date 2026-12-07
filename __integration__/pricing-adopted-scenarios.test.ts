import { describe, it, expect, beforeAll } from 'vitest'
import { prisma, freshWorld } from './harness'
import { chargeFlow, creditBalance, drawCredits, grantTrialCredits, setFlowOrigin } from '@/lib/money/billing-db'
import { capGate, liftToday } from '@/lib/money/ai-caps-db'
import { callModel } from '@/lib/model-gateway/call'
import { CAP_SAYS } from '@/lib/money/ai-caps'
import { trackShare } from '@/lib/money/partner-tracks'
import { accrualOf } from '@/lib/money/affiliate-commission'

/**
 * Decision 175, gate 3: five scenarios on the seeded world through the real
 * ledger, the real caps and the real model gateway (with a fake model).
 * No payment key is set, so every charge is recorded and none is payable.
 */

const NOW = new Date('2026-12-07T15:00:00Z')
let seller = '', buyer = '', line = '', firm = '', person = '', owner = ''

beforeAll(async () => {
  await freshWorld()
  const l = await prisma.sellContract.findFirstOrThrow({ orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], select: { id: true, companyId: true, clientCompanyId: true } })
  line = l.id; seller = l.companyId; buyer = l.clientCompanyId
  const seat = await prisma.context.findFirstOrThrow({ where: { companyId: seller, revokedAt: null, type: { notIn: ['CONSULTANT', 'CLIENT_CONTACT'] } }, orderBy: { id: 'asc' }, select: { personId: true } })
  firm = seller; person = seat.personId
  owner = (await prisma.person.create({ data: { name: 'Mara Okonkwo', primaryEmail: 'mara@pricing-scenario.example' } })).id
}, 300_000)

describe('the adopted pricing on the record (decision 175)', () => {
  it('the same settled amount charges 3% / 1% on the firm’s own flow and 2% / 2% once a person marks it originated by Etyme', async () => {
    // Example: $10,000.00 settled.
    const owned = await chargeFlow({ settlementKey: 'scn-owned', buyerCompanyId: buyer, sellerCompanyId: seller, settledCents: 1_000_000, currency: 'USD', origin: (await prisma.sellContract.findUniqueOrThrow({ where: { id: line } })).flowOrigin }, { env: {}, now: NOW })
    expect(owned).toMatchObject({ ok: true, origin: 'OWNED', buyer: { amountCents: 30000, rateBp: 300, status: 'NOT_LIVE' }, seller: { amountCents: 10000, rateBp: 100 } })

    expect(await setFlowOrigin({ sellContractId: line, to: 'ORIGINATED', byPersonId: owner, reason: '' })).toMatchObject({ ok: false })
    expect(await setFlowOrigin({ sellContractId: line, to: 'ORIGINATED', byPersonId: owner, reason: 'Etyme introduced this client.' }, { now: NOW })).toEqual({ ok: true, changed: true })
    expect(await prisma.flowOriginChange.count({ where: { sellContractId: line } })).toBe(1)

    const origin = (await prisma.sellContract.findUniqueOrThrow({ where: { id: line } })).flowOrigin
    const orig = await chargeFlow({ settlementKey: 'scn-originated', buyerCompanyId: buyer, sellerCompanyId: seller, settledCents: 1_000_000, currency: 'USD', origin }, { env: {}, now: NOW })
    expect(orig).toMatchObject({ ok: true, origin: 'ORIGINATED', buyer: { amountCents: 20000, rateBp: 200 }, seller: { amountCents: 20000, rateBp: 200 } })

    // A client on the client fee has its buyer share inside the fee: only the seller side is charged.
    const inFee = await chargeFlow({ settlementKey: 'scn-client-fee', buyerCompanyId: buyer, sellerCompanyId: seller, settledCents: 1_000_000, currency: 'USD', origin: 'OWNED', buyerOnClientFee: true }, { env: {}, now: NOW })
    expect(inFee).toMatchObject({ ok: true, buyer: null, seller: { amountCents: 10000 } })
  })

  it('a completed action draws its class’s credits and a failed one draws nothing', async () => {
    expect(await grantTrialCredits(firm)).toMatchObject({ granted: true })
    expect(await grantTrialCredits(firm)).toMatchObject({ granted: false })
    expect(await creditBalance(firm)).toBe(650)
    await drawCredits({ companyId: firm, actionClass: 'WORK', completed: true, ownKey: false, actorPersonId: person, servingModel: 'fake-low', skillKey: 'site.edit', agentRunId: null, key: 'scn-done' })
    expect(await creditBalance(firm)).toBe(646)
    expect(await drawCredits({ companyId: firm, actionClass: 'DEEP', completed: false, ownKey: false, actorPersonId: person, servingModel: 'fake-low', skillKey: 'site.edit', agentRunId: null, key: 'scn-failed' })).toBeNull()
    expect(await drawCredits({ companyId: firm, actionClass: 'DEEP', completed: true, ownKey: true, actorPersonId: person, servingModel: 'own-key', skillKey: 'site.edit', agentRunId: null, key: 'scn-own' })).toBeNull()
    expect(await creditBalance(firm)).toBe(646)
  })

  it('a person at their day cap is paused mid-chain with a plain sentence, before any model is asked', async () => {
    // 4 credits already drawn today; 11 more Work actions bring the person to 48 of 50.
    for (let k = 0; k < 11; k++) {
      await drawCredits({ companyId: firm, actionClass: 'WORK', completed: true, ownKey: false, actorPersonId: person, servingModel: 'fake-low', skillKey: 'site.edit', agentRunId: null, key: `scn-chain-${k}` })
    }
    const asked: string[] = []
    const res = await callModel({
      companyId: firm, personId: person, skillKey: 'site.edit', purpose: 'scenario', prompt: 'warmer colors', actionClass: 'WORK',
      record: { recordType: 'TWIN_LEDGER', recordId: firm },
    }, {
      env: { ETYME_LOW_KEY: 'x' }, modelOn: async () => true, tenantRoutes: async () => ({ rows: [], models: [] }),
      models: [{ id: 'fake-low', label: 'Fake', adapter: 'fake', tier: 'LOW', classes: ['NON_SENSITIVE', 'TENANT_BUSINESS'], region: 'US', dpaSignedOn: '2026-11-01', keyEnv: 'ETYME_LOW_KEY' }] as never,
      adapters: { fake: { call: async () => { asked.push('called'); return { text: '{}', usage: null } } } },
      recordRun: (async () => 'run-x') as never, logPrompt: (async () => ({ ok: true, id: 'mp', withheld: false })) as never,
    })
    expect(res).toEqual({ ok: false, status: 'CAPPED', says: CAP_SAYS.PERSON_DAY })
    expect(asked).toHaveLength(0)
    // A single task chain stops at 64 credits until a person approves it.
    expect(await capGate({ companyId: firm, personId: owner, actionClass: 'DEEP', chainSoFar: 64 })).toMatchObject({ ok: false, reason: 'CHAIN' })
  })

  it('the Owner’s one-tap lift lets the person carry on today, once, and is on the ledger', async () => {
    expect(await capGate({ companyId: firm, personId: person, actionClass: 'WORK' })).toMatchObject({ ok: false, reason: 'PERSON_DAY' })
    const lift = await liftToday({ companyId: firm, personId: person, byPersonId: owner })
    expect(lift).toMatchObject({ ok: true, already: false })
    expect(await liftToday({ companyId: firm, personId: person, byPersonId: owner })).toMatchObject({ ok: true, already: true })
    expect(await prisma.aiCapLift.count({ where: { tenantCompanyId: firm, personId: person } })).toBe(1)
    expect(await capGate({ companyId: firm, personId: person, actionClass: 'WORK' })).toEqual({ ok: true })
  })

  it('a referral partner earns 30% in paid month 2 and 10% in paid month 14', () => {
    // Example: a $57.00 seat month (3 seats at $19).
    expect(trackShare({ track: 'REFERRAL', month: 2, basisCents: 5700 })).toEqual({ ok: true, rateBp: 3000, shareCents: 1710 })
    expect(trackShare({ track: 'REFERRAL', month: 14, basisCents: 5700 })).toEqual({ ok: true, rateBp: 1000, shareCents: 570 })
    // The affiliate ledger's own accrual agrees with the track.
    const m = (iso: string) => ({ periodStart: new Date(iso), periodEnd: new Date(new Date(iso).getTime() + 30 * 86_400_000) })
    expect(accrualOf({ paidMonthsBefore: 1, ...m('2027-02-01T00:00:00Z'), contractorCents: 5700, platformFeeCents: 0 })).toMatchObject({ commissionCents: 1710 })
    expect(accrualOf({ paidMonthsBefore: 13, ...m('2028-02-01T00:00:00Z'), contractorCents: 5700, platformFeeCents: 0 })).toMatchObject({ commissionCents: 570 })
  })
})
