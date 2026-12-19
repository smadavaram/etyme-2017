import { describe, it, expect, beforeAll } from 'vitest'
import { readFileSync } from 'node:fs'
import { verifiedExperience } from './start-rule-fixture'
import { join } from 'node:path'
import { as, req, json, prisma, freshWorld, herYes } from './harness'
import { day } from '@/lib/seed-days'

import { POST as raiseRequisition } from '@/app/api/requisitions/route'
import { POST as decideRequisition } from '@/app/api/requisitions/[id]/approve/route'
import { POST as distribute } from '@/app/api/requisitions/[id]/distribute/route'
import { POST as submitCandidates } from '@/app/api/submissions/route'
import { POST as award } from '@/app/api/submissions/[id]/award/route'
import { agreeTerms, UNDER_WAY } from './hire-terms-walk'
import { POST as activate } from '@/app/api/contracts/[id]/activate/route'
import { GET as placement } from '@/app/api/placements/[id]/route'
import { POST as fileTimesheet } from '@/app/api/timesheets/route'
import { POST as sendTimesheet } from '@/app/api/timesheets/[id]/submit/route'
import { POST as approveTimesheet } from '@/app/api/timesheets/[id]/approve/route'
import { POST as generateInvoice } from '@/app/api/invoices/generate/route'
import { POST as submitInvoice } from '@/app/api/invoices/[id]/submit/route'
import { POST as pay } from '@/app/api/invoices/[id]/payments/route'
import { GET as tenure } from '@/app/api/tenure/route'
import { GET as alumni } from '@/app/api/alumni/route'
import { GET as compliance } from '@/app/api/compliance/route'
import { GET as programDesk } from '@/app/api/program/route'

/**
 * A client's month, from its own desks.
 *
 * Northbend Athletic buys contract labour from three suppliers and pays for this
 * product. The people who use it are not "Northbend Athletic": they are a hiring
 * manager who needs somebody, a program office that decides which
 * suppliers see the role, a VP who signs for the money, a clerk who pays
 * what matched, and an officer who answers for tenure and paperwork.
 * Each of them has exactly the rights their job needs, and this walks
 * the ten stations of one hire from whichever desk owns each — and
 * checks, at each, who is refused.
 */

const D = '@demo.etyme.local'
const NORTHBEND = {
  office: `world-northbend${D}`,
  programme: `world-northbend-programme${D}`,
  hiring: `world-northbend-hiring${D}`,
  hr: `world-northbend-hr${D}`,
  procurement: `world-northbend-procurement${D}`,
  vp: `world-northbend-vp${D}`,
  ap: `world-northbend-ap${D}`,
  compliance: `world-northbend-compliance${D}`,
}
const PINNACLE = `world-pinnacle${D}`
const BRIGHTMOOR = `world-brightmoor${D}`
const WORKER = 'tariq.al.amin@seed.etyme.invalid'

const call = async (fn: (r: any, ctx: any) => Promise<Response>, method: string, url: string, id: string, body?: unknown) =>
  json(await fn(req(method, url, body), { params: Promise.resolve({ id }) }))

const co: Record<string, string> = {}
const it_: Record<string, any> = {}

describe('a client program, seeded', () => {
  beforeAll(async () => {
    await freshWorld()
    for (const slug of ['world-northbend', 'world-pinnacle', 'world-brightmoor', 'world-cavanaugh', 'world-talvern']) {
      co[slug] = (await prisma.company.findUniqueOrThrow({ where: { slug } })).id
    }
    // Somebody on Pinnacle's bench, who can sign in and file their own hours.
    const tariq = await prisma.person.create({ data: { name: 'Tariq Al-Amin', primaryEmail: WORKER } })
    it_.worker = tariq.id
    const profile = await prisma.consultantProfile.create({
      data: { personId: tariq.id, skills: ['Sustainability reporting', 'Power BI'], location: 'Portland, OR', visibility: 'VERIFIED', workAuth: 'USC' },
    })
    await prisma.benchListing.create({
      data: { consultantId: profile.id, companyId: co['world-pinnacle'], tier: 'RETAINED', state: 'GRANTED', invitedAt: day(-30), respondedAt: day(-29), grantedAt: day(-29) },
    })
    await prisma.context.create({
      data: { personId: tariq.id, companyId: co['world-pinnacle'], type: 'CONSULTANT', side: 'SELL', grantReason: 'On the bench' },
    })
  }, 240_000)

  it('every desk exists, with the role its job needs and no more', async () => {
    const desks = await prisma.context.findMany({
      where: { companyId: co['world-northbend'], person: { primaryEmail: { in: Object.values(NORTHBEND) } } },
      select: { person: { select: { primaryEmail: true } }, role: { select: { name: true, permissions: true } } },
    })
    const roleOf = (email: string) => desks.find((d) => d.person.primaryEmail === email)?.role
    expect(roleOf(NORTHBEND.hiring)?.name).toBe('Hiring Manager')
    expect(roleOf(NORTHBEND.ap)?.name).toBe('AP Clerk')
    expect(roleOf(NORTHBEND.compliance)?.name).toBe('Compliance Officer')
    expect(roleOf(NORTHBEND.programme)?.name).toBe('Program Manager')
    // The clerk pays and does not hire; the manager hires and does not pay.
    expect(roleOf(NORTHBEND.ap)?.permissions).toContain('payments.record')
    expect(roleOf(NORTHBEND.ap)?.permissions).not.toContain('requirements.write')
    expect(roleOf(NORTHBEND.hiring)?.permissions).toContain('timesheets.approve')
    expect(roleOf(NORTHBEND.hiring)?.permissions).not.toContain('payments.record')
  })
})

describe('1 · the hiring manager posts a requirement', () => {
  it('a role inside plan and under every line opens itself — nobody has to approve it', async () => {
    const cc = await prisma.costCenter.findFirstOrThrow({ where: { companyId: co['world-northbend'], code: { startsWith: 'APPS-' } } })
    as(NORTHBEND.hiring)
    const r = await json(await raiseRequisition(req('POST', '/api/requisitions', {
      title: 'Sustainability data analyst', skills: ['Sustainability reporting', 'Power BI'],
      location: 'Beaverton, OR', billMin: 3200, billMax: 4000, months: 12, headcount: 1, hoursPerWeek: 40,
      costCenterId: cc.id, neededBy: day(14).toISOString(),
    })))
    expect(r.body?.error, JSON.stringify(r.body)).toBeUndefined()
    expect(r.body.data.requisition.approvalState).toBe('AUTO_APPROVED')
    expect(r.body.data.requisition.status).toBe('OPEN')
    it_.requisition = r.body.data.requisition.id
  })

  it('a role over the plan and over the line waits on HR\'s read of the role, then the money — and the manager who raised it cannot wave it through', async () => {
    const routed = await prisma.requirement.findFirstOrThrow({
      // Northbend holds two roles waiting: this one, over the plan, and one HR
      // already read that waits on the VP alone. "The first row" picked
      // either at random, so the role is named by what it waits on.
      where: { companyId: co['world-northbend'], approvalState: 'PENDING_APPROVAL', approvals: { some: { stage: 'ROLE', outcome: 'PENDING' } } },
      include: { approvals: true },
    })
    // Three stages on the row: HR asked, Procurement cleared by rule, the money at the end.
    expect(routed.approvals.find(a => a.stage === 'ROLE')?.outcome).toBe('PENDING')
    expect(routed.approvals.find(a => a.stage === 'SOURCING')?.outcome).toBe('AUTO_CLEARED')
    expect(routed.approvals.filter(a => a.stage === 'FINAL').every(a => a.outcome === 'PENDING')).toBe(true)

    as(NORTHBEND.hiring)
    const mine = await call(decideRequisition, 'POST', `/api/requisitions/${routed.id}/approve`, routed.id, { action: 'approve' })
    expect(mine.status).toBe(403)

    // The VP is not asked before HR has read the role.
    as(NORTHBEND.vp)
    const early = await call(decideRequisition, 'POST', `/api/requisitions/${routed.id}/approve`, routed.id, { action: 'approve' })
    expect(early.status).toBe(403)

    as(NORTHBEND.hr)
    const hr = await call(decideRequisition, 'POST', `/api/requisitions/${routed.id}/approve`, routed.id, { action: 'approve', reason: 'A real role, and the plan will be amended.' })
    expect(hr.body?.error, JSON.stringify(hr.body)).toBeUndefined()
    expect((await prisma.requirement.findUniqueOrThrow({ where: { id: routed.id } })).status).not.toBe('OPEN')

    // Then the money: everyone at the final rank, in either order.
    const finals = routed.approvals.filter(a => a.stage === 'FINAL' && a.approverId)
    const vpPerson = await prisma.person.findUniqueOrThrow({ where: { primaryEmail: NORTHBEND.vp }, select: { id: true } })
    for (const a of finals) {
      const who = a.approverId === vpPerson.id ? NORTHBEND.vp : (await prisma.person.findUniqueOrThrow({ where: { id: a.approverId! }, select: { primaryEmail: true } })).primaryEmail
      as(who)
      const r = await call(decideRequisition, 'POST', `/api/requisitions/${routed.id}/approve`, routed.id, { action: 'approve' })
      expect(r.body?.error, JSON.stringify(r.body)).toBeUndefined()
    }
    const after = await prisma.requirement.findUniqueOrThrow({ where: { id: routed.id } })
    expect(after.status).toBe('OPEN')
  })

  it('the release can only go to the suppliers Procurement cleared', async () => {
    // Procurement's yes named Pinnacle alone; the office tries Brightmoor as well.
    await prisma.requirement.update({ where: { id: it_.requisition }, data: { clearedSupplierIds: [co['world-pinnacle']] } })
    as(NORTHBEND.programme)
    const r = await call(distribute, 'POST', `/api/requisitions/${it_.requisition}/distribute`, it_.requisition, {
      vendors: [{ companyId: co['world-pinnacle'], payMin: 3200, payMax: 3800 }, { companyId: co['world-brightmoor'], payMin: 3200, payMax: 3800 }],
    })
    expect(r.status).toBe(403)
    expect(r.body.error.code).toBe('NOT_CLEARED')
    expect(r.body.error.message).toContain('Brightmoor Staffing was not among the suppliers Procurement cleared')
    // Back to "every approved supplier", so the rest of the walk stands.
    await prisma.requirement.update({ where: { id: it_.requisition }, data: { clearedSupplierIds: [] } })
  })
})

describe('2 · the program office sends it to suppliers, and a supplier answers', () => {
  it('the hiring manager cannot choose which suppliers see it — that is the program office\'s control', async () => {
    as(NORTHBEND.hiring)
    const r = await call(distribute, 'POST', `/api/requisitions/${it_.requisition}/distribute`, it_.requisition, {
      vendors: [{ companyId: co['world-pinnacle'], payMin: 3200, payMax: 3800 }],
    })
    expect(r.status).toBe(403)
    expect(r.body.error.message).toMatch(/program manager/)
  })

  it('the program office sends it to Pinnacle with a band Pinnacle alone can see', async () => {
    as(NORTHBEND.programme)
    const r = await call(distribute, 'POST', `/api/requisitions/${it_.requisition}/distribute`, it_.requisition, {
      vendors: [{ companyId: co['world-pinnacle'], payMin: 3200, payMax: 3800 }],
    })
    expect(r.body?.error, JSON.stringify(r.body)).toBeUndefined()
    expect(r.body.data.summary.sent).toBe(1)
    // The band goes on the invitation and comes back to nobody. Asserted
    // against the numbers rather than against the whole body as a string:
    // a cuid is base36 and one in a few hundred contains "3800", so the
    // substring form failed on a Tuesday for a reason nobody could read.
    for (const n of [3200, 3800]) {
      for (const row of r.body.data.results) expect(Object.values(row)).not.toContain(n)
      expect(JSON.stringify(r.body.data.summary)).not.toContain(String(n))
    }
    expect(JSON.stringify(r.body).replace(/"[A-Za-z0-9_-]{20,}"/g, '""')).not.toContain('3800')
  })

  it('Pinnacle puts Tariq forward', async () => {
    as(PINNACLE)
    await herYes({ personIds: [it_.worker], fromCompanyId: co['world-pinnacle'], requirementId: it_.requisition })
    const r = await json(await submitCandidates(req('POST', '/api/submissions', {
      requirementId: it_.requisition, personIds: [it_.worker], rate: 3800, fromCompanyId: co['world-pinnacle'],
    })))
    expect(r.body?.error, JSON.stringify(r.body)).toBeUndefined()
    const created = r.body.data.results.filter((x: any) => x.status === 'created')
    expect(created, JSON.stringify(r.body.data.results)).toHaveLength(1)
    it_.submission = created[0].submissionId ?? (await prisma.submission.findFirstOrThrow({ where: { requirementId: it_.requisition, personId: it_.worker } })).id
  })
})

describe('3 · the hiring manager awards, and both contracts exist with their due dates', () => {
  it('a supplier cannot award its own candidate', async () => {
    as(PINNACLE)
    const r = await call(award, 'POST', `/api/submissions/${it_.submission}/award`, it_.submission, { rate: 3800 })
    expect(r.status).toBe(403)
  })

  it('the award writes the sell contract and its cycles, and Tariq’s own pay line waits for his terms', async () => {
    as(NORTHBEND.hiring)
    const r = await call(award, 'POST', `/api/submissions/${it_.submission}/award`, it_.submission, {
      rate: 3800, startDate: day(-7).toISOString().slice(0, 10), endDate: day(173).toISOString().slice(0, 10),
      ...UNDER_WAY,
    })
    expect(r.body?.error, JSON.stringify(r.body)).toBeUndefined()
    it_.contract = r.body.data.contractId
    const sell = await prisma.sellContract.findUniqueOrThrow({ where: { id: it_.contract }, include: { buyLinks: true } })
    expect(sell.state).toBe('DRAFT')
    expect(sell.clientCompanyId).toBe(co['world-northbend'])
    expect(sell.buyLinks).toHaveLength(0)
    it_.engagement = sell.engagementId
    // The thing the award path never did: a placement made by awarding
    // had no hours due, no pay day and no invoice date.
    expect(await prisma.cycle.count({ where: { sellContractId: sell.id } })).toBeGreaterThan(0)
  })

  it('Pinnacle states Tariq’s terms and he agrees them, and the buy contract, the link and the pay dates exist', async () => {
    await agreeTerms({ submissionId: it_.submission, firmEmail: PINNACLE, personEmail: WORKER, payRate: 3000 })
    const sell = await prisma.sellContract.findUniqueOrThrow({ where: { id: it_.contract }, include: { buyLinks: true } })
    expect(sell.buyLinks).toHaveLength(1)
    expect(await prisma.cycle.count({ where: { buyContractId: sell.buyLinks[0].buyContractId } })).toBeGreaterThan(0)
  })
})

describe('4 · nobody starts without paperwork', () => {
  it('the hiring manager can see on the thread why Tariq cannot start, before anybody presses activate', async () => {
    as(NORTHBEND.hiring)
    const r = await call(placement, 'GET', `/api/placements/${it_.contract}`, it_.contract)
    expect(r.status, JSON.stringify(r.body)).toBe(200)
    expect(r.body.data.checklist.outcome).toBe('BLOCK')
    expect(r.body.data.checklist.says).toMatch(/cannot start without/)
    // What the supplier pays Tariq is the supplier's business.
    expect(r.body.data.timeline.pay).toEqual([])
  })

  it('a firm that is not a party to the contract cannot touch it, and is told so in words', async () => {
    as(BRIGHTMOOR)
    const r = await call(activate, 'POST', `/api/contracts/${it_.contract}/activate`, it_.contract, { action: 'activate' })
    expect(r.status).toBe(403)
    expect(r.body.error.code).toBe('NOT_A_PARTY')
    expect(r.body.error.message).toMatch(/not a party/)
    // A stranger is told only that it is not a party, never who is on the
    // line (record 119, 2026-11-25; this replaced naming each firm).
    expect(r.body.error.message).not.toMatch(/Only .+ can change it/)
  })

  it('the AP clerk is a party and still cannot start somebody — that is not the clerk\'s job', async () => {
    as(NORTHBEND.ap)
    const r = await call(activate, 'POST', `/api/contracts/${it_.contract}/activate`, it_.contract, { action: 'activate' })
    expect(r.status).toBe(403)
    // The refusal names the roles this firm has seated that do this, never the permission key.
    expect(r.body.error.message).toMatch(/^Starting a placement is for .*Program Manager.* here\. Ask /)
    expect(r.body.error.message).not.toMatch(/assignments\.write|\b[a-z]+\.(read|write)\b/)
  })

  it('with no I-9 on file the supplier is refused, whatever reason it gives', async () => {
    as(PINNACLE)
    const r = await call(activate, 'POST', `/api/contracts/${it_.contract}/activate`, it_.contract, { action: 'activate', overrideReason: 'starts Monday' })
    expect(r.status).toBe(403)
    expect(r.body.error.code).toBe('DOCUMENTS_BLOCK')
  })

  it('with an I-9 and no background check it warns, and proceeds with a reason that travels with the record', async () => {
    const seat = await prisma.person.findUniqueOrThrow({ where: { primaryEmail: PINNACLE } })
    await prisma.verification.create({
      data: {
        personId: it_.worker, type: 'I9_EVERIFY', status: 'CLEAR', provider: 'E-Verify', issuedAt: day(-1),
        uploadedById: seat.id, verifiedById: seat.id, verifiedAt: day(-1), result: { outcome: 'CLEAR' },
      },
    })
    await verifiedExperience(it_.worker, seat.id)
    as(PINNACLE)
    const warned = await call(activate, 'POST', `/api/contracts/${it_.contract}/activate`, it_.contract, { action: 'activate' })
    expect(warned.status).toBe(422)
    expect(warned.body.error.code).toBe('DOCUMENTS_WARN')

    const r = await call(activate, 'POST', `/api/contracts/${it_.contract}/activate`, it_.contract, {
      action: 'activate', overrideReason: 'Background check ordered from Sterling, reference ST-90210; Northbend Athletic waived it for the first fortnight in writing.',
    })
    expect(r.body?.error, JSON.stringify(r.body)).toBeUndefined()
    const live = await prisma.sellContract.findUniqueOrThrow({ where: { id: it_.contract } })
    expect(live.state).toBe('IN_PROGRESS')
    const log = await prisma.automationLog.findFirstOrThrow({
      where: { action: 'CONTRACT_ACTIVATED', payload: { path: ['contractId'], equals: it_.contract } },
    })
    const payload = log.payload as { documentsOverride?: string; by?: { side?: string } }
    expect(payload.documentsOverride).toMatch(/Sterling/)
    expect(payload.by?.side).toBe('SUPPLIER')
  })
})

describe('5 · Tariq files a week; the hiring manager signs it', () => {
  const WEEK = { periodStart: day(-7).toISOString().slice(0, 10), periodEnd: day(-3).toISOString().slice(0, 10) }
  const days: Record<string, number> = {}
  for (let i = 0; i < 5; i++) days[day(-7 + i).toISOString().slice(0, 10)] = 8

  it('the AP clerk cannot enter hours for him', async () => {
    as(NORTHBEND.ap)
    const r = await json(await fileTimesheet(req('POST', '/api/timesheets', { sellContractId: it_.contract, ...WEEK, days })))
    expect(r.status).toBe(403)
  })

  it('Tariq enters his own week and sends it', async () => {
    as(WORKER)
    const r = await json(await fileTimesheet(req('POST', '/api/timesheets', { sellContractId: it_.contract, ...WEEK, days })))
    expect(r.body?.error, JSON.stringify(r.body)).toBeUndefined()
    it_.timesheet = r.body.data.timesheet.id
    expect(r.body.data.timesheet.totalHours).toBe(40)
    const sent = await call(sendTimesheet, 'POST', `/api/timesheets/${it_.timesheet}/submit`, it_.timesheet, {})
    expect(sent.body?.error, JSON.stringify(sent.body)).toBeUndefined()
  })

  it('nobody signs their own hours, and the clerk cannot sign anybody\'s', async () => {
    as(WORKER)
    const own = await call(approveTimesheet, 'POST', `/api/timesheets/${it_.timesheet}/approve`, it_.timesheet, {})
    expect(own.status).toBe(403)
    as(NORTHBEND.ap)
    const clerk = await call(approveTimesheet, 'POST', `/api/timesheets/${it_.timesheet}/approve`, it_.timesheet, {})
    expect(clerk.status).toBe(403)
  })

  it('the hiring manager approves the work; the supplier accepts what it will pay; only then is the week approved', async () => {
    as(NORTHBEND.hiring)
    const r = await call(approveTimesheet, 'POST', `/api/timesheets/${it_.timesheet}/approve`, it_.timesheet, {})
    expect(r.body?.error, JSON.stringify(r.body)).toBeUndefined()
    const half = await prisma.timesheet.findUniqueOrThrow({ where: { id: it_.timesheet } })
    expect(half.clientApprovedAt).not.toBeNull()
    expect(half.status).toBe('SUBMITTED')

    as(PINNACLE)
    const e = await call(approveTimesheet, 'POST', `/api/timesheets/${it_.timesheet}/approve`, it_.timesheet, { as: 'EMPLOYER' })
    expect(e.body?.error, JSON.stringify(e.body)).toBeUndefined()
    const done = await prisma.timesheet.findUniqueOrThrow({ where: { id: it_.timesheet } })
    expect(done.status).toBe('APPROVED')
  })
})

describe('6 · Pinnacle invoices; Northbend Athletic pays what matched', () => {
  it('Pinnacle raises the invoice from the signed week — 40 hours at $38', async () => {
    as(PINNACLE)
    const r = await json(await generateInvoice(req('POST', '/api/invoices/generate', { engagementId: it_.engagement })))
    expect(r.body?.error, JSON.stringify(r.body)).toBeUndefined()
    it_.invoice = r.body.data.invoice.id
    expect(r.body.data.invoice.total).toBe(1520)
  })

  it('Brightmoor cannot raise an invoice on Pinnacle\'s engagement', async () => {
    as(BRIGHTMOOR)
    const r = await json(await generateInvoice(req('POST', '/api/invoices/generate', { engagementId: it_.engagement })))
    expect(r.status).toBe(403)
    expect(r.body.error.code).toBe('NOT_THE_SUPPLIER')
  })

  it('the clerk cannot pay an invoice the supplier has not submitted through the match', async () => {
    as(NORTHBEND.ap)
    const r = await call(pay, 'POST', `/api/invoices/${it_.invoice}/payments`, it_.invoice, { amount: 1520, method: 'ACH' })
    expect(r.status).toBe(409)
    expect(r.body.error.code).toBe('NOT_SUBMITTED')
  })

  it('Pinnacle submits it; the invoice matches the hours', async () => {
    as(PINNACLE)
    const r = await call(submitInvoice, 'POST', `/api/invoices/${it_.invoice}/submit`, it_.invoice, {})
    expect(r.body?.error, JSON.stringify(r.body)).toBeUndefined()
    expect(r.body.data.invoice.status).toBe('SUBMITTED')
  })

  it('a firm that is not on the invoice cannot pay it, and is not told it exists', async () => {
    as(BRIGHTMOOR)
    const r = await call(pay, 'POST', `/api/invoices/${it_.invoice}/payments`, it_.invoice, { amount: 1520, method: 'ACH' })
    expect(r.status).toBe(404)
  })

  it('the compliance officer cannot pay it either — reading is not paying', async () => {
    as(NORTHBEND.compliance)
    const r = await call(pay, 'POST', `/api/invoices/${it_.invoice}/payments`, it_.invoice, { amount: 1520, method: 'ACH' })
    expect(r.status).toBe(403)
  })

  it('the AP clerk pays it, and the payment says who paid whom', async () => {
    as(NORTHBEND.ap)
    const r = await call(pay, 'POST', `/api/invoices/${it_.invoice}/payments`, it_.invoice, { amount: 1520, method: 'ACH', reference: 'NORTHBEND-AP-0917' })
    expect(r.body?.error, JSON.stringify(r.body)).toBeUndefined()
    expect(r.body.data.invoice.status).toBe('PAID')
    const p = await prisma.payment.findFirstOrThrow({ where: { invoiceId: it_.invoice } })
    expect(p.payerCompanyId).toBe(co['world-northbend'])
    expect(p.receivedByCompanyId).toBe(co['world-pinnacle'])
  })
})

describe('7 · tenure is the person\'s, across every supplier', () => {
  it('Lucía has fourteen months at Northbend Athletic — thirteen through Brightmoor, one through Pinnacle — and Pinnacle knows only the one', async () => {
    as(NORTHBEND.compliance)
    const r = await json(await tenure(req('GET', '/api/tenure')))
    expect(r.body?.error, JSON.stringify(r.body)).toBeUndefined()
    const lucia = r.body.data.people.find((p: any) => p.name === 'Lucía Fernández')
    expect(lucia, 'Lucía is on the ledger').toBeTruthy()
    expect(lucia.firms.parts.slice().sort()).toEqual(['Brightmoor Staffing', 'Pinnacle Resourcing'])
    expect(lucia.cumulativeMonths).toBe(14)
    // About 121 days from the limit: outside Northbend's widest warning (90 days by default),
    // the one window the page, Ask Etyme and the nightly warnings read (2026-11-09).
    expect(lucia.status).toBe('OK')
  })

  it('the Tenure page names the same people near the time limit as the nightly warnings Ask Etyme reads', async () => {
    as(NORTHBEND.compliance)
    const r = await json(await tenure(req('GET', '/api/tenure')))
    const near = r.body.data.people.filter((p: any) => p.status === 'WARNING').map((p: any) => p.name).sort()
    expect(near).toContain('Tobias Lindqvist')
    expect(near).not.toContain('Lucía Fernández')
  })

  it('Kwame is over the cap and inside the break — the ledger shows the date he is eligible', async () => {
    as(NORTHBEND.compliance)
    const r = await json(await tenure(req('GET', '/api/tenure')))
    const kwame = r.body.data.people.find((p: any) => p.name === 'Kwame Mensah')
    expect(kwame.status).toBe('IN_BREAK')
    // He left fifty days ago and his last day was a day on site, so the
    // ninety-day break runs from the day after: forty-one days from now.
    expect(kwame.eligibleDate).toBe(day(41).toISOString().slice(0, 10))
  })

  it('at Talvern Medical, Anders is twenty-three months on site across two suppliers against a cap of eighteen', async () => {
    as(`world-talvern-compliance${D}`)
    const r = await json(await tenure(req('GET', '/api/tenure')))
    const anders = r.body.data.people.find((p: any) => p.name === 'Anders Lund')
    expect(anders.cumulativeMonths).toBe(23)
    expect(anders.status).toBe('BREAK_REQUIRED')
    expect(anders.firms.parts).toHaveLength(2)
  })

  it('a person supplied through a prime and a bench vendor is counted once, not once per rung', async () => {
    as(NORTHBEND.compliance)
    const r = await json(await tenure(req('GET', '/api/tenure')))
    // Helena Marsh: Northbend Athletic ← Computer Systems ← Tecwyn, 200 days. Two
    // contracts, one person, one stretch.
    const helena = r.body.data.people.find((p: any) => p.name === 'Helena Marsh')
    expect(helena.contractCount).toBe(2)
    // 200 days is six whole months. It read seven while half a month
    // rounded up; months served are whole months (2026-09-29).
    expect(helena.cumulativeMonths).toBe(6)
  })

  it('a person bought through a chain shows the firm the client pays once, with the count of firms below it and never their names', async () => {
    as(NORTHBEND.compliance)
    const r = await json(await tenure(req('GET', '/api/tenure')))
    const helena = r.body.data.people.find((p: any) => p.name === 'Helena Marsh')

    // It read "Computer Systems Inc, Supplied through Computer Systems
    // Inc" — the prime Northbend pays and the sub below it, whose
    // withheld name names the prime, joined with a comma. One firm,
    // apparently entered twice.
    expect(helena.firms.parts).toHaveLength(1)
    expect(helena.firms.parts[0]).toMatch(/Computer Systems/)
    expect(helena.firms.parts[0]).toContain('and one firm below them')
    expect(helena.firms.withheld).toBe(1)
    expect(helena.firms.says).not.toMatch(/Computer Systems[^()]*,\s*Supplied through Computer Systems/)
    expect(JSON.stringify(helena)).not.toContain('Tecwyn')
  })

  it('the cross-vendor chip means two firms the client pays, not two rungs of one chain', async () => {
    as(NORTHBEND.compliance)
    const r = await json(await tenure(req('GET', '/api/tenure')))
    const helena = r.body.data.people.find((p: any) => p.name === 'Helena Marsh')
    const lucia = r.body.data.people.find((p: any) => p.name === 'Lucía Fernández')

    // The page shows the chip when `parts.length > 1`. Helena is two
    // rungs of one chain and Northbend pays one firm for her, so no
    // chip; Lucía is two suppliers both billing Northbend, so a chip.
    expect(helena.firms.parts.length, 'one firm the client pays').toBe(1)
    expect(lucia.firms.parts.length, 'two firms the client pays').toBe(2)

    const page = readFileSync(join(process.cwd(), 'src/app/dashboard/tenure/page.tsx'), 'utf8')
    expect(page, 'the chip is keyed off the firms, not the rungs').toContain('row.firms.parts.length > 1')
    expect(page).not.toContain('row.vendors.length > 1')
  })

  it('an alumnus bought through a chain shows the firm the client pays once, with the count of firms below it and never their names', async () => {
    as(NORTHBEND.hiring)
    const r = await json(await alumni(req('GET', '/api/alumni')))
    expect(r.body?.error, JSON.stringify(r.body)).toBeUndefined()
    const helena = r.body.data.alumni.find((a: any) => a.name === 'Helena Marsh')
    expect(helena, 'Helena worked here, so she is on the alumni list').toBeTruthy()

    // Northbend Athletic ← Computer Systems ← Tecwyn. The list named
    // the firm it pays and, beside it, the withheld firm below — whose
    // name IS the prime's — so the row read "Computer Systems Inc,
    // Supplied through Computer Systems Inc": one firm, apparently
    // entered twice.
    expect(helena.firms.parts, 'one firm named, not the same one twice').toHaveLength(1)
    expect(helena.firms.parts[0]).toMatch(/Computer Systems/)
    expect(helena.firms.parts[0], 'the count is said out loud').toContain('and one firm below them')
    expect(helena.firms.withheld).toBe(1)
    expect(helena.firms.says).not.toMatch(/Computer Systems[^()]*,\s*Supplied through Computer Systems/)
    expect(JSON.stringify(helena), 'the firm below the rung Northbend pays is never named').not.toContain('Tecwyn')

    // And no list of rungs beside it for the next screen to comma-join.
    expect(helena.vendors, 'the raw per-rung array is gone').toBeUndefined()

    const page = readFileSync(join(process.cwd(), 'src/app/dashboard/alumni/page.tsx'), 'utf8')
    expect(page, 'the page reads the folded firms').toContain("row.firms.parts.join(', ')")
    expect(page).not.toContain('row.vendors.length > 1')
  })

  it('asking somebody back is a date inside the break, and a button after it', async () => {
    as(NORTHBEND.hiring)
    const r = await json(await alumni(req('GET', '/api/alumni')))
    const kwame = r.body.data.alumni.find((a: any) => a.name === 'Kwame Mensah')
    expect(kwame.canReengage).toBe(false)
    // He left fifty days ago and his last day was a day on site, so the
    // ninety-day break runs from the day after: forty-one days from now.
    expect(kwame.eligibleDate).toBe(day(41).toISOString().slice(0, 10))

    as(`world-cavanaugh-hiring${D}`)
    const c = await json(await alumni(req('GET', '/api/alumni')))
    const nadia = c.body.data.alumni.find((a: any) => a.name === 'Nadia Pavlenko')
    expect(nadia.canReengage).toBe(true)
  })

  it('the compliance officer sees which supplier\'s cover is about to run out', async () => {
    as(NORTHBEND.compliance)
    const r = await json(await compliance(req('GET', '/api/compliance')))
    expect(r.body?.error, JSON.stringify(r.body)).toBeUndefined()
    const brightmoor = r.body.data.verifications.companies.find((c: any) => c.name === 'Brightmoor Staffing')
    expect(brightmoor, 'Brightmoor is on the compliance view').toBeTruthy()
    expect(brightmoor.cover.outcome).toBe('WARN')
  })

  it('every one of those reads left a trail', async () => {
    const officer = await prisma.person.findUniqueOrThrow({ where: { primaryEmail: NORTHBEND.compliance } })
    const n = await prisma.accessLog.count({ where: { actorPersonId: officer.id, action: 'TENURE_VIEW' } })
    expect(n).toBeGreaterThan(0)
  })
})

/**
 * The paperwork verdict a week early, read against the client's own order.
 *
 * The dashboard has shown somebody starting soon and whether the
 * paperwork lets them since 2026-09-13, and it ran the default packet for
 * the role. So a client whose own purchase order asked for something the
 * packet never heard of — a hot floor induction, or the master service
 * agreement nobody ever signed — read "nothing stops the start" until the
 * day of the start.
 */
describe('the week-early verdict reads the client\u2019s own order', () => {
  const CAVANAUGH_PM = 'world-cavanaugh-programme@demo.etyme.local'

  it('the week-early paperwork verdict on the dashboard reads what the client\u2019s own order asked for', async () => {
    // Cavanaugh Glassworks sent Wrenfield Technical one purchase order
    // for one season and nobody papered an agreement. Elsa Thornquist is
    // already on site in the seeded world, so the line is read a week
    // before a start here and put back exactly as it was.
    const line = await prisma.sellContract.findFirstOrThrow({
      where: { clientCompany: { slug: 'world-cavanaugh' }, company: { slug: 'world-wrenfield' } },
      select: { id: true, state: true, startDate: true, workOrder: { select: { number: true, msaId: true } } },
    })
    expect(line.workOrder?.msaId, 'the order with no agreement behind it').toBeNull()

    await prisma.sellContract.update({
      where: { id: line.id },
      data: { state: 'VERIFIED', startDate: new Date(Date.now() + 8 * 86_400_000) },
    })
    try {
      as(CAVANAUGH_PM)
      const r = await json(await programDesk(req('GET', '/api/program')))
      expect(r.body?.error, JSON.stringify(r.body)).toBeUndefined()
      const soon = r.body.data.startingSoon.find((s: any) => s.person.name === 'Elsa Thornquist')
      expect(soon, 'Elsa reads as starting soon').toBeTruthy()

      // Both items the order asked for, each naming the order that asked.
      //
      // The number is read off the record rather than written in here.
      // It used to be pinned as `PO-WORLD-CAVANAUGH-0001`, which is a demo
      // slug printed on a supplier's own compliance page as a commercial
      // document number — a counterparty reads that as its own purchase
      // order, so the seed now mints it in the shape the product writes
      // (`PO-<year>-<5>`). Pinning the new literal would only move the
      // problem: the suffix is derived per world, so the assertion has
      // to ask the order what it is called.
      const ordered = line.workOrder?.number
      expect(ordered, 'the order carries a number').toMatch(/^PO-\d{4}-/)
      expect(soon.paperwork.says).toContain(`Master service agreement is required by Cavanaugh Glassworks\u2019s order ${ordered}`)
      expect(soon.paperwork.says).toContain(`Hot floor induction is required by Cavanaugh Glassworks\u2019s order ${ordered}`)
      // A site induction nobody has is the law of the plant, not a
      // preference, so it stops the start; the unsigned agreement is a
      // commercial fact and is said rather than enforced.
      expect(soon.paperwork.outcome).toBe('BLOCK')
      expect(soon.paperwork.fix).toContain('hot floor induction')
    } finally {
      await prisma.sellContract.update({
        where: { id: line.id },
        data: { state: line.state, startDate: line.startDate },
      })
    }
  })
})

describe('jobs of one title, sent one after another (handoffs on the generated world, 2026-10-22)', () => {
  it('a supplier told of two jobs of one title in one minute reads one notice that tells them apart by place', async () => {
    const cc = await prisma.costCenter.findFirstOrThrow({ where: { companyId: co['world-northbend'], code: { startsWith: 'APPS-' } } })
    const ids: string[] = []
    for (const location of ['Tualatin, OR', 'Beaverton, OR']) {
      as(NORTHBEND.hiring)
      const r = await json(await raiseRequisition(req('POST', '/api/requisitions', {
        title: 'Retail analytics engineer', skills: ['Retail analytics', 'Forecasting'],
        location, billMin: 3200, billMax: 4000, months: 6, headcount: 1, hoursPerWeek: 40,
        costCenterId: cc.id, neededBy: day(21).toISOString(),
      })))
      expect(r.body?.error, JSON.stringify(r.body)).toBeUndefined()
      ids.push(r.body.data.requisition.id)
    }
    for (const id of ids) {
      if ((await prisma.requirement.findUniqueOrThrow({ where: { id } })).status !== 'OPEN') {
        await prisma.requirement.update({ where: { id }, data: { status: 'OPEN', approvalState: 'AUTO_APPROVED' } })
      }
      as(NORTHBEND.programme)
      const r = await call(distribute, 'POST', `/api/requisitions/${id}/distribute`, id, {
        vendors: [{ companyId: co['world-brightmoor'], payMin: 3200, payMax: 3800 }],
      })
      expect(r.body?.error, JSON.stringify(r.body)).toBeUndefined()
    }
    const owner = await prisma.person.findUniqueOrThrow({ where: { primaryEmail: BRIGHTMOOR }, select: { id: true } })
    const notices = await prisma.notification.findMany({
      where: { personId: owner.id, title: { contains: 'Retail analytics engineer' } }, select: { title: true, body: true, data: true },
    })
    expect(notices, JSON.stringify(notices.map((n) => n.title))).toHaveLength(1)
    expect(notices[0].title).toBe('Northbend Athletic sent you two jobs: Retail analytics engineer in Tualatin, OR and Retail analytics engineer in Beaverton, OR')
    expect((notices[0].data as any).requirementIds).toEqual(ids)
  })
})
