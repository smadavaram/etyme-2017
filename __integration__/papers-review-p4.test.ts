import { describe, it, expect, beforeAll } from 'vitest'
import { as, req, json, prisma, freshWorld } from './harness'
import { POST as activate } from '@/app/api/contracts/[id]/activate/route'
import { POST as recordFact } from '@/app/api/contracts/[id]/start-facts/route'
import { verifiedExperience } from './start-rule-fixture'

/**
 * P4: the strongest-model review of the papers lane (P1 to P3), decisions
 * 207 and 209. Each case is a defect the review confirmed, failing first.
 */
describe('P4 review: the start gate, through the screen’s own routes', () => {
  const seat = 'world-tecwyn@demo.etyme.local'
  let seatPersonId: string
  let template: Awaited<ReturnType<typeof prisma.sellContract.findFirstOrThrow>>
  const today = () => new Date().toISOString().slice(0, 10)

  async function lineFor(personId: string) {
    const draft = await prisma.sellContract.create({
      data: {
        companyId: template.companyId, clientCompanyId: template.clientCompanyId, endClientCompanyId: template.endClientCompanyId,
        personId, requirementId: template.requirementId, engagementId: template.engagementId, msaId: template.msaId,
        billRate: template.billRate, billCurrency: template.billCurrency, paymentTerms: template.paymentTerms,
        state: 'DRAFT', startDate: new Date(), endDate: new Date(Date.now() + 180 * 86_400_000),
      },
    })
    const pay = await prisma.buyContract.create({
      data: {
        companyId: draft.companyId, contractType: 'W2', payCurrency: draft.billCurrency, state: 'DRAFT', startDate: draft.startDate, endDate: draft.endDate,
        candidates: { create: { personId, payRate: 6_000, payCurrency: draft.billCurrency, startDate: draft.startDate, endDate: draft.endDate } },
      },
    })
    await prisma.contractLink.create({ data: { sellContractId: draft.id, buyContractId: pay.id, effectiveFrom: draft.startDate, effectiveTo: draft.endDate } })
    return draft.id
  }
  const press = async (id: string, body: Record<string, unknown>) => json(await activate(req('POST', `/api/contracts/${id}/activate`, body), { params: Promise.resolve({ id }) }))
  const save = async (id: string, body: Record<string, unknown>) => json(await recordFact(req('POST', `/api/contracts/${id}/start-facts`, body), { params: Promise.resolve({ id }) }))
  const blockingKeys = (r: { body: { error?: { blocking?: { key: string }[] } } }) => (r.body.error?.blocking ?? []).map((b) => b.key)

  beforeAll(async () => {
    await freshWorld()
    seatPersonId = (await prisma.person.findFirstOrThrow({ where: { primaryEmail: seat } })).id
    const co = await prisma.company.findFirstOrThrow({ where: { slug: 'world-tecwyn' } })
    template = await prisma.sellContract.findFirstOrThrow({ orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], where: { companyId: co.id } })
  }, 180_000)

  it('Section 1 of the I-9 on file opens the start; Section 2 is not asked before the first day (207, federal rule)', async () => {
    const person = await prisma.person.create({ data: { name: 'Odile Farrow', primaryEmail: 'odile.farrow@seed.etyme.invalid' } })
    const id = await lineFor(person.id)
    await verifiedExperience(person.id, seatPersonId)
    as(seat)
    expect((await save(id, { kind: 'I9_SECTIONS', section1On: today() })).status).toBe(200)
    const r = await press(id, { action: 'activate', overrideReason: 'The client agreed the start; the remaining papers follow.' })
    expect(blockingKeys(r)).toEqual([])
    expect(r.status).toBe(200)
    expect((await prisma.sellContract.findUniqueOrThrow({ where: { id } })).state).toBe('IN_PROGRESS')
  })

  it('Section 1 typed beside an I-9 that was refused opens nothing: the refusal stands', async () => {
    const person = await prisma.person.create({ data: { name: 'Marit Sloane', primaryEmail: 'marit.sloane@seed.etyme.invalid' } })
    const id = await lineFor(person.id)
    await verifiedExperience(person.id, seatPersonId)
    await prisma.verification.create({ data: { personId: person.id, type: 'I9_EVERIFY', status: 'FAILED', issuedAt: new Date(), verifiedAt: new Date(), uploadedById: seatPersonId, verifiedById: seatPersonId } })
    as(seat)
    expect((await save(id, { kind: 'I9_SECTIONS', section1On: today() })).status).toBe(200)
    const r = await press(id, { action: 'activate', overrideReason: 'The client agreed the start; the remaining papers follow.' })
    expect(r.status).toBe(403)
    expect(blockingKeys(r)).toContain('I9_EVERIFY')
  })

  it('nobody records her own start facts: HR on her own line is refused, and nothing is written', async () => {
    const id = await lineFor(seatPersonId)
    as(seat)
    for (const body of [
      { kind: 'EXPERIENCE', verifiedYears: 20 },
      { kind: 'I9_SECTIONS', section1On: today(), section2On: today() },
    ]) {
      const r = await save(id, body)
      expect(r.status).toBe(403)
    }
    expect(await prisma.verification.count({ where: { personId: seatPersonId, type: 'EXPERIENCE', verifiedYears: 20 } })).toBe(0)
  })

  it('HR cannot decide on a background check that is ordered and not back', async () => {
    const person = await prisma.person.create({ data: { name: 'Ines Halloran', primaryEmail: 'ines.halloran@seed.etyme.invalid' } })
    const id = await lineFor(person.id)
    const bgc = await prisma.verification.create({ data: { personId: person.id, type: 'BACKGROUND_CHECK', status: 'IN_PROGRESS', provider: 'Sterling', referenceId: 'ST-P4', uploadedById: seatPersonId } })
    as(seat)
    const r = await save(id, { kind: 'BGC_DECISION', decision: 'PROCEED' })
    expect(r.status).toBe(409)
    expect(r.body.error.message).toBe('Ines Halloran’s background check result is not on file. Record the provider’s result first, then decide.')
    expect((await prisma.verification.findUniqueOrThrow({ where: { id: bgc.id } })).hrDecision).toBeNull()
  })

  it('HR cannot decide not to go ahead on an unfavorable report before the notices are given', async () => {
    const person = await prisma.person.create({ data: { name: 'Tobias Renn', primaryEmail: 'tobias.renn@seed.etyme.invalid' } })
    const id = await lineFor(person.id)
    const bgc = await prisma.verification.create({
      data: { personId: person.id, type: 'BACKGROUND_CHECK', status: 'FAILED', provider: 'Sterling', referenceId: 'ST-P4-2', result: { outcome: 'Did not clear' }, issuedAt: new Date(), verifiedAt: new Date(), uploadedById: seatPersonId },
    })
    as(seat)
    const r = await save(id, { kind: 'BGC_DECISION', decision: 'DECLINE' })
    expect(r.status).toBe(409)
    expect(r.body.error.code).toBe('NOTICES_FIRST')
    expect(r.body.error.message).toBe('Sterling did not clear Tobias Renn’s background check. Before HR decides not to go ahead, give Tobias Renn the pre-adverse action notice with a copy of the report, wait, then give the final notice. Record each on the placement’s papers, then decide.')
    expect((await prisma.verification.findUniqueOrThrow({ where: { id: bgc.id } })).hrDecision).toBeNull()
    // Once the final notice is on record, the decision is saved.
    await prisma.adverseAction.create({ data: { verificationId: bgc.id, companyId: template.companyId, sellContractId: id, step: 'PRE_NOTICE', sentAt: new Date(Date.now() - 10 * 86_400_000), byId: seatPersonId, reportCopySent: true } })
    await prisma.adverseAction.create({ data: { verificationId: bgc.id, companyId: template.companyId, sellContractId: id, step: 'FINAL', sentAt: new Date(), byId: seatPersonId, reason: 'The report stands after her answer.' } })
    expect((await save(id, { kind: 'BGC_DECISION', decision: 'DECLINE' })).status).toBe(200)
  })

  it('verified years corrected downward are the years read: 17 typed for 5 no longer opens a seven-year start', async () => {
    const person = await prisma.person.create({ data: { name: 'Bram Okafor', primaryEmail: 'bram.okafor@seed.etyme.invalid' } })
    const id = await lineFor(person.id)
    await prisma.verification.create({ data: { personId: person.id, type: 'I9_EVERIFY', status: 'CLEAR', issuedAt: new Date(), verifiedAt: new Date(), uploadedById: seatPersonId, verifiedById: seatPersonId } })
    as(seat)
    expect((await save(id, { kind: 'EXPERIENCE', verifiedYears: 17 })).status).toBe(200)
    expect((await save(id, { kind: 'EXPERIENCE', verifiedYears: 5 })).status).toBe(200)
    const r = await press(id, { action: 'activate' })
    expect(blockingKeys(r)).toContain('EXPERIENCE')
    expect(r.body.error.message).toContain('5 of the 7 years')
  })
})
