import { describe, it, expect, beforeAll } from 'vitest'
import { as, req, json, prisma, freshWorld } from './harness'
import { verifiedExperience } from './start-rule-fixture'
import { POST as activate } from '@/app/api/contracts/[id]/activate/route'
import { GET as programDesk } from '@/app/api/program/route'
import { POST as submitCandidates } from '@/app/api/submissions/route'
import { GET as complianceView } from '@/app/api/compliance/route'

/**
 * The same certificate, read at the button and at the preview of it.
 *
 * `Verification` has carried `validFrom` since 2026-09-16 and two of the
 * demand side's queries went on selecting only `expiresAt`, so the floor
 * read as undefined and the clearance fell back to the day the policy was
 * printed. A certificate printed today for cover beginning in October
 * passed as held at activation — the moment somebody starts work — and
 * the client's "starting soon" preview said the same, wrongly, a week
 * earlier.
 *
 * Every branch of that arithmetic was already under test and every one
 * passed, because a column that is never selected is invisible to a unit
 * test. Only a run against the database catches it, which is why this
 * story is here.
 */

const DAY = 86_400_000
const at = (n: number) => new Date(Date.now() + n * DAY)

const ctx: Record<string, any> = {}

/** Replace a company's general liability cover with the given policies. */
async function coverIs(companyId: string, policies: { validFrom: Date; expiresAt: Date }[]) {
  await prisma.verification.deleteMany({ where: { companyId, type: 'INSURANCE_GL' } })
  for (const p of policies) {
    await prisma.verification.create({
      data: {
        companyId,
        type: 'INSURANCE_GL',
        status: 'CLEAR',
        // The broker printed it today. When the cover runs is its own fact.
        issuedAt: new Date(),
        validFrom: p.validFrom,
        expiresAt: p.expiresAt,
        verifiedAt: new Date(),
        uploadedById: ctx.uploaderId,
      },
    })
  }
}

async function previewRow() {
  as(ctx.clientEmail)
  const res = await json(await programDesk(req('GET', '/api/program')))
  expect(res.status, JSON.stringify(res.body)).toBe(200)
  const row = res.body.data.startingSoon.find((s: any) => s.contractId === ctx.contractId)
  expect(row, 'the contract about to start is not on the client’s desk at all').toBeTruthy()
  return row
}

async function pressActivate(body: Record<string, unknown> = { action: 'activate' }) {
  as(ctx.supplierEmail)
  return json(
    await activate(req('POST', `/api/contracts/${ctx.contractId}/activate`, body), {
      params: Promise.resolve({ id: ctx.contractId }),
    })
  )
}

describe('cover that has not begun refuses a start, and the preview of it says the same', () => {
  beforeAll(async () => {
    await freshWorld()

    ctx.supplierEmail = 'world-tecwyn@demo.etyme.local'
    const supplierSeat = await prisma.person.findFirstOrThrow({
      where: { primaryEmail: ctx.supplierEmail },
    })
    ctx.uploaderId = supplierSeat.id

    const supplier = await prisma.company.findFirstOrThrow({ where: { slug: 'world-tecwyn' } })
    ctx.supplierId = supplier.id
    const template = await prisma.sellContract.findFirstOrThrow({ orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      where: { companyId: supplier.id, state: 'IN_PROGRESS' },
    })
    ctx.clientId = template.endClientCompanyId ?? template.clientCompanyId

    // Somebody at the client, to read the desk as.
    const clientSeat = await prisma.context.findFirstOrThrow({ orderBy: { id: 'asc' },
      where: {
        companyId: ctx.clientId,
        revokedAt: null,
        person: { primaryEmail: { endsWith: '@demo.etyme.local' } },
      },
      select: { person: { select: { primaryEmail: true } } },
    })
    ctx.clientEmail = clientSeat.person.primaryEmail

    // A person whose own paperwork is complete, so the supplier's cover is
    // the only question either desk can be answering.
    const person = await prisma.person.create({
      data: { name: 'Nora Standing', primaryEmail: 'nora.standing@seed.etyme.invalid' },
    })
    for (const type of ['I9_EVERIFY', 'BACKGROUND_CHECK'] as const) {
      await prisma.verification.create({
        data: {
          personId: person.id,
          type,
          status: 'CLEAR',
          provider: 'Sterling',
          issuedAt: new Date(),
          validFrom: at(-30),
          expiresAt: type === 'BACKGROUND_CHECK' ? at(300) : null,
          uploadedById: ctx.uploaderId,
          verifiedById: ctx.uploaderId,
          verifiedAt: new Date(),
        },
      })
    }
    await verifiedExperience(person.id, ctx.uploaderId)

    // The preview shows the five starting soonest, so this one is first.
    const soonest = await prisma.sellContract.findFirst({
      where: { state: { not: 'IN_PROGRESS' } },
      orderBy: { endDate: 'asc' },
      select: { endDate: true },
    })
    const endsBeforeAnyOther = new Date(
      Math.min(soonest?.endDate?.getTime() ?? Date.now() + 90 * DAY, Date.now() + 90 * DAY) - DAY
    )

    const draft = await prisma.sellContract.create({
      data: {
        companyId: template.companyId,
        clientCompanyId: template.clientCompanyId,
        endClientCompanyId: template.endClientCompanyId,
        personId: person.id,
        requirementId: template.requirementId,
        engagementId: template.engagementId,
        msaId: template.msaId,
        billRate: template.billRate,
        billCurrency: template.billCurrency,
        paymentTerms: template.paymentTerms,
        state: 'DRAFT',
        startDate: new Date(),
        endDate: endsBeforeAnyOther,
      },
    })
    ctx.contractId = draft.id
    // The person's own terms on record — a W2 pay line the firm's desk
    // wrote at a stated rate — so what answers is the cover and not the
    // terms gate activation asks first (`termsGate`, 2026-10-06). A sell
    // line with no pay line under it is a placement whose terms nobody
    // stated.
    const pay = await prisma.buyContract.create({
      data: {
        companyId: template.companyId, contractType: 'W2', payCurrency: template.billCurrency, state: 'DRAFT',
        startDate: draft.startDate, endDate: draft.endDate,
        candidates: { create: { personId: person.id, payRate: 6_000, payCurrency: template.billCurrency, startDate: draft.startDate, endDate: draft.endDate } },
      },
    })
    await prisma.contractLink.create({
      data: { sellContractId: draft.id, buyContractId: pay.id, effectiveFrom: draft.startDate, effectiveTo: draft.endDate },
    })

    // One policy, printed today, covering from three weeks out.
    await coverIs(ctx.supplierId, [{ validFrom: at(21), expiresAt: at(386) }])
  }, 240_000)

  it('a supplier whose only insurance cover begins in three weeks cannot start anybody today', async () => {
    const r = await pressActivate()
    expect(r.status, JSON.stringify(r.body)).toBe(403)
    expect(r.body.error.code).toBe('DOCUMENTS_BLOCK')
    expect(r.body.error.cover).toBe('BLOCK')
    expect(r.body.error.message).toContain('does not start until')
    const still = await prisma.sellContract.findUniqueOrThrow({ where: { id: ctx.contractId } })
    expect(still.state).toBe('DRAFT')
  })

  it('and a reason does not unlock it, because cover that has not begun is the same exposure as cover that lapsed', async () => {
    const r = await pressActivate({ action: 'activate', overrideReason: 'they start Monday regardless' })
    expect(r.status).toBe(403)
    expect(r.body.error.code).toBe('DOCUMENTS_BLOCK')
  })

  it('the refusal asks for the policy start to be brought forward, never for a policy that has not started to be renewed', async () => {
    const r = await pressActivate()
    expect(r.body.error.fix).toContain('nobody starts before the cover does')
    // A broker cannot reissue a policy that simply has not begun, so
    // "renew it" and "back in date" are instructions nobody can follow.
    expect(r.body.error.fix).not.toContain('back in date')
    expect(r.body.error.message).not.toContain('back in date')
  })

  it('the client’s starting-soon preview refuses in exactly the words activation uses, under the name each desk may read', async () => {
    const row = await previewRow()
    const pressed = await pressActivate()
    expect(row.paperwork.outcome).toBe('BLOCK')

    // The verdict is the same verdict and the sentence is the same
    // sentence. What differs is the name of the firm inside it, and only
    // because this client buys this person through a prime: it has no
    // contract with the firm that employs her and its own agreement does
    // not require that firm to be named, so its copy says who she comes
    // through instead (`lib/chain-names`, ratified 2026-09-17). The
    // supplier pressing the button is reading its own company.
    //
    // Standing is never what is withheld. A preview that disagreed with
    // the decision it previews would still be worse than no preview; a
    // preview that agrees with it and names a firm the reader is not
    // entitled to is the prime's supplier list, given away on a
    // compliance row.
    expect(row.vendor.nameWithheld).toBe(true)
    expect(row.vendor.suppliedThrough).toBeTruthy()
    expect(row.paperwork.says).toBe(
      pressed.body.error.message.split('Tecwyn').join(row.vendor.phrase)
    )
    expect(row.paperwork.says).not.toContain('Tecwyn')
    expect(row.paperwork.says).toContain('supplied through')

    // The remedy is the same remedy. The one word that differs is which
    // company the certificate should name as holder, because each desk
    // names the counterparty it is talking to: the supplier is told to
    // name the customer it bills, the end client is told to name itself.
    expect(row.paperwork.fix).toContain('nobody starts before the cover does')
    expect(pressed.body.error.fix).toContain('nobody starts before the cover does')
  })

  it('and the preview still refuses when it looks a week ahead to the day the person is due to start', async () => {
    await prisma.sellContract.update({
      where: { id: ctx.contractId },
      data: { startDate: at(7) },
    })
    const row = await previewRow()
    expect(row.daysUntil).toBeGreaterThan(0)
    expect(row.paperwork.outcome).toBe('BLOCK')
    expect(row.paperwork.says).toContain('does not start until')
  })

  it('a supplier that filed next year’s certificate early is not blocked by its own diligence', async () => {
    // This year's policy, running out in three weeks, and next year's
    // filed the day the broker issued it. The one covering today is the
    // one that counts — picking the longest-running would report a gap
    // that does not exist.
    await coverIs(ctx.supplierId, [
      { validFrom: at(-340), expiresAt: at(60) },
      { validFrom: at(60), expiresAt: at(425) },
    ])
    const row = await previewRow()
    expect(row.paperwork.outcome).not.toBe('BLOCK')
    expect(row.paperwork.says).not.toContain('does not start until')
  })

  it('and the start the preview cleared is the start that goes through', async () => {
    // Cleared of the block; the NDA the worker owes on the line that
    // employs her still warns (since 2026-10-21), so the reason is given.
    const r = await pressActivate({ action: 'activate', overrideReason: 'The NDA is with Nora to sign; the start goes ahead and it is chased.' })
    expect(r.status, JSON.stringify(r.body)).toBe(200)
    const live = await prisma.sellContract.findUniqueOrThrow({ where: { id: ctx.contractId } })
    expect(live.state).toBe('IN_PROGRESS')
  })
})

/**
 * The same certificate of good standing, read at the submit button and on
 * the compliance page.
 *
 * `COVER_THAT_STOPS_WORK` has named the certificate of good standing
 * beside general liability and workers' comp since 2026-09-21 — a firm
 * whose registration the state has suspended may not lawfully contract
 * there. Every reader that selected rows whose key begins INSURANCE_ went
 * on reading past it, and `POST /api/submissions` was one of them. So the
 * client's compliance officer read "Nobody can be submitted through
 * Tecwyn" and Tecwyn's recruiter pressed submit and was let through,
 * about the same firm on the same day.
 */
describe('the submit button and the compliance page agree about a firm\u2019s standing', () => {
  const ctx2: Record<string, any> = {}

  beforeAll(async () => {
    // Cover is current by now — the tests above end with a policy that
    // began ten days ago — so good standing is the only thing either desk
    // can be answering about.
    await prisma.verification.deleteMany({ where: { companyId: ctx.supplierId, type: 'GOOD_STANDING' } })
    await prisma.verification.create({
      data: {
        companyId: ctx.supplierId,
        type: 'GOOD_STANDING',
        status: 'CLEAR',
        issuedAt: at(-400),
        validFrom: at(-400),
        // Filed last year, run out last month. The state no longer says
        // this firm may trade.
        expiresAt: at(-35),
        uploadedById: ctx.uploaderId,
        verifiedById: ctx.uploaderId,
        verifiedAt: at(-400),
      },
    })

    const person = await prisma.person.findFirstOrThrow({
      where: { primaryEmail: 'nora.standing@seed.etyme.invalid' },
      select: { id: true },
    })
    ctx2.personId = person.id

    const role = await prisma.requirement.findFirstOrThrow({
      where: { companyId: ctx.clientId, status: 'OPEN', approvalState: { not: 'PENDING_APPROVAL' } },
      select: { id: true },
    })
    ctx2.requirementId = role.id
    // Invited, so the refusal cannot be "you were not shown this role".
    await prisma.requirementInvitation.upsert({
      where: { requirementId_toCompanyId: { requirementId: role.id, toCompanyId: ctx.supplierId } },
      create: {
        requirement: { connect: { id: role.id } },
        toCompany: { connect: { id: ctx.supplierId } },
        fromCompany: { connect: { id: ctx.clientId } },
        status: 'SENT',
        expiresAt: at(14),
      },
      update: {},
    })
  }, 120_000)

  it('a supplier whose good standing has lapsed is refused at the submit button in the same words the compliance page uses', async () => {
    as(ctx.clientEmail)
    const page = await json(await complianceView(req('GET', '/api/compliance')))
    expect(page.status, JSON.stringify(page.body)).toBe(200)
    // This supplier sits below the client's own supplier, so record 119
    // (2026-11-25) withholds its id: find its row by the masked name and
    // assert the id is null. Its standing still shows, which is the point.
    const row = page.body.data.verifications.companies.find(
      (c: any) => c.nameWithheld === true && c.suppliedThrough === 'Computer Systems Inc' && c.cover?.outcome === 'BLOCK'
    )
    expect(row, 'the supplier is not on the compliance page at all').toBeTruthy()
    expect(row.companyId, 'no id of a firm below its supplier reaches the client').toBeNull()
    expect(row.cover.outcome).toBe('BLOCK')
    expect(row.cover.says).toMatch(/good standing/i)

    as(ctx.supplierEmail)
    const pressed = await json(
      await submitCandidates(
        req('POST', '/api/submissions', {
          requirementId: ctx2.requirementId,
          personIds: [ctx2.personId],
          rate: 9000,
          fromCompanyId: ctx.supplierId,
        })
      )
    )
    expect(pressed.status, JSON.stringify(pressed.body)).toBe(409)
    expect(pressed.body.error.code).toBe('COVER_LAPSED')
    expect(pressed.body.error.message).toMatch(/good standing/i)

    // The same sentence, not a second one written for the button. The one
    // difference is the name, and it is the right difference: Tecwyn is
    // a sub-vendor, so the client reads "the firm supplied through
    // Computer Systems Inc" and Tecwyn reads its own name on its own
    // refusal. `lib/chain-names` holds at both doors.
    const firmIn = (line: string) => line.slice(0, line.indexOf(':'))
    const masked = firmIn(row.cover.says)
    const own = firmIn(pressed.body.error.message)
    expect(own).toBe('Tecwyn')
    expect(masked).not.toContain('Tecwyn')
    expect(pressed.body.error.message.split(own).join(masked)).toBe(row.cover.says)
  }, 60_000)

  it('and the moment the certificate is back in date, the same submission is not refused for standing', async () => {
    await prisma.verification.updateMany({
      where: { companyId: ctx.supplierId, type: 'GOOD_STANDING' },
      data: { validFrom: at(-30), expiresAt: at(335) },
    })
    as(ctx.supplierEmail)
    const pressed = await json(
      await submitCandidates(
        req('POST', '/api/submissions', {
          requirementId: ctx2.requirementId,
          personIds: [ctx2.personId],
          rate: 9000,
          fromCompanyId: ctx.supplierId,
        })
      )
    )
    // Whatever else this person's paperwork says, the firm's standing is
    // no longer the reason.
    expect(pressed.body?.error?.code).not.toBe('COVER_LAPSED')
  }, 60_000)

  it('a firm nobody ever asked for a certificate of good standing is not refused for not having one', async () => {
    // The control that fires on a hundred percent of rows teaches
    // everybody to route around it. A document a firm has never been
    // asked to file is not a lapse.
    await prisma.verification.deleteMany({ where: { companyId: ctx.supplierId, type: 'GOOD_STANDING' } })
    as(ctx.supplierEmail)
    const pressed = await json(
      await submitCandidates(
        req('POST', '/api/submissions', {
          requirementId: ctx2.requirementId,
          personIds: [ctx2.personId],
          rate: 9000,
          fromCompanyId: ctx.supplierId,
        })
      )
    )
    expect(pressed.body?.error?.code).not.toBe('COVER_LAPSED')
  }, 60_000)
})
