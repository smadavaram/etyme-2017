/**
 * Chain 3 (the contracts checklist, the immigration checklist, the onboarding
 * pack) and chain 6 (the compliance watch: tenure, notice postings, the
 * public access file) of record 112, on the database through the real runner
 * and the real routes. Builds its own firms on reserved domains.
 */
import { describe, it, expect, beforeAll, afterEach } from 'vitest'
import { as, req, json, prisma, resetDatabase } from './harness'
import { runAgent, registerAgent, unregisterAgent } from '@/lib/agents/runner'
import { registerContractsChecklist, CONTRACTS_CHECKLIST_AGENT } from '@/lib/agents/contracts-checklist'
import { registerImmigrationChecklist, IMMIGRATION_CHECKLIST_AGENT } from '@/lib/agents/immigration-checklist'
import { registerComplianceWatch, COMPLIANCE_WATCH_AGENT } from '@/lib/agents/compliance-watch'
import * as petitions from '@/app/api/compliance/immigration-petitions/route'
import * as petition from '@/app/api/compliance/immigration-petitions/[id]/route'
import * as itemRoute from '@/app/api/compliance/checklist-items/[id]/route'
import * as notices from '@/app/api/compliance/notice-postings/route'
import * as notice from '@/app/api/compliance/notice-postings/[id]/route'
import * as itemsList from '@/app/api/compliance/checklist-items/route'
import * as accessFiles from '@/app/api/compliance/access-files/route'
import * as accessFile from '@/app/api/compliance/access-files/[id]/route'
import * as decide from '@/app/api/decision-items/[id]/route'
import * as activateRoute from '@/app/api/contracts/[id]/activate/route'
import { decideBody } from '@/lib/decision-queue'

const tag = `c36${Date.now()}`
const mail = (n: string) => `${n}.${tag}@example.invalid`
const MON = new Date('2026-11-23T12:00:00Z')
const day = (s: string) => new Date(`${s}T00:00:00Z`)
const p = (id: string) => ({ params: Promise.resolve({ id }) })
const w: Record<string, any> = {}

async function person(name: string) {
  return prisma.person.create({ data: { name, primaryEmail: mail(name.toLowerCase().replace(/\s/g, '.')) } })
}
async function seat(companyId: string, who: any, roleId: string) {
  await prisma.context.create({ data: { personId: who.id, companyId, type: 'EMPLOYEE', roleId } as any })
}
const switchOn = (companyId: string, agentKey: string, state: 'OFF' | 'DRAFT_ONLY' | 'ON' = 'ON') => prisma.agentSwitch.upsert({
  where: { companyId_agentKey: { companyId, agentKey } }, update: { state }, create: { companyId, agentKey, state, changedById: w.owner.id },
})
function runs(key: string, register: () => void, companyId: string, now = MON) {
  unregisterAgent(key); register()
  return runAgent(key, companyId, now)
}
const cards = (companyId: string) => prisma.decisionItem.findMany({ where: { companyId }, orderBy: { createdAt: 'asc' } })
const ledger = (companyId: string, action: string) => prisma.recordAction.findMany({ where: { companyId, action } })
let n = 0
async function line(over: Record<string, unknown> = {}) {
  const who = await person(`Worker ${++n}`)
  return prisma.sellContract.create({
    data: { companyId: w.firm.id, clientCompanyId: w.client.id, personId: who.id, billRate: 12_500, startDate: day('2026-09-01'), engagementId: w.engagement.id, state: 'IN_PROGRESS', ...over } as any,
  })
}

beforeAll(async () => {
  await resetDatabase()
  w.firm = await prisma.company.create({ data: { name: `C36 Firm ${tag}`, slug: `c36-firm-${tag}`, kind: 'VENDOR' } })
  w.client = await prisma.company.create({ data: { name: `C36 Client ${tag}`, slug: `c36-client-${tag}`, kind: 'CLIENT' } as any })
  w.engagement = await prisma.engagement.create({ data: { title: `C36 ${tag}` } })
  const role = (companyId: string, name: string, permissions: string[]) => prisma.role.create({ data: { companyId, name, permissions } })
  w.owner = await person('Dana Owner'); w.hr = await person('Hana Resources'); w.cm = await person('Carl Contracts'); w.pm = await person('Pia Program'); w.clientOwner = await person('Cora Clientowner')
  await seat(w.firm.id, w.owner, (await role(w.firm.id, 'Owner', ['*'])).id)
  await seat(w.firm.id, w.hr, (await role(w.firm.id, 'HR', ['consultants.write', 'assignments.read', 'governance.read'])).id)
  await seat(w.firm.id, w.cm, (await role(w.firm.id, 'Contract Manager', ['assignments.write', 'assignments.read'])).id)
  await seat(w.client.id, w.clientOwner, (await role(w.client.id, 'Owner', ['*'])).id)
  await seat(w.client.id, w.pm, (await role(w.client.id, 'Program Manager', ['assignments.read'])).id)
  const policy = await prisma.governancePolicy.create({ data: { companyId: w.client.id, name: 'Time limit' } })
  await prisma.governanceRule.create({ data: { policyId: policy.id, ruleType: 'TENURE_CAP', enforcementMode: 'BLOCK', parameters: { maxMonths: 12 }, description: 'No placement past twelve months' } as any })
  w.site = await prisma.companyLocation.create({ data: { companyId: w.firm.id, name: 'Lakewood HQ' } as any })
  w.msa = await prisma.masterAgreement.create({ data: { vendorId: w.firm.id, clientId: w.client.id, paymentTerms: 30 } as any })
  for (const k of [CONTRACTS_CHECKLIST_AGENT, IMMIGRATION_CHECKLIST_AGENT, COMPLIANCE_WATCH_AGENT]) await switchOn(w.firm.id, k, 'OFF')
  await switchOn(w.client.id, COMPLIANCE_WATCH_AGENT, 'OFF')
})
afterEach(() => { for (const k of [CONTRACTS_CHECKLIST_AGENT, IMMIGRATION_CHECKLIST_AGENT, COMPLIANCE_WATCH_AGENT]) unregisterAgent(k) })

describe('the contracts checklist agent', () => {
  it('an agent that is off lists nothing and opens nothing', async () => {
    w.matched = await line()
    w.drifted = await line({ msaId: w.msa.id, paymentTerms: 45 })
    const out = await runs(CONTRACTS_CHECKLIST_AGENT, registerContractsChecklist, w.firm.id)
    expect(out.ran).toBe(false)
    expect(await prisma.checklistItem.count({ where: { companyId: w.firm.id } })).toBe(0)
    expect(await cards(w.firm.id)).toHaveLength(0)
  })

  it('a bill rate with no signed paper recorded reads as open, not drift, and opens no card on the first run or any later run', async () => {
    await switchOn(w.firm.id, CONTRACTS_CHECKLIST_AGENT, 'ON')
    await runs(CONTRACTS_CHECKLIST_AGENT, registerContractsChecklist, w.firm.id)
    await prisma.sellContract.update({ where: { id: w.matched.id }, data: { billRate: 12_800 } })
    await runs(CONTRACTS_CHECKLIST_AGENT, registerContractsChecklist, w.firm.id)
    await prisma.sellContract.update({ where: { id: w.matched.id }, data: { billRate: 12_500 } })
    await runs(CONTRACTS_CHECKLIST_AGENT, registerContractsChecklist, w.firm.id)
    const items = await prisma.checklistItem.findMany({ where: { ownerId: w.matched.id } })
    expect(items.map((i) => [i.label, i.state, i.agreedValue, i.actualValue])).toEqual([['Bill rate', 'OPEN', null, '$125.00 an hour']])
    expect((await cards(w.firm.id)).filter((x) => x.question.includes('Bill rate'))).toHaveLength(0)
  })

  it('a bill rate item listed before this change keeps its stored agreed value when the agent runs again', async () => {
    const old = await line()
    await prisma.checklistItem.create({ data: { companyId: w.firm.id, ownerType: 'SellContract', ownerId: old.id, kind: 'CONTRACT_TERM', label: 'Bill rate', agreedValue: '$125.00 an hour', actualValue: '$125.00 an hour', state: 'MET' } })
    await runs(CONTRACTS_CHECKLIST_AGENT, registerContractsChecklist, w.firm.id)
    const item = await prisma.checklistItem.findFirstOrThrow({ where: { ownerId: old.id, label: 'Bill rate' } })
    expect([item.state, item.agreedValue]).toEqual(['MET', '$125.00 an hour'])
    await prisma.checklistItem.deleteMany({ where: { ownerId: old.id } })
    await prisma.sellContract.update({ where: { id: old.id }, data: { state: 'ENDED' } })
  })

  it('once a person records the signed paper and the line matches, the bill rate reads as met', async () => {
    as(w.cm.primaryEmail)
    const item = await prisma.checklistItem.findFirstOrThrow({ where: { ownerId: w.matched.id, label: 'Bill rate' } })
    const r = await json(await itemRoute.POST(req('POST', `/api/compliance/checklist-items/${item.id}`, { action: 'RECORD_SIGNED', paperReference: 'Rate letter of Sep 1' }), p(item.id)))
    expect(r.status, JSON.stringify(r.body)).toBe(200)
    await runs(CONTRACTS_CHECKLIST_AGENT, registerContractsChecklist, w.firm.id)
    const after = await prisma.checklistItem.findUniqueOrThrow({ where: { id: item.id } })
    expect([after.state, after.agreedValue]).toEqual(['MET', '$125.00 an hour'])
  })

  it('payment terms that differ from the agreement are a drift and open one card to the Contract Manager', async () => {
    const item = await prisma.checklistItem.findFirstOrThrow({ where: { ownerId: w.drifted.id, label: 'Payment terms' } })
    expect([item.state, item.agreedValue, item.actualValue]).toEqual(['DRIFT', 'Net 30', 'Net 45'])
    const d = (await cards(w.firm.id)).filter((x) => JSON.stringify(x.proofLinks).includes(item.id))
    expect(d).toHaveLength(1)
    expect(d[0].ownerPersonId).toBe(w.cm.id)
    expect(d[0].question).toMatch(/Payment terms for Worker 2 at C36 Client .* reads Net 45 on the line. The agreed value is Net 30. Look at it\?/)
    expect(d[0].proof).toMatch(/changed nothing/)
  })

  it('running again opens no second card for the same drift', async () => {
    const before = (await cards(w.firm.id)).length
    await runs(CONTRACTS_CHECKLIST_AGENT, registerContractsChecklist, w.firm.id)
    expect((await cards(w.firm.id)).length).toBe(before)
  })

  it('a line rate that later differs from the recorded signed paper opens one decision to the contract manager and changes nothing', async () => {
    await prisma.sellContract.update({ where: { id: w.matched.id }, data: { billRate: 13_000 } })
    await runs(CONTRACTS_CHECKLIST_AGENT, registerContractsChecklist, w.firm.id)
    const item = await prisma.checklistItem.findFirstOrThrow({ where: { ownerId: w.matched.id, label: 'Bill rate' } })
    expect([item.state, item.agreedValue, item.actualValue]).toEqual(['DRIFT', '$125.00 an hour', '$130.00 an hour'])
    const d = (await cards(w.firm.id)).filter((x) => x.question.includes('Bill rate'))
    expect(d).toHaveLength(1)
    expect(d[0].ownerPersonId).toBe(w.cm.id)
    w.rateItem = item
  })

  it('recording a signed paper without saying which paper it is is refused in a sentence', async () => {
    as(w.cm.primaryEmail)
    const r = await json(await itemRoute.POST(req('POST', `/api/compliance/checklist-items/${w.rateItem.id}`, { action: 'RECORD_SIGNED' }), p(w.rateItem.id)))
    expect(r.status).toBe(422)
    expect(r.body.error.message).toBe('Say which signed paper this comes from: its name, number or date.')
  })

  it('a seat that does not look after contracts cannot record what a signed paper says', async () => {
    as(w.hr.primaryEmail)
    const r = await json(await itemRoute.POST(req('POST', `/api/compliance/checklist-items/${w.rateItem.id}`, { action: 'RECORD_SIGNED', paperReference: 'Amendment 2' }), p(w.rateItem.id)))
    expect(r.status).toBe(403)
  })

  it('a person recording the signed paper moves the agreed value, writes who did it, and the item is met', async () => {
    as(w.cm.primaryEmail)
    const r = await json(await itemRoute.POST(req('POST', `/api/compliance/checklist-items/${w.rateItem.id}`, { action: 'RECORD_SIGNED', paperReference: 'Rate amendment of Nov 20' }), p(w.rateItem.id)))
    expect(r.status, JSON.stringify(r.body)).toBe(200)
    const item = await prisma.checklistItem.findUniqueOrThrow({ where: { id: w.rateItem.id } })
    expect([item.state, item.agreedValue, item.decidedById]).toEqual(['MET', '$130.00 an hour', w.cm.id])
    const row = (await ledger(w.firm.id, 'AGREED_VALUE_RECORDED')).find((r) => r.summary.includes('Rate amendment of Nov 20'))!
    expect(row.personId).toBe(w.cm.id)
    expect(row.agentKey).toBeNull()
    expect(row.summary).toMatch(/Rate amendment of Nov 20/)
  })

  it('an item somebody waived with a reason is left alone by the agent', async () => {
    await prisma.checklistItem.update({ where: { id: w.rateItem.id }, data: { state: 'WAIVED_WITH_REASON', waivedReason: 'Client confirmed by phone' } })
    await prisma.sellContract.update({ where: { id: w.matched.id }, data: { billRate: 14_000 } })
    await runs(CONTRACTS_CHECKLIST_AGENT, registerContractsChecklist, w.firm.id)
    expect((await prisma.checklistItem.findUniqueOrThrow({ where: { id: w.rateItem.id } })).state).toBe('WAIVED_WITH_REASON')
  })

  it('a placement whose dates run past its order’s is a drift in the dates, said in a person’s words', async () => {
    const order = await prisma.workOrder.create({ data: { issuedById: w.client.id, issuedToId: w.firm.id, recordedById: w.firm.id, number: `PO-${tag}`, amount: '100000.00', startDate: day('2026-09-01'), endDate: day('2026-12-31') } as any })
    const l = await line({ workOrderId: order.id, startDate: day('2026-09-01'), endDate: day('2027-02-28') })
    await runs(CONTRACTS_CHECKLIST_AGENT, registerContractsChecklist, w.firm.id)
    const item = await prisma.checklistItem.findFirstOrThrow({ where: { ownerId: l.id, label: 'Line dates inside the order' } })
    expect(item.state).toBe('DRIFT')
    expect((await cards(w.firm.id)).some((x) => x.question.includes('outside the order’s Sep 1, 2026 to Dec 31, 2026'))).toBe(true)
  })
})

describe('the statement of work item', () => {
  const sowCards = async (lineId: string) => (await cards(w.firm.id)).filter((x) => x.question.includes('statement of work') && JSON.stringify(x.proofLinks).includes(lineId))

  it('a placement with no engagement or an empty statement of work has no statement of work item', async () => {
    w.noSow = await line({ engagementId: null })
    w.emptySow = await line({ engagementId: (await prisma.engagement.create({ data: { title: `Empty ${tag}`, statementOfWork: '  ' } })).id })
    await runs(CONTRACTS_CHECKLIST_AGENT, registerContractsChecklist, w.firm.id)
    expect(await prisma.checklistItem.count({ where: { ownerId: { in: [w.noSow.id, w.emptySow.id] }, label: 'Statement of work' } })).toBe(0)
  })

  it('a written statement of work with no signature date reads as drift and opens one card to the contract manager that says the agent changed nothing', async () => {
    w.sowEng = await prisma.engagement.create({ data: { title: `Sow ${tag}`, statementOfWork: 'Build the data platform in three phases.' } })
    w.unsigned = await line({ engagementId: w.sowEng.id })
    await runs(CONTRACTS_CHECKLIST_AGENT, registerContractsChecklist, w.firm.id)
    const item = await prisma.checklistItem.findFirstOrThrow({ where: { ownerId: w.unsigned.id, label: 'Statement of work' } })
    expect([item.state, item.agreedValue, item.actualValue]).toEqual(['DRIFT', 'Signed', 'Not signed'])
    const d = await sowCards(w.unsigned.id)
    expect(d).toHaveLength(1)
    expect(d[0].ownerPersonId).toBe(w.cm.id)
    expect(d[0].question).toMatch(/The statement of work for Worker \d+ at C36 Client .* is written and not signed\. Look at it\?/)
    expect(d[0].proof).toMatch(/changed nothing/)
  })

  it('running the contracts checklist twice opens the statement of work card only once', async () => {
    await runs(CONTRACTS_CHECKLIST_AGENT, registerContractsChecklist, w.firm.id)
    expect(await sowCards(w.unsigned.id)).toHaveLength(1)
  })

  it('a statement of work cannot be agreed by recording a paper on its line, so an unsigned one never reads as agreed', async () => {
    as(w.cm.primaryEmail)
    const item = await prisma.checklistItem.findFirstOrThrow({ where: { ownerId: w.unsigned.id, label: 'Statement of work' } })
    const r = await json(await itemRoute.POST(req('POST', `/api/compliance/checklist-items/${item.id}`, { action: 'RECORD_SIGNED', paperReference: 'SOW v1' }), p(item.id)))
    expect(r.status).toBe(422)
    expect(JSON.stringify(r.body)).toMatch(/signed on its engagement/)
    expect((await prisma.checklistItem.findUniqueOrThrow({ where: { id: item.id } })).state).toBe('DRIFT')
  })

  it('the checklist list says an unsigned statement of work is not signed, offers no paper to record on it, and says a rate with no paper has none', async () => {
    as(w.cm.primaryEmail)
    const r = await json(await itemsList.GET(req('GET', '/api/compliance/checklist-items')))
    const all = r.body.data.placements.flatMap((x: any) => x.items)
    const sow = all.find((i: any) => i.label === 'Statement of work' && i.state === 'DRIFT')
    expect(sow.recordable).toBe(false)
    expect(sow.says).toBe('The statement of work is written and not signed.')
    const open = all.find((i: any) => i.label === 'Bill rate' && i.state === 'OPEN')
    expect(open.recordable).toBe(true)
    expect(open.says).toMatch(/No signed paper is recorded yet\.$/)
  })

  it('a signed statement of work reads as met and opens no card', async () => {
    const signedEng = await prisma.engagement.create({ data: { title: `Signed ${tag}`, statementOfWork: 'Run the help desk.', sowSignedAt: day('2026-08-20') } })
    const l = await line({ engagementId: signedEng.id })
    await runs(CONTRACTS_CHECKLIST_AGENT, registerContractsChecklist, w.firm.id)
    expect((await prisma.checklistItem.findFirstOrThrow({ where: { ownerId: l.id, label: 'Statement of work' } })).state).toBe('MET')
    expect(await sowCards(l.id)).toHaveLength(0)
  })

  it('a placement reaches its statement of work through its own engagement first and its order’s engagement second', async () => {
    const orderEng = await prisma.engagement.create({ data: { title: `Order ${tag}`, statementOfWork: 'Order level scope.', sowSignedAt: day('2026-08-21') } })
    const order = await prisma.workOrder.create({ data: { issuedById: w.client.id, issuedToId: w.firm.id, recordedById: w.firm.id, number: `PO-S-${tag}`, amount: '100000.00', startDate: day('2026-09-01'), engagementId: orderEng.id } as any })
    const viaOrder = await line({ engagementId: null, workOrderId: order.id })
    const own = await line({ engagementId: w.sowEng.id, workOrderId: order.id })
    await runs(CONTRACTS_CHECKLIST_AGENT, registerContractsChecklist, w.firm.id)
    expect((await prisma.checklistItem.findFirstOrThrow({ where: { ownerId: viaOrder.id, label: 'Statement of work' } })).state).toBe('MET')
    expect((await prisma.checklistItem.findFirstOrThrow({ where: { ownerId: own.id, label: 'Statement of work' } })).state).toBe('DRIFT')
  })
})

describe('the onboarding pack', () => {
  it('a placement starting in three days with papers missing opens one card to HR naming them', async () => {
    w.soon = await line({ state: 'DRAFT', startDate: day('2026-11-26'), endDate: day('2027-05-31') })
    await line({ state: 'DRAFT', startDate: day('2026-12-20'), endDate: day('2027-05-31') })
    await runs(CONTRACTS_CHECKLIST_AGENT, registerContractsChecklist, w.firm.id)
    const d = (await cards(w.firm.id)).filter((x) => x.question.includes('starts at') && JSON.stringify(x.proofLinks).includes(w.soon.id))
    expect(d).toHaveLength(1)
    expect(d[0].ownerPersonId).toBe(w.hr.id)
    expect(d[0].question).toMatch(/starts at C36 Client .* in 3 days, and \d+ papers? (is|are) still missing: /)
    expect(d[0].proof).toMatch(/The agent sent nothing/)
  })

  it('a placement starting in twenty days gets no pack card yet', async () => {
    const later = (await cards(w.firm.id)).filter((x) => x.question.includes('in 26 days') || x.question.includes('in 27 days'))
    expect(later).toHaveLength(0)
  })

  it('running again opens no second pack card', async () => {
    const before = (await cards(w.firm.id)).length
    await runs(CONTRACTS_CHECKLIST_AGENT, registerContractsChecklist, w.firm.id)
    expect((await cards(w.firm.id)).length).toBe(before)
  })

  it('a placement already running is not asked for a pack', async () => {
    expect((await cards(w.firm.id)).filter((x) => JSON.stringify(x.proofLinks).includes(w.matched.id) && x.question.includes('starts at'))).toHaveLength(0)
  })
})

describe('the immigration checklist', () => {
  it('starting a petition makes each paper its own line, and the route files nothing', async () => {
    w.worker = await person('Priya Nair')
    await seat(w.firm.id, w.worker, (await prisma.role.findFirstOrThrow({ where: { companyId: w.firm.id, name: 'HR' } })).id)
    as(w.hr.primaryEmail)
    const r = await json(await petitions.POST(req('POST', '/api/compliance/immigration-petitions', { personId: w.worker.id, kind: 'SPECIALTY_OCCUPATION' })))
    expect(r.status, JSON.stringify(r.body)).toBe(201)
    w.petition = await prisma.petition.findUniqueOrThrow({ where: { id: r.body.data.id } })
    const lines = await prisma.checklistItem.findMany({ where: { ownerId: w.petition.id }, orderBy: { createdAt: 'asc' } })
    expect(lines.map((l) => [l.label, l.state])).toEqual([['Labor condition application', 'OPEN'], ['Petition form', 'OPEN'], ['Representation form', 'OPEN'], ['Approval notice copy', 'OPEN']])
  })

  it('a petition for a person the firm neither employs nor lists is refused in a sentence', async () => {
    const stranger = await person('Sam Stranger')
    as(w.hr.primaryEmail)
    const r = await json(await petitions.POST(req('POST', '/api/compliance/immigration-petitions', { personId: stranger.id, kind: 'SPECIALTY_OCCUPATION' })))
    expect(r.status).toBe(422)
    expect(r.body.error.message).toMatch(/not on your payroll or your bench/)
  })

  it('each signature line sends one card to the signatory seat named on it, and the others to the Owner', async () => {
    const lines = await prisma.checklistItem.findMany({ where: { ownerId: w.petition.id } })
    const pf = lines.find((l) => l.label === 'Petition form')!
    as(w.hr.primaryEmail)
    const named = await json(await itemRoute.POST(req('POST', `/api/compliance/checklist-items/${pf.id}`, { action: 'SET_SIGNATORY', signatoryPersonId: w.hr.id }), p(pf.id)))
    expect(named.status, JSON.stringify(named.body)).toBe(200)
    await switchOn(w.firm.id, IMMIGRATION_CHECKLIST_AGENT, 'ON')
    await runs(IMMIGRATION_CHECKLIST_AGENT, registerImmigrationChecklist, w.firm.id)
    const mine = (await cards(w.firm.id)).filter((x) => x.question.includes('needs your signature'))
    expect(mine).toHaveLength(3)
    expect(mine.find((x) => x.question.startsWith('The petition form'))!.ownerPersonId).toBe(w.hr.id)
    expect(mine.filter((x) => !x.question.startsWith('The petition form')).every((x) => x.ownerPersonId === w.owner.id)).toBe(true)
  })

  it('running again opens no second signature card', async () => {
    await runs(IMMIGRATION_CHECKLIST_AGENT, registerImmigrationChecklist, w.firm.id)
    expect((await cards(w.firm.id)).filter((x) => x.question.includes('needs your signature'))).toHaveLength(3)
  })

  it('the agent never marks a paper as on hand, whatever a card was answered', async () => {
    for (const c of (await cards(w.firm.id)).filter((x) => x.question.includes('needs your signature'))) {
      await prisma.decisionItem.update({ where: { id: c.id }, data: { state: 'APPROVED', decidedAt: new Date(), decidedByPersonId: w.owner.id } as any })
    }
    await runs(IMMIGRATION_CHECKLIST_AGENT, registerImmigrationChecklist, w.firm.id)
    expect(await prisma.checklistItem.count({ where: { ownerId: w.petition.id, state: 'MET' } })).toBe(0)
  })

  it('marking a paper on hand without its reference is refused in a sentence', async () => {
    const l = await prisma.checklistItem.findFirstOrThrow({ where: { ownerId: w.petition.id, label: 'Approval notice copy' } })
    as(w.hr.primaryEmail)
    const r = await json(await itemRoute.POST(req('POST', `/api/compliance/checklist-items/${l.id}`, { action: 'MARK_MET' }), p(l.id)))
    expect(r.status).toBe(422)
    expect(r.body.error.message).toMatch(/Etyme keeps the reference, never the paper/)
  })

  it('a petition is complete only when a person has recorded every line, and the agent then says so once', async () => {
    as(w.hr.primaryEmail)
    const lines = await prisma.checklistItem.findMany({ where: { ownerId: w.petition.id }, orderBy: { createdAt: 'asc' } })
    for (const l of lines.slice(0, 3)) {
      const r = await json(await itemRoute.POST(req('POST', `/api/compliance/checklist-items/${l.id}`, { action: 'MARK_MET', paperReference: `${l.label} copy 1` }), p(l.id)))
      expect(r.status, JSON.stringify(r.body)).toBe(200)
    }
    await runs(IMMIGRATION_CHECKLIST_AGENT, registerImmigrationChecklist, w.firm.id)
    expect(await ledger(w.firm.id, 'PETITION_PAPERS_COMPLETE')).toHaveLength(0)
    const last = lines[3]
    await json(await itemRoute.POST(req('POST', `/api/compliance/checklist-items/${last.id}`, { action: 'MARK_MET', paperReference: 'Approval notice copy 1' }), p(last.id)))
    await runs(IMMIGRATION_CHECKLIST_AGENT, registerImmigrationChecklist, w.firm.id)
    await runs(IMMIGRATION_CHECKLIST_AGENT, registerImmigrationChecklist, w.firm.id)
    expect(await ledger(w.firm.id, 'PETITION_PAPERS_COMPLETE')).toHaveLength(1)
  })

  it('a petition recorded without its lines gets them listed by the agent', async () => {
    const bare = await prisma.petition.create({ data: { companyId: w.firm.id, personId: w.worker.id, kind: 'SPECIALTY_OCCUPATION', stage: 'PREPARING', employerCompanyId: w.firm.id } })
    await runs(IMMIGRATION_CHECKLIST_AGENT, registerImmigrationChecklist, w.firm.id)
    expect(await prisma.checklistItem.count({ where: { ownerId: bare.id } })).toBe(4)
  })

  it('a petition that was withdrawn is not chased', async () => {
    const gone = await prisma.petition.create({ data: { companyId: w.firm.id, personId: w.worker.id, kind: 'SPECIALTY_OCCUPATION', stage: 'WITHDRAWN', employerCompanyId: w.firm.id } })
    await runs(IMMIGRATION_CHECKLIST_AGENT, registerImmigrationChecklist, w.firm.id)
    expect(await prisma.checklistItem.count({ where: { ownerId: gone.id } })).toBe(0)
  })

  it('starting a TN petition lists its type’s papers without a labor condition application and says the list is not yet confirmed by regulatory', async () => {
    as(w.hr.primaryEmail)
    const r = await json(await petitions.POST(req('POST', '/api/compliance/immigration-petitions', { personId: w.worker.id, kind: 'TN' })))
    expect(r.status, JSON.stringify(r.body)).toBe(201)
    w.tn = await prisma.petition.findUniqueOrThrow({ where: { id: r.body.data.id } })
    const lines = await prisma.checklistItem.findMany({ where: { ownerId: w.tn.id }, orderBy: { createdAt: 'asc' } })
    expect(lines.map((l) => l.label).sort()).toEqual(['Approval notice copy', 'Petition form', 'Representation form'])
    const row = (await ledger(w.firm.id, 'PETITION_STARTED')).find((x) => x.recordId === w.tn.id)!
    expect(row.summary).toMatch(/3 papers from the general list/)
    expect(row.summary).toMatch(/regulatory has not confirmed it/)
  })

  it('a TN petition’s signature lines are the ones the screen offers a signer for, and the list says it is unconfirmed', async () => {
    as(w.hr.primaryEmail)
    const r = await json(await petitions.GET(req('GET', '/api/compliance/immigration-petitions')))
    const tn = r.body.data.petitions.find((x: any) => x.id === w.tn.id)
    expect(tn.listConfirmed).toBe(false)
    expect(tn.lines.map((l: any) => [l.label, l.needsSignature])).toEqual([['Petition form', true], ['Representation form', true], ['Approval notice copy', false]])
  })

  it('the agent lists a TN petition’s papers rather than the H-1B four, and the route and the agent draw the same lines for the same kind', async () => {
    const bare = await prisma.petition.create({ data: { companyId: w.firm.id, personId: w.worker.id, kind: 'TN', stage: 'PREPARING', employerCompanyId: w.firm.id } })
    await runs(IMMIGRATION_CHECKLIST_AGENT, registerImmigrationChecklist, w.firm.id)
    const agentLines = (await prisma.checklistItem.findMany({ where: { ownerId: bare.id } })).map((l) => l.label).sort()
    const routeLines = (await prisma.checklistItem.findMany({ where: { ownerId: w.tn.id } })).map((l) => l.label).sort()
    expect(agentLines).toEqual(routeLines)
    expect(agentLines).not.toContain('Labor condition application')
    expect((await ledger(w.firm.id, 'PETITION_CHECKLIST_LISTED')).some((x) => x.recordId === bare.id && /regulatory has not confirmed/.test(x.summary))).toBe(true)
  })

  it('a petition listed under the old four papers is topped up, no line is deleted or relabeled, and a line on hand stays on hand', async () => {
    const old = await prisma.petition.create({ data: { companyId: w.firm.id, personId: w.worker.id, kind: 'TN', stage: 'PREPARING', employerCompanyId: w.firm.id } })
    await prisma.checklistItem.create({ data: { companyId: w.firm.id, ownerType: 'Petition', ownerId: old.id, kind: 'PETITION_PAPER', label: 'Labor condition application', state: 'MET', actualValue: 'LCA copy 1' } })
    await runs(IMMIGRATION_CHECKLIST_AGENT, registerImmigrationChecklist, w.firm.id)
    const lines = await prisma.checklistItem.findMany({ where: { ownerId: old.id } })
    expect(lines.map((l) => l.label).sort()).toEqual(['Approval notice copy', 'Labor condition application', 'Petition form', 'Representation form'])
    expect(lines.find((l) => l.label === 'Labor condition application')!.state).toBe('MET')
  })
})

describe('the compliance watch: tenure', () => {
  it('a person 27 days from the client’s twelve-month limit opens one card to the program manager', async () => {
    const near = await line({ startDate: day('2025-12-20'), endDate: null })
    const far = await line({ startDate: day('2026-08-01'), endDate: null })
    const past = await line({ startDate: day('2025-06-01'), endDate: null })
    w.near = near; w.far = far; w.past = past
    await switchOn(w.client.id, COMPLIANCE_WATCH_AGENT, 'ON')
    await runs(COMPLIANCE_WATCH_AGENT, registerComplianceWatch, w.client.id)
    const all = await cards(w.client.id)
    const nearName = (await prisma.person.findUniqueOrThrow({ where: { id: near.personId } })).name
    const farName = (await prisma.person.findUniqueOrThrow({ where: { id: far.personId } })).name
    const pastName = (await prisma.person.findUniqueOrThrow({ where: { id: past.personId } })).name
    const nearCards = all.filter((c) => c.question.startsWith(nearName))
    expect(nearCards).toHaveLength(1)
    expect(nearCards[0].ownerPersonId).toBe(w.pm.id)
    expect(nearCards[0].question).toMatch(/reaches the 12-month time limit at C36 Client .* in \d+ days\. Review the placement now\?/)
    expect(all.some((c) => c.question.startsWith(farName))).toBe(false)
    expect(all.filter((c) => c.question.startsWith(pastName))).toHaveLength(1)
    expect(all.find((c) => c.question.startsWith(pastName))!.question).toMatch(/passed the 12-month time limit .* and is still on site/)
  })

  it('running again the same day opens no second tenure card', async () => {
    const before = (await cards(w.client.id)).length
    await runs(COMPLIANCE_WATCH_AGENT, registerComplianceWatch, w.client.id)
    expect((await cards(w.client.id)).length).toBe(before)
  })

  it('the watch changes no placement: nothing is extended, ended or paused', async () => {
    expect((await prisma.sellContract.findUniqueOrThrow({ where: { id: w.near.id } })).state).toBe('IN_PROGRESS')
    expect((await prisma.sellContract.findUniqueOrThrow({ where: { id: w.past.id } })).endDate).toBeNull()
  })

  it('a firm that set no limit is not watched, so a supplier never reads another firm’s days', async () => {
    await switchOn(w.firm.id, COMPLIANCE_WATCH_AGENT, 'ON')
    const before = (await cards(w.firm.id)).length
    await runs(COMPLIANCE_WATCH_AGENT, registerComplianceWatch, w.firm.id)
    expect((await cards(w.firm.id)).filter((c) => c.question.includes('time limit'))).toHaveLength(0)
    expect((await cards(w.firm.id)).length).toBeGreaterThanOrEqual(before)
  })
})

describe('the compliance watch: notice postings', () => {
  it('a person records a notice posted at a site, and the period end is ten working days on', async () => {
    as(w.hr.primaryEmail)
    const a = await json(await notices.POST(req('POST', '/api/compliance/notice-postings', { kind: 'Labor condition', locationId: w.site.id, postedOn: '2026-11-09' })))
    expect(a.status, JSON.stringify(a.body)).toBe(201)
    const b = await json(await notices.POST(req('POST', '/api/compliance/notice-postings', { kind: 'Labor condition', locationId: w.site.id, postedOn: '2026-11-16' })))
    w.noticeA = a.body.data.id; w.noticeB = b.body.data.id
    const list = await json(await notices.GET(req('GET', '/api/compliance/notice-postings')))
    expect(list.body.data.notices.map((x: any) => [x.postedOn, x.periodEndsOn])).toEqual([['2026-11-16', '2026-11-30'], ['2026-11-09', '2026-11-23']])
  })

  it('a notice at a site that is not the firm’s is refused in a sentence', async () => {
    as(w.hr.primaryEmail)
    const r = await json(await notices.POST(req('POST', '/api/compliance/notice-postings', { kind: 'Labor condition', locationId: 'nope', postedOn: '2026-11-09' })))
    expect(r.status).toBe(422)
    expect(r.body.error.message).toMatch(/must be one of your firm’s sites/)
  })

  it('when a posting period ends the agent opens one card to HR to take it down, and not for the notice still up', async () => {
    await runs(COMPLIANCE_WATCH_AGENT, registerComplianceWatch, w.firm.id)
    const mine = (await cards(w.firm.id)).filter((c) => c.question.includes('has been up its required time'))
    expect(mine).toHaveLength(1)
    expect(mine[0].ownerPersonId).toBe(w.hr.id)
    expect(mine[0].question).toBe('The Labor condition notice posted at Lakewood HQ on Nov 9, 2026 has been up its required time. Take it down and record the removal?')
    expect(await prisma.noticePosting.count({ where: { takenDownOn: { not: null } } })).toBe(0)
  })

  it('taking a notice down early is refused until a reason is given, then recorded with it', async () => {
    as(w.hr.primaryEmail)
    const no = await json(await notice.PATCH(req('PATCH', `/api/compliance/notice-postings/${w.noticeB}`, { takenDownOn: '2026-11-20' }), p(w.noticeB)))
    expect(no.status).toBe(422)
    expect(no.body.error.message).toMatch(/Say why the notice came down sooner/)
    const yes = await json(await notice.PATCH(req('PATCH', `/api/compliance/notice-postings/${w.noticeB}`, { takenDownOn: '2026-11-20', reason: 'The site closed early' }), p(w.noticeB)))
    expect(yes.status, JSON.stringify(yes.body)).toBe(200)
    expect((await ledger(w.firm.id, 'NOTICE_REMOVED_EARLY'))[0].summary).toMatch(/Reason: The site closed early/)
  })

  it('a person recording the removal on time closes the loop and a notice cannot come down before it went up', async () => {
    as(w.hr.primaryEmail)
    const bad = await json(await notice.PATCH(req('PATCH', `/api/compliance/notice-postings/${w.noticeA}`, { takenDownOn: '2026-11-01' }), p(w.noticeA)))
    expect(bad.status).toBe(422)
    const ok = await json(await notice.PATCH(req('PATCH', `/api/compliance/notice-postings/${w.noticeA}`, { takenDownOn: '2026-11-23' }), p(w.noticeA)))
    expect(ok.status, JSON.stringify(ok.body)).toBe(200)
    expect((await prisma.noticePosting.findUniqueOrThrow({ where: { id: w.noticeA } })).removedById).toBe(w.hr.id)
    const before = (await cards(w.firm.id)).length
    await runs(COMPLIANCE_WATCH_AGENT, registerComplianceWatch, w.firm.id)
    expect((await cards(w.firm.id)).length).toBe(before)
  })
})

describe('the compliance watch: the public access file', () => {
  it('a petition filed on a Friday has its file tracked as due the Monday, with one card to HR', async () => {
    as(w.hr.primaryEmail)
    const f = await json(await petition.PATCH(req('PATCH', `/api/compliance/immigration-petitions/${w.petition.id}`, { filedOn: '2026-11-20', stage: 'FILED' }), p(w.petition.id)))
    expect(f.status, JSON.stringify(f.body)).toBe(200)
    await runs(COMPLIANCE_WATCH_AGENT, registerComplianceWatch, w.firm.id)
    const file = await prisma.publicAccessFile.findFirstOrThrow({ where: { petitionId: w.petition.id } })
    expect(file.readyBy.toISOString().slice(0, 10)).toBe('2026-11-23')
    expect(file.approvedById).toBeNull()
    const d = (await cards(w.firm.id)).filter((c) => c.question.includes('public access file'))
    expect(d).toHaveLength(1)
    expect(d[0].ownerPersonId).toBe(w.hr.id)
    expect(d[0].question).toBe('The public access file for Priya Nair’s petition is due Nov 23, 2026. Is it ready to approve?')
    w.file = file
  })

  it('running again opens no second tracker and no second card', async () => {
    await runs(COMPLIANCE_WATCH_AGENT, registerComplianceWatch, w.firm.id)
    expect(await prisma.publicAccessFile.count({ where: { petitionId: w.petition.id } })).toBe(1)
    expect((await cards(w.firm.id)).filter((c) => c.question.includes('public access file'))).toHaveLength(1)
  })

  it('once the due day has passed with no approval a second card says it is overdue', async () => {
    await runs(COMPLIANCE_WATCH_AGENT, registerComplianceWatch, w.firm.id, new Date('2026-11-25T12:00:00Z'))
    const late = (await cards(w.firm.id)).filter((c) => c.question.includes('was due Nov 23, 2026 and is not approved'))
    expect(late).toHaveLength(1)
  })

  it('approving after the due day is refused until a reason is given, then recorded as late with it', async () => {
    as(w.hr.primaryEmail)
    const no = await json(await accessFile.PATCH(req('PATCH', `/api/compliance/access-files/${w.file.id}`, { readyOn: '2026-11-25' }), p(w.file.id)))
    expect(no.status).toBe(422)
    expect(no.body.error.message).toMatch(/Say why it was ready later/)
    const yes = await json(await accessFile.PATCH(req('PATCH', `/api/compliance/access-files/${w.file.id}`, { readyOn: '2026-11-25', reason: 'Counsel sent it back for a correction' }), p(w.file.id)))
    expect(yes.status, JSON.stringify(yes.body)).toBe(200)
    const done = await prisma.publicAccessFile.findUniqueOrThrow({ where: { id: w.file.id } })
    expect([done.approvedById, done.readyOn?.toISOString().slice(0, 10)]).toEqual([w.hr.id, '2026-11-25'])
    expect((await ledger(w.firm.id, 'ACCESS_FILE_APPROVED_LATE'))[0].summary).toMatch(/Reason: Counsel sent it back/)
  })

  it('an approved file opens no further card', async () => {
    const before = (await cards(w.firm.id)).length
    await runs(COMPLIANCE_WATCH_AGENT, registerComplianceWatch, w.firm.id, new Date('2026-11-27T12:00:00Z'))
    expect((await cards(w.firm.id)).length).toBe(before)
  })
})

describe('what these agents never do', () => {
  it('no task was proposed and nothing was sent, on any of the three agents', async () => {
    expect(await prisma.agentTask.count({ where: { companyId: { in: [w.firm.id, w.client.id] } } })).toBe(0)
  })

  it('every act the agents did is on the ledger under the agent’s key with its rule version', async () => {
    const rows = await prisma.recordAction.findMany({ where: { companyId: { in: [w.firm.id, w.client.id] }, agentKey: { in: [CONTRACTS_CHECKLIST_AGENT, IMMIGRATION_CHECKLIST_AGENT, COMPLIANCE_WATCH_AGENT] }, action: { notIn: ['NOT_RUN', 'STOPPED_AT_CAP', 'FAILED', 'SWITCH_CHANGED'] } } })
    expect(rows.length).toBeGreaterThan(10)
    expect(rows.every((r) => r.heldAs === 'agent' && r.ruleVersion)).toBe(true)
  })

  it('on drafts only the agents still list and open cards, since they send nothing', async () => {
    await switchOn(w.firm.id, CONTRACTS_CHECKLIST_AGENT, 'DRAFT_ONLY')
    const l = await line({ msaId: w.msa.id, paymentTerms: 60 })
    const out = await runs(CONTRACTS_CHECKLIST_AGENT, registerContractsChecklist, w.firm.id)
    expect(out.ran).toBe(true)
    expect(await prisma.checklistItem.count({ where: { ownerId: l.id, state: 'DRIFT' } })).toBe(1)
  })
})

describe('the two new lists the screens read', () => {
  it('a seat that does not look after contracts is refused the checklist list, and the refusal is on the access log before the answer', async () => {
    const outsider = await person('Olive Outsider')
    await seat(w.firm.id, outsider, (await prisma.role.create({ data: { companyId: w.firm.id, name: 'Reader', permissions: ['requirements.read'] } })).id)
    const before = await prisma.accessLog.count({ where: { actorPersonId: outsider.id } })
    as(outsider.primaryEmail)
    const r = await json(await itemsList.GET(req('GET', '/api/compliance/checklist-items')))
    expect(r.status).toBe(403)
    expect(await prisma.accessLog.count({ where: { actorPersonId: outsider.id } })).toBe(before + 1)
    w.outsider = outsider
  })

  it('the contract manager reads the checklist list with the agreed value beside the line’s own', async () => {
    as(w.cm.primaryEmail)
    const r = await json(await itemsList.GET(req('GET', '/api/compliance/checklist-items')))
    expect(r.status).toBe(200)
    expect(Array.isArray(r.body.data.placements)).toBe(true)
    expect(r.body.data.rules.confirmed).toBe(false)
  })

  it('a seat that does not look after paperwork is refused the public access files, and the refusal is on the access log before the answer', async () => {
    const before = await prisma.accessLog.count({ where: { actorPersonId: w.outsider.id } })
    as(w.outsider.primaryEmail)
    const r = await json(await accessFiles.GET(req('GET', '/api/compliance/access-files')))
    expect(r.status).toBe(403)
    expect(await prisma.accessLog.count({ where: { actorPersonId: w.outsider.id } })).toBe(before + 1)
  })

  it('HR reads the public access files with the day each is due and whether a person approved it', async () => {
    as(w.hr.primaryEmail)
    const r = await json(await accessFiles.GET(req('GET', '/api/compliance/access-files')))
    expect(r.status).toBe(200)
    expect(Array.isArray(r.body.data.files)).toBe(true)
    expect(r.body.data.mayApprove).toBe(true)
  })
})

describe('who keeps petitions, notices and public access files', () => {
  async function seatOf(name: string, role: string, permissions: string[]) {
    const who = await person(name)
    await seat(w.firm.id, who, (await prisma.role.create({ data: { companyId: w.firm.id, name: role, permissions } })).id)
    return who
  }
  const logged = (id: string) => prisma.accessLog.count({ where: { actorPersonId: id } })

  it('a recruiter cannot read or write petitions, notices or public access files', async () => {
    const recruiter = await seatOf('Rita Recruiter', 'Recruiter', ['consultants.read', 'consultants.write', 'assignments.read', 'timesheets.read'])
    as(recruiter.primaryEmail)
    const before = await logged(recruiter.id)
    const attempts = [
      await petitions.GET(req('GET', '/api/compliance/immigration-petitions')),
      await petitions.POST(req('POST', '/api/compliance/immigration-petitions', { personId: w.worker.id, kind: 'EXTENSION' })),
      await petition.PATCH(req('PATCH', `/api/compliance/immigration-petitions/${w.petition.id}`, { filedOn: '2026-11-24' }), p(w.petition.id)),
      await notices.GET(req('GET', '/api/compliance/notice-postings')),
      await notices.POST(req('POST', '/api/compliance/notice-postings', { kind: 'Labor condition notice', locationId: w.site.id, postedOn: '2026-11-23' })),
      await accessFiles.GET(req('GET', '/api/compliance/access-files')),
      await accessFile.PATCH(req('PATCH', `/api/compliance/access-files/${w.file.id}`, { readyOn: '2026-11-23' }), p(w.file.id)),
    ]
    expect(attempts.map((r) => r.status)).toEqual([403, 403, 403, 403, 403, 403, 403])
    const one = await prisma.checklistItem.findFirstOrThrow({ where: { ownerId: w.petition.id }, orderBy: { id: 'asc' } })
    const paper = await json(await itemRoute.POST(req('POST', `/api/compliance/checklist-items/${one.id}`, { action: 'MARK_MET', paperReference: 'LCA 123' }), p(one.id)))
    expect(paper.status).toBe(403)
    expect(await prisma.checklistItem.findUniqueOrThrow({ where: { id: one.id } }).then((i) => i.actualValue)).toBe(one.actualValue)
    // Every one of the eight refusals is on the access log before its answer went out.
    expect(await logged(recruiter.id)).toBe(before + 8)
  })

  it('the contract manager reads contract checklist items and sees no petition section and no Notices tab', async () => {
    as(w.cm.primaryEmail)
    const list = await json(await itemsList.GET(req('GET', '/api/compliance/checklist-items')))
    expect(list.status).toBe(200)
    expect(list.body.data.keepsPapers).toBe(false)
    expect((await petitions.GET(req('GET', '/api/compliance/immigration-petitions'))).status).toBe(403)
    expect((await notices.GET(req('GET', '/api/compliance/notice-postings'))).status).toBe(403)
  })

  it('HR and the compliance officer read and write all three', async () => {
    const officer = await seatOf('Cleo Compliance', 'Compliance Officer', ['consultants.read', 'assignments.read', 'timesheets.read', 'governance.read', 'privacy.manage'])
    for (const who of [w.hr, officer]) {
      as(who.primaryEmail)
      expect((await petitions.GET(req('GET', '/api/compliance/immigration-petitions'))).status).toBe(200)
      expect((await notices.GET(req('GET', '/api/compliance/notice-postings'))).status).toBe(200)
      expect((await accessFiles.GET(req('GET', '/api/compliance/access-files'))).status).toBe(200)
    }
    as(officer.primaryEmail)
    const started = await json(await petitions.POST(req('POST', '/api/compliance/immigration-petitions', { personId: w.worker.id, kind: 'H-1B extension' })))
    expect(started.status, JSON.stringify(started.body)).toBe(201)
    const posted = await json(await notices.POST(req('POST', '/api/compliance/notice-postings', { kind: 'Labor condition notice', locationId: w.site.id, postedOn: '2026-11-23' })))
    expect(posted.status, JSON.stringify(posted.body)).toBe(201)
    const filed = await json(await petition.PATCH(req('PATCH', `/api/compliance/immigration-petitions/${started.body.data.id}`, { filedOn: '2026-11-18' }), p(started.body.data.id)))
    expect(filed.status, JSON.stringify(filed.body)).toBe(200)
    const file = await prisma.publicAccessFile.findFirstOrThrow({ where: { petitionId: started.body.data.id } })
    const approved = await json(await accessFile.PATCH(req('PATCH', `/api/compliance/access-files/${file.id}`, { readyOn: '2026-11-19' }), p(file.id)))
    expect(approved.status, JSON.stringify(approved.body)).toBe(200)
    w.keptPetition = started.body.data.id
  })

  it('a petition with a filing day has its public access file tracked by recording the day, with no agent run', async () => {
    const file = await prisma.publicAccessFile.findFirstOrThrow({ where: { petitionId: w.keptPetition } })
    expect(file.readyBy.toISOString().slice(0, 10)).toBe('2026-11-19')
    expect(await ledger(w.firm.id, 'ACCESS_FILE_TRACKED').then((r) => r.some((x) => x.recordId === file.id))).toBe(true)
  })

  it('recording the filing day moves the petition’s stage to filed', async () => {
    expect((await prisma.petition.findUniqueOrThrow({ where: { id: w.keptPetition } })).stage).toBe('FILED')
  })

  it('changing the filing day moves the access file’s due day with it', async () => {
    const other = await person('Nia Okafor')
    await seat(w.firm.id, other, (await prisma.role.findFirstOrThrow({ where: { companyId: w.firm.id, name: 'HR' } })).id)
    as(w.hr.primaryEmail)
    const made = await json(await petitions.POST(req('POST', '/api/compliance/immigration-petitions', { personId: other.id, kind: 'EXTENSION', filedOn: '2026-11-18' })))
    expect(made.status, JSON.stringify(made.body)).toBe(201)
    const id = made.body.data.id
    const due = async () => (await prisma.publicAccessFile.findFirstOrThrow({ where: { petitionId: id } })).readyBy.toISOString().slice(0, 10)
    expect(await due()).toBe('2026-11-19')
    const moved = await json(await petition.PATCH(req('PATCH', `/api/compliance/immigration-petitions/${id}`, { filedOn: '2026-11-20' }), p(id)))
    expect(moved.status, JSON.stringify(moved.body)).toBe(200)
    expect(await due()).toBe('2026-11-23')
    expect(await prisma.publicAccessFile.count({ where: { petitionId: id } })).toBe(1)
    expect((await ledger(w.firm.id, 'ACCESS_FILE_DUE_MOVED')).some((r) => /due 2026-11-23, not 2026-11-19/.test(r.summary))).toBe(true)
  })

  it('a petition’s papers come back in their list order after one is saved', async () => {
    as(w.hr.primaryEmail)
    const lines = await prisma.checklistItem.findMany({ where: { ownerId: w.keptPetition } })
    const last = lines.find((l) => l.label === 'Approval notice copy')!
    await json(await itemRoute.POST(req('POST', `/api/compliance/checklist-items/${last.id}`, { action: 'MARK_MET', paperReference: 'I-797' }), p(last.id)))
    const r = await json(await petitions.GET(req('GET', '/api/compliance/immigration-petitions')))
    const mine = r.body.data.petitions.find((x: any) => x.id === w.keptPetition)
    expect(mine.lines.map((l: any) => l.label)).toEqual(['Labor condition application', 'Petition form', 'Representation form', 'Approval notice copy'])
  })
})

describe('the notice timing check', () => {
  const post = async (postedOn: string, extra: Record<string, unknown> = {}) => {
    as(w.hr.primaryEmail)
    const r = await json(await notices.POST(req('POST', '/api/compliance/notice-postings', { kind: 'Timing notice', locationId: w.site.id, postedOn, ...extra })))
    return r
  }
  const timingCards = async () => (await cards(w.firm.id)).filter((c) => c.question.includes('Timing notice') && c.question.includes('filing day it is measured against'))

  it('a notice with no filing day entered is saved and has no timing verdict', async () => {
    const r = await post('2026-11-02')
    expect(r.status, JSON.stringify(r.body)).toBe(201)
    const list = await json(await notices.GET(req('GET', '/api/compliance/notice-postings')))
    const row = list.body.data.notices.find((x: any) => x.id === r.body.data.id)
    expect([row.measuredFromOn, row.timing]).toEqual([null, null])
    expect(list.body.data.rules).toMatchObject({ noticeLeadDays: 30, confirmed: false })
  })

  it('a filing day typed in a way that is not a day is refused in a sentence on that field', async () => {
    const r = await post('2026-11-02', { measuredFromOn: 'next week' })
    expect(r.status).toBe(422)
    expect(r.body.error.field).toBe('measuredFromOn')
  })

  it('a notice posted late is still saved, and the late timing is shown beside it', async () => {
    const r = await post('2026-11-05', { measuredFromOn: '2026-11-03' })
    expect(r.status, JSON.stringify(r.body)).toBe(201)
    w.lateNotice = r.body.data.id
    const list = await json(await notices.GET(req('GET', '/api/compliance/notice-postings')))
    const row = list.body.data.notices.find((x: any) => x.id === w.lateNotice)
    expect([row.measuredFromOn, row.timing]).toEqual(['2026-11-03', 'LATE'])
  })

  it('a notice posted before its filing day opens no card, and neither does one with no filing day', async () => {
    const ok = await post('2026-11-03', { measuredFromOn: '2026-11-10' })
    expect(ok.status).toBe(201)
    w.onTime = ok.body.data.id
    await runs(COMPLIANCE_WATCH_AGENT, registerComplianceWatch, w.firm.id)
    expect((await timingCards()).filter((c) => JSON.stringify(c.proofLinks).includes(w.onTime))).toHaveLength(0)
  })

  it('the compliance watch opens one card to HR or the compliance officer for a notice dated after its filing day, and says the agent posted, removed and changed nothing', async () => {
    const mine = (await timingCards()).filter((c) => JSON.stringify(c.proofLinks).includes(w.lateNotice))
    expect(mine).toHaveLength(1)
    expect(mine[0].ownerPersonId).toBe(w.hr.id)
    expect(mine[0].question).toBe('The Timing notice notice posted at Lakewood HQ on Nov 5, 2026 is dated after the filing day it is measured against, Nov 3, 2026. Check the days on the record?')
    expect(mine[0].proof).toMatch(/proposed rule, not confirmed by regulatory/i)
    expect(mine[0].proof).toMatch(/posted, removed and changed nothing/)
    expect(await ledger(w.firm.id, 'NOTICE_TIMING_FLAGGED')).toHaveLength(1)
  })

  it('running the compliance watch twice opens the late-notice card once', async () => {
    await runs(COMPLIANCE_WATCH_AGENT, registerComplianceWatch, w.firm.id)
    expect((await timingCards()).filter((c) => JSON.stringify(c.proofLinks).includes(w.lateNotice))).toHaveLength(1)
  })

  it('the late-notice card and the period-ended card for the same notice are two separate cards', async () => {
    const own = (await cards(w.firm.id)).filter((c) => JSON.stringify(c.proofLinks).includes(w.lateNotice))
    expect(own.some((c) => c.question.includes('filing day it is measured against'))).toBe(true)
    expect(own.some((c) => c.question.includes('has been up its required time'))).toBe(true)
    expect(own).toHaveLength(2)
  })

  it('a late-notice card opened first never stops the take-down card when the notice’s period ends later', async () => {
    const r = await post('2026-11-20', { measuredFromOn: '2026-11-10' })
    const id = r.body.data.id
    await runs(COMPLIANCE_WATCH_AGENT, registerComplianceWatch, w.firm.id, MON)
    const mine = async () => (await cards(w.firm.id)).filter((c) => JSON.stringify(c.proofLinks).includes(id))
    expect((await mine()).map((c) => c.question.includes('filing day it is measured against'))).toEqual([true])
    await runs(COMPLIANCE_WATCH_AGENT, registerComplianceWatch, w.firm.id, new Date('2026-12-15T12:00:00Z'))
    const after = await mine()
    expect(after).toHaveLength(2)
    expect(after.some((c) => c.question.includes('has been up its required time'))).toBe(true)
  })

  it('a late notice can still be taken down and recorded, and is still flagged once it is down', async () => {
    as(w.hr.primaryEmail)
    const r = await json(await notice.PATCH(req('PATCH', `/api/compliance/notice-postings/${w.lateNotice}`, { takenDownOn: '2026-11-23' }), p(w.lateNotice)))
    expect(r.status, JSON.stringify(r.body)).toBe(200)
    const list = await json(await notices.GET(req('GET', '/api/compliance/notice-postings')))
    expect(list.body.data.notices.find((x: any) => x.id === w.lateNotice).timing).toBe('LATE')
  })

  it('the filing day can be entered later on a notice already on file, with a line on the record, and a day that is not a day is refused', async () => {
    const r = await post('2026-09-01')
    const id = r.body.data.id
    as(w.hr.primaryEmail)
    const bad = await json(await notice.PATCH(req('PATCH', `/api/compliance/notice-postings/${id}`, { measuredFromOn: 'soon' }), p(id)))
    expect(bad.status).toBe(422)
    expect(bad.body.error.field).toBe('measuredFromOn')
    const ok = await json(await notice.PATCH(req('PATCH', `/api/compliance/notice-postings/${id}`, { measuredFromOn: '2026-08-15' }), p(id)))
    expect(ok.status, JSON.stringify(ok.body)).toBe(200)
    expect((await prisma.noticePosting.findUniqueOrThrow({ where: { id } })).measuredFromOn?.toISOString().slice(0, 10)).toBe('2026-08-15')
    expect((await ledger(w.firm.id, 'NOTICE_FILING_DAY_RECORDED')).some((x) => x.recordId === id && /2026-08-15/.test(x.summary))).toBe(true)
    await runs(COMPLIANCE_WATCH_AGENT, registerComplianceWatch, w.firm.id)
    expect((await timingCards()).filter((c) => JSON.stringify(c.proofLinks).includes(id))).toHaveLength(1)
  })

  it('a notice taken down on time but dated late is still flagged', async () => {
    const r = await post('2026-11-02', { measuredFromOn: '2026-11-01' })
    const id = r.body.data.id
    as(w.hr.primaryEmail)
    await json(await notice.PATCH(req('PATCH', `/api/compliance/notice-postings/${id}`, { takenDownOn: '2026-11-23' }), p(id)))
    await runs(COMPLIANCE_WATCH_AGENT, registerComplianceWatch, w.firm.id)
    expect((await timingCards()).filter((c) => JSON.stringify(c.proofLinks).includes(id))).toHaveLength(1)
  })

  it('a notice dated more than thirty days before its filing day opens a card that says so', async () => {
    const r = await post('2026-09-01', { measuredFromOn: '2026-11-10' })
    await runs(COMPLIANCE_WATCH_AGENT, registerComplianceWatch, w.firm.id)
    const mine = (await timingCards()).filter((c) => JSON.stringify(c.proofLinks).includes(r.body.data.id))
    expect(mine).toHaveLength(1)
    expect(mine[0].question).toMatch(/more than 30 days before the filing day it is measured against, Nov 10, 2026/)
  })
})

describe('the placement record and the complete pack: cards for a person to read (record 112, chain 3)', () => {
  const placementCards = async (companyId: string, lineId: string) => (await cards(companyId)).filter((x) => x.question.startsWith('Confirm the placement record') && JSON.stringify(x.proofLinks).includes(lineId))
  const packCards = async (companyId: string, lineId: string) => (await cards(companyId)).filter((x) => /starts at|are on file|is on file/.test(x.question) && JSON.stringify(x.proofLinks).includes(lineId))
  const runCm = () => runs(CONTRACTS_CHECKLIST_AGENT, registerContractsChecklist, w.firm.id)
  const say = async (email: string, id: string) => { as(email); return json(await decide.POST(req('POST', `/api/decision-items/${id}`, decideBody('APPROVE', '', '')), p(id))) }

  it('the agent opens one card to the Contract Manager to confirm the placement record for a line that has not started', async () => {
    await switchOn(w.firm.id, CONTRACTS_CHECKLIST_AGENT, 'ON')
    w.fresh = await line({ state: 'PENDING_VERIFICATION', startDate: day('2026-12-14'), endDate: day('2027-06-30') })
    await runCm(); await runCm()
    const c = await placementCards(w.firm.id, w.fresh.id)
    expect(c).toHaveLength(1)
    expect(c[0].ownerPersonId).toBe(w.cm.id)
    expect(c[0].question).toMatch(/^Confirm the placement record for Worker \d+ at C36 Client /)
    expect((c[0].proofLinks as any[])[0]).toEqual({ recordType: 'PlacementRecord', recordId: w.fresh.id })
    expect((c[0].proofLinks as any[]).slice(1)).toEqual([{ recordType: 'SellContract', recordId: w.fresh.id }])
  })

  it('the decision page opens the line from the placement card and draws no link for the dedupe label', async () => {
    const [c] = await placementCards(w.firm.id, w.fresh.id)
    as(w.cm.primaryEmail)
    const r = await json(await decide.GET(req('GET', `/api/decision-items/${c.id}`), p(c.id)))
    expect(r.status, JSON.stringify(r.body)).toBe(200)
    const links = r.body.data.proofLinks as { recordType: string; name: string | null; href: string }[]
    expect(links.find((l) => l.recordType === 'PlacementRecord')?.name).toBeNull()
    const opened = links.find((l) => l.recordType === 'SellContract')
    expect(opened?.name).toMatch(/^Worker \d+ at C36 Client/)
    expect(opened?.href).toContain(`/dashboard/records/SellContract/${w.fresh.id}`)
  })

  it('the placement card names the customer, the bill rate, the start and end days and the suppliers on the firm’s own chain', async () => {
    const sub = await prisma.company.create({ data: { name: `C36 Sub ${tag}`, slug: `c36-sub-${tag}`, kind: 'VENDOR' } })
    const who = await person('Chain Person')
    const bc = await prisma.buyContract.create({ data: { companyId: w.firm.id, vendorCompanyId: sub.id, contractType: 'W2', state: 'PENDING_VERIFICATION', startDate: day('2026-12-14') } as any })
    await prisma.buyContractCandidate.create({ data: { buyContractId: bc.id, personId: who.id, payRate: 7_700, state: 'ACTIVE', startDate: day('2026-12-14') } })
    w.chained = await prisma.sellContract.create({ data: { companyId: w.firm.id, clientCompanyId: w.client.id, personId: who.id, billRate: 12_500, startDate: day('2026-12-14'), endDate: day('2027-06-30'), engagementId: w.engagement.id, state: 'DRAFT' } as any })
    await runCm()
    const [c] = await placementCards(w.firm.id, w.chained.id)
    expect(c.proof).toContain(`Customer: C36 Client ${tag}.`)
    expect(c.proof).toContain('Bill rate: $125.00 an hour.')
    expect(c.proof).toContain('Starts Dec 14, 2026 and ends Jun 30, 2027.')
    expect(c.proof).toContain(`Suppliers on this firm’s own chain: C36 Sub ${tag}.`)
  })

  it('the placement card shows no buy rate', async () => {
    const [c] = await placementCards(w.firm.id, w.chained.id)
    expect(c.proof).not.toMatch(/77\.00|7,?700/)
  })

  it('the placement card names the worksite only where it differs from the customer, and otherwise says the customer’s own site', async () => {
    const [own] = await placementCards(w.firm.id, w.fresh.id)
    expect(own.proof).toContain('Worksite: the customer’s own site.')
    const plant = await prisma.company.create({ data: { name: `C36 Plant ${tag}`, slug: `c36-plant-${tag}`, kind: 'CLIENT' } as any })
    const there = await line({ state: 'DRAFT', startDate: day('2026-12-15'), endClientCompanyId: plant.id })
    await runCm()
    const [c] = await placementCards(w.firm.id, there.id)
    expect(c.proof).toContain(`Worksite: C36 Plant ${tag}.`)
    const same = await line({ state: 'DRAFT', startDate: day('2026-12-16'), endClientCompanyId: w.client.id })
    await runCm()
    expect((await placementCards(w.firm.id, same.id))[0].proof).toContain('Worksite: the customer’s own site.')
  })

  it('the placement card and the onboarding pack card for the same line do not block each other', async () => {
    const near = await line({ state: 'DRAFT', startDate: day('2026-11-25'), endDate: day('2027-05-31') })
    await runCm()
    expect(await placementCards(w.firm.id, near.id)).toHaveLength(1)
    const pack = await packCards(w.firm.id, near.id)
    expect(pack).toHaveLength(1)
    expect(pack[0].ownerPersonId).toBe(w.hr.id)
    expect((pack[0].proofLinks as any[])[0]).toEqual({ recordType: 'SellContract', recordId: near.id })
    w.near = near
  })

  it('the same line gets no second placement card while one is open, or after one was decided on the same words', async () => {
    const [c] = await placementCards(w.firm.id, w.fresh.id)
    as(w.cm.primaryEmail)
    const r = await say(w.cm.primaryEmail, c.id)
    expect(r.status, JSON.stringify(r.body)).toBeLessThan(300)
    await runCm()
    expect(await placementCards(w.firm.id, w.fresh.id)).toHaveLength(1)
  })

  it('the agent changes nothing on the line when it opens the placement card, and the ledger says so', async () => {
    const row = await prisma.sellContract.findUniqueOrThrow({ where: { id: w.chained.id } })
    expect([row.state, row.billRate, row.startDate.toISOString().slice(0, 10)]).toEqual(['DRAFT', 12_500, '2026-12-14'])
    const [act] = await ledger(w.firm.id, 'PLACEMENT_RECORD_ASSEMBLED').then((r) => r.filter((x) => x.recordId === w.chained.id))
    expect(act.summary).toMatch(/Nothing was changed/)
    expect(act.agentKey).toBe(CONTRACTS_CHECKLIST_AGENT)
  })

  it('a line already in progress or ended gets neither card', async () => {
    const running = await line({ state: 'IN_PROGRESS' })
    const over = await line({ state: 'ENDED', startDate: day('2026-01-05'), endDate: day('2026-11-20') })
    await runCm()
    for (const l of [running, over]) {
      expect(await placementCards(w.firm.id, l.id)).toHaveLength(0)
      expect(await packCards(w.firm.id, l.id)).toHaveLength(0)
    }
  })

  it('with the switch Off no placement card and no pack card are opened', async () => {
    await switchOn(w.firm.id, CONTRACTS_CHECKLIST_AGENT, 'OFF')
    const off = await line({ state: 'DRAFT', startDate: day('2026-11-26') })
    await runCm()
    expect(await placementCards(w.firm.id, off.id)).toHaveLength(0)
    expect(await packCards(w.firm.id, off.id)).toHaveLength(0)
    await switchOn(w.firm.id, CONTRACTS_CHECKLIST_AGENT, 'ON')
  })

  it('a placement starting within five days with papers missing names them and asks to get them on file, not to chase them', async () => {
    const [c] = await packCards(w.firm.id, w.near.id)
    expect(c.question).toMatch(/still missing: .*\. Get them on file before day one\.$/)
    expect(c.question).not.toMatch(/Chase/)
  })

  it('a placement starting in more than five days opens no pack card', async () => {
    expect(await packCards(w.firm.id, w.fresh.id)).toHaveLength(0)
  })

  it('HR’s yes on the pack card does not start the person, and Activate still refuses without the I-9', async () => {
    const [c] = await packCards(w.firm.id, w.near.id)
    as(w.hr.primaryEmail)
    const r = await say(w.hr.primaryEmail, c.id)
    expect(r.status, JSON.stringify(r.body)).toBeLessThan(300)
    as(w.cm.primaryEmail)
    const a = await json(await activateRoute.POST(req('POST', `/api/contracts/${w.near.id}/activate`, { action: 'activate' }), p(w.near.id)))
    expect(a.status).toBeGreaterThanOrEqual(400)
    expect((await prisma.sellContract.findUniqueOrThrow({ where: { id: w.near.id } })).state).toBe('DRAFT')
  })

  it('a placement starting within five days with every paper on file opens one card to HR that names each paper', async () => {
    const who = await person('Complete Person')
    const done = await prisma.sellContract.create({ data: { companyId: w.firm.id, clientCompanyId: w.client.id, personId: who.id, billRate: 12_500, startDate: day('2026-11-26'), endDate: day('2027-05-31'), engagementId: w.engagement.id, state: 'DRAFT' } as any })
    const preview = (await import('@/app/api/compliance/clearance/ask')).previewFor
    const before = await preview(done.id, MON)
    expect(before?.preview.blocking.length, 'the papers the start needs').toBeGreaterThan(0)
    // Every paper the start rule asks for is put on file by the person's record.
    for (const item of [...before!.preview.blocking, ...before!.preview.chasing]) {
      await prisma.verification.create({ data: { personId: who.id, type: (item.key === 'I9' ? 'I9_EVERIFY' : item.key) as any, status: 'CLEAR', provider: 'Test', issuedAt: day('2026-01-02'), uploadedById: w.hr.id, verifiedById: w.hr.id, verifiedAt: day('2026-01-02'),
        // Decision 207: experience is verified years, not a paper alone.
        ...(item.key === 'EXPERIENCE' ? { verifiedYears: 7 } : {}) } })
    }
    const after = await preview(done.id, MON)
    expect([...after!.preview.blocking, ...after!.preview.chasing].map((i) => i.label), 'nothing left to ask for').toEqual([])
    await runCm(); await runCm()
    const c = await packCards(w.firm.id, done.id)
    expect(c).toHaveLength(1)
    expect(c[0].ownerPersonId).toBe(w.hr.id)
    expect(c[0].question).toMatch(/ on file, and they start at C36 Client .* in 3 days\. Confirm ready\?$/)
    for (const label of after!.preview.items.filter((i) => i.required).map((i) => i.label)) expect(c[0].proof).toContain(label)
    expect((c[0].proofLinks as any[])[0]).toEqual({ recordType: 'OnboardingPack', recordId: done.id })
  })

  it('the placement card goes to the Account Manager when no Contract Manager has a working seat, and to the Owner when neither does', async () => {
    const small = await prisma.company.create({ data: { name: `C36 Small ${tag}`, slug: `c36-small-${tag}`, kind: 'VENDOR' } })
    const am = await person('Alma Accounts')
    const own = await person('Olga Owner')
    await seat(small.id, own, (await prisma.role.create({ data: { companyId: small.id, name: 'Owner', permissions: ['*'] } })).id)
    await switchOn(small.id, CONTRACTS_CHECKLIST_AGENT, 'ON')
    const mk = async (n: string) => prisma.sellContract.create({ data: { companyId: small.id, clientCompanyId: w.client.id, personId: (await person(n)).id, billRate: 9_000, startDate: day('2026-12-21'), engagementId: w.engagement.id, state: 'DRAFT' } as any })
    const first = await mk('Small One')
    await runs(CONTRACTS_CHECKLIST_AGENT, registerContractsChecklist, small.id)
    expect((await placementCards(small.id, first.id))[0].ownerPersonId).toBe(own.id)
    await seat(small.id, am, (await prisma.role.create({ data: { companyId: small.id, name: 'Account Manager', permissions: ['assignments.read'] } })).id)
    const second = await mk('Small Two')
    await runs(CONTRACTS_CHECKLIST_AGENT, registerContractsChecklist, small.id)
    expect((await placementCards(small.id, second.id))[0].ownerPersonId).toBe(am.id)
  })
})
