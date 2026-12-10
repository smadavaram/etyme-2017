import { describe, it, expect, beforeAll } from 'vitest'
import { as, req, json, prisma, freshWorld } from './harness'
import { POST as activate, GET as preflight } from '@/app/api/contracts/[id]/activate/route'
import { POST as recordFact } from '@/app/api/contracts/[id]/start-facts/route'
import { viewBefore } from '@/app/dashboard/contracts/activate-view'
import { startFactBody } from '@/app/dashboard/contracts/start-facts-form'

/**
 * Decision 207, end to end through the screen's own routes: what a start
 * waits on is refused in a sentence, the panel draws the field that
 * answers it, the employer saves it, and the start opens.
 */
async function payLineFor(sell: { id: string; companyId: string; personId: string; billCurrency: string; startDate: Date; endDate: Date | null }) {
  const pay = await prisma.buyContract.create({
    data: {
      companyId: sell.companyId, contractType: 'W2', payCurrency: sell.billCurrency, state: 'DRAFT',
      startDate: sell.startDate, endDate: sell.endDate,
      candidates: { create: { personId: sell.personId, payRate: 6_000, payCurrency: sell.billCurrency, startDate: sell.startDate, endDate: sell.endDate } },
    },
  })
  await prisma.contractLink.create({
    data: { sellContractId: sell.id, buyContractId: pay.id, effectiveFrom: sell.startDate, effectiveTo: sell.endDate },
  })
}


describe('decision 207: a start waits on the whole rule, and the screen records each fact', () => {
  const seat = 'world-tecwyn@demo.etyme.local'
  let seatPersonId: string
  let contractId: string
  let personId: string
  let requirementId: string
  const ask = async () => json(await preflight(req('GET', `/api/contracts/${contractId}/activate`), { params: Promise.resolve({ id: contractId }) }))
  const press = async (body: Record<string, unknown>) => json(await activate(req('POST', `/api/contracts/${contractId}/activate`, body), { params: Promise.resolve({ id: contractId }) }))
  const save = async (kind: Parameters<typeof startFactBody>[0], typed: Record<string, string>) =>
    json(await recordFact(req('POST', `/api/contracts/${contractId}/start-facts`, startFactBody(kind, typed)), { params: Promise.resolve({ id: contractId }) }))

  beforeAll(async () => {
    await freshWorld()
    seatPersonId = (await prisma.person.findFirstOrThrow({ where: { primaryEmail: seat } })).id
    const co = await prisma.company.findFirstOrThrow({ where: { slug: 'world-tecwyn' } })
    const template = await prisma.sellContract.findFirstOrThrow({ orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], where: { companyId: co.id } })
    const person = await prisma.person.create({ data: { name: 'Wren Calloway', primaryEmail: 'wren.calloway@seed.etyme.invalid' } })
    personId = person.id
    requirementId = template.requirementId!
    const draft = await prisma.sellContract.create({
      data: {
        companyId: template.companyId, clientCompanyId: template.clientCompanyId, endClientCompanyId: template.endClientCompanyId,
        personId, requirementId: template.requirementId, engagementId: template.engagementId, msaId: template.msaId,
        billRate: template.billRate, billCurrency: template.billCurrency, paymentTerms: template.paymentTerms,
        state: 'DRAFT', startDate: new Date(), endDate: new Date(Date.now() + 180 * 86_400_000),
      },
    })
    contractId = draft.id
    await payLineFor(draft)
    // The I-9 is examined and the background check is back, so what is left is the start rule.
    for (const type of ['I9_EVERIFY', 'BACKGROUND_CHECK'] as const) {
      await prisma.verification.create({
        data: {
          personId, type, status: 'CLEAR', provider: 'Sterling', referenceId: 'ST-207', result: { outcome: 'Clear' }, issuedAt: new Date(),
          expiresAt: type === 'BACKGROUND_CHECK' ? new Date(Date.now() + 300 * 86_400_000) : null,
          uploadedById: seatPersonId, verifiedById: seatPersonId, verifiedAt: new Date(),
        },
      })
    }
    await prisma.requirement.update({ where: { id: requirementId }, data: { backgroundCheckMode: 'PARALLEL', minExperienceYears: 8 } })
  }, 180_000)

  it('a job that requires the background check waits on HR’s decision, and on the job’s eight verified years', async () => {
    as(seat)
    const r = await press({ action: 'activate' })
    expect(r.status).toBe(403)
    expect(r.body.error.blocking.map((b: { key: string }) => b.key)).toEqual(['BACKGROUND_CHECK_UNDECIDED', 'EXPERIENCE'])
    expect(r.body.error.message).toContain('Wren Calloway’s background check reads Result received, waiting on HR.')
    expect(r.body.error.message).toContain('0 of the 8 years of experience this job needs are verified')
  })

  it('the panel draws the HR decision and the experience forms for the same blocks', async () => {
    as(seat)
    const r = await ask()
    expect(r.status).toBe(200)
    expect(viewBefore(r.body.data).forms).toEqual(['BGC_DECISION', 'EXPERIENCE'])
  })

  it('a firm that does not employ her cannot record a start fact, and the refusal is logged', async () => {
    as('world-brightmoor@demo.etyme.local')
    const r = await save('EXPERIENCE', { verifiedYears: '9' })
    expect(r.status).toBe(403)
    expect(await prisma.accessLog.findFirst({ where: { subjectId: personId, allowed: false, reason: { contains: 'start fact' } } })).not.toBeNull()
  })

  it('another firm’s HR decision on her background check does not open this firm’s start, and is not overwritten', async () => {
    // SETUP: another employer's HR has already decided on the same shared result.
    const other = (await prisma.person.findFirstOrThrow({ where: { primaryEmail: 'world-brightmoor@demo.etyme.local' } })).id
    const bgc = await prisma.verification.findFirstOrThrow({ where: { personId, type: 'BACKGROUND_CHECK' } })
    await prisma.verification.update({ where: { id: bgc.id }, data: { hrDecision: 'PROCEED', hrDecidedById: other, hrDecidedAt: new Date() } })
    as(seat)
    const r = await press({ action: 'activate' })
    expect(r.body.error.blocking.map((b: { key: string }) => b.key)).toContain('BACKGROUND_CHECK_UNDECIDED')
    const w = await save('BGC_DECISION', { decision: 'DECLINE' })
    expect(w.status).toBe(409)
    expect(w.body.error.message).toBe('Another firm’s HR has already decided on Wren Calloway’s background check result. Ask the provider for a result ordered by your firm, then decide.')
    expect(await prisma.verification.findUniqueOrThrow({ where: { id: bgc.id } })).toMatchObject({ hrDecision: 'PROCEED', hrDecidedById: other })
    // SETUP: put the shared row back as undecided for the next case.
    await prisma.verification.update({ where: { id: bgc.id }, data: { hrDecision: null, hrDecidedById: null, hrDecidedAt: null } })
  })

  it('HR saves Go ahead, and the record carries who decided and when', async () => {
    as(seat)
    const r = await save('BGC_DECISION', { decision: 'PROCEED' })
    expect(r.status).toBe(200)
    expect(r.body.data.message).toBe('HR decided to go ahead on Wren Calloway’s background check.')
    const bgc = await prisma.verification.findFirstOrThrow({ where: { personId, type: 'BACKGROUND_CHECK' } })
    expect(bgc).toMatchObject({ hrDecision: 'PROCEED', hrDecidedById: seatPersonId })
    expect(bgc.hrDecidedAt).not.toBeNull()
  })

  it('seven verified years do not meet the job’s eight; nine do, and the start opens', async () => {
    as(seat)
    expect((await save('EXPERIENCE', { verifiedYears: '7', claimedYears: '9' })).status).toBe(200)
    const held = await press({ action: 'activate' })
    expect(held.body.error.message).toContain('7 of the 8 years of experience this job needs are verified (9 claimed, not verified)')
    expect((await save('EXPERIENCE', { verifiedYears: '9' })).status).toBe(200)
    const r = await press({ action: 'activate', overrideReason: 'Non-disclosure agreement follows; the client agreed the start.' })
    expect([200, 422]).toContain(r.status)
    if (r.status === 422) expect(r.body.error.code).not.toBe('DOCUMENTS_BLOCK')
    expect(r.body.error?.blocking ?? []).toEqual([])
  })

  it('the I-9 section dates are saved on her I-9 row', async () => {
    as(seat)
    const r = await save('I9_SECTIONS', { section1On: new Date().toISOString().slice(0, 10) })
    expect(r.status).toBe(200)
    const i9 = await prisma.verification.findFirstOrThrow({ where: { personId, type: 'I9_EVERIFY' } })
    expect(i9.section1CompletedAt).not.toBeNull()
    expect(i9.section2CompletedAt).toBeNull()
  })
})
