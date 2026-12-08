import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest'
import { randomBytes } from 'node:crypto'
import { encode } from 'next-auth/jwt'
import { as, req, json, prisma, freshWorld } from './harness'
import { SoftwarePasskey } from './software-passkey'

// The act is listed by Platform in second-check-words. This file walks the
// approval as it will run once listed; the sibling file walks the refusal
// while it is not.
vi.mock('@/lib/identity/second-check-words', async (orig) => {
  const real = await orig<typeof import('@/lib/identity/second-check-words')>()
  const CHECK_ACTS = { ...real.CHECK_ACTS, 'payment_run.approve': 'approve a payment run' }
  return { ...real, CHECK_ACTS, isCheckAct: (v: unknown) => typeof v === 'string' && Object.prototype.hasOwnProperty.call(CHECK_ACTS, v) }
})

import { GET as runsGet, PATCH as runs } from '@/app/api/ap/payment-runs/route'
import { GET as receiptsFile } from '@/app/api/ap/receipts-file/route'
import { POST as addFactor } from '@/app/api/settings/second-check/route'
import { POST as verify } from '@/app/api/settings/second-check/verify/route'
import { mayPayKeyedReceipt } from '@/lib/money/keyed-receipt'
import { PAYMENT_RUN_ACT, RUN_CHECK_SAYS } from '@/lib/money/payment-run-check'

/**
 * WBS M6, record 86: a payment run is approved by somebody other than who
 * assembled it, after a fresh second check for that run, spent once. On
 * the seeded world through the real routes, with a software passkey.
 */

const ORIGIN = 'http://localhost:3000'
const D = '@demo.etyme.local'
const PAYROLL = `world-brightmoor-payroll${D}`
const FINANCE = `world-brightmoor-finance${D}`
const s: Record<string, any> = {}
const device = new SoftwarePasskey()
let savedKey: string | undefined

async function signedIn(email: string) {
  const token = await encode({ token: { email, authAt: Date.now() - 60_000, sv: 0 }, secret: process.env.NEXTAUTH_SECRET! })
  return { cookie: `next-auth.session-token=${token}` }
}

async function proofFor(runId: string): Promise<string> {
  as(PAYROLL)
  const begun = await json(await verify(req('POST', '/api/settings/second-check/verify', { step: 'begin', act: PAYMENT_RUN_ACT, subjectId: runId })))
  expect(begun.status, JSON.stringify(begun.body)).toBe(200)
  const { options, ticket } = begun.body.data.passkey
  const checked = await json(await verify(req('POST', '/api/settings/second-check/verify', { step: 'check', act: PAYMENT_RUN_ACT, subjectId: runId, ticket, response: device.get(options, ORIGIN) })))
  expect(checked.status, JSON.stringify(checked.body)).toBe(200)
  return checked.body.data.proof
}

const draftRun = async () => (await prisma.paymentRun.create({
  data: {
    companyId: s.payer, currency: s.currency, status: 'DRAFT', scheduledFor: new Date(), totalCents: s.owed, createdById: s.finance,
    items: { create: [{ vendorBillId: s.bill, amountCents: s.owed }] },
  },
  select: { id: true },
})).id

const approve = (id: string, proof?: string) =>
  runs(req('PATCH', '/api/ap/payment-runs', { action: 'approve', id, ...(proof ? { proof } : {}) })).then(json)

beforeAll(async () => {
  await freshWorld()
  savedKey = process.env.ETYME_SECOND_CHECK_KEY
  process.env.ETYME_SECOND_CHECK_KEY = randomBytes(32).toString('base64')
  const payer = await prisma.company.findUniqueOrThrow({ where: { slug: 'world-brightmoor' }, select: { id: true } })
  s.payer = payer.id
  const open = await prisma.vendorBill.findMany({
    where: { companyId: payer.id, status: { in: ['RECEIVED', 'APPROVED'] }, paidCents: 0 },
    select: { id: true, currency: true, totalCents: true },
    orderBy: { createdAt: 'asc' },
  })
  for (const b of open) {
    if (!(await mayPayKeyedReceipt(b.id))?.ok) continue
    Object.assign(s, { bill: b.id, currency: b.currency, owed: b.totalCents })
    break
  }
  if (!s.bill) throw new Error('The seeded world holds no payable typed-in receipt at Brightmoor.')
  s.finance = (await prisma.person.findFirstOrThrow({ where: { primaryEmail: FINANCE }, select: { id: true } })).id
  s.payroll = (await prisma.person.findFirstOrThrow({ where: { primaryEmail: PAYROLL }, select: { id: true } })).id
  // Payroll's passkey, added on a fresh sign-in.
  as(PAYROLL)
  const headers = await signedIn(PAYROLL)
  const started = await json(await addFactor(req('POST', '/api/settings/second-check', { step: 'start', kind: 'PASSKEY' }, headers)))
  expect(started.status, JSON.stringify(started.body)).toBe(200)
  const done = await json(await addFactor(req('POST', '/api/settings/second-check', { step: 'finish', ticket: started.body.data.ticket, response: device.create(started.body.data.options, ORIGIN), label: 'Laptop' }, headers)))
  expect(done.status, JSON.stringify(done.body)).toBe(200)
}, 600_000)

afterAll(() => {
  if (savedKey === undefined) delete process.env.ETYME_SECOND_CHECK_KEY
  else process.env.ETYME_SECOND_CHECK_KEY = savedKey
})

describe('a payment run is approved by a second person after a fresh second check', () => {
  it('approving a run with no second check is refused, naming the act and the run, and the run stays a draft', async () => {
    const id = await draftRun()
    as(PAYROLL)
    const r = await approve(id)
    expect(r.status).toBe(403)
    expect(r.body.error).toMatchObject({ code: 'SECOND_CHECK', act: PAYMENT_RUN_ACT, subjectId: id, message: RUN_CHECK_SAYS.needed })
    expect((await prisma.paymentRun.findUniqueOrThrow({ where: { id } })).status).toBe('DRAFT')
  })

  it('the person who assembled a run cannot approve it, even before the check is asked', async () => {
    const id = await draftRun()
    as(FINANCE)
    const r = await approve(id)
    expect(r.status).toBe(422)
    expect(r.body.error.code).toBe('SEGREGATION')
    expect((await prisma.paymentRun.findUniqueOrThrow({ where: { id } })).status).toBe('DRAFT')
  })

  it('a second person approves after a fresh check, and the run keeps who, when and the check on the security log', async () => {
    const id = await draftRun()
    const proof = await proofFor(id)
    as(PAYROLL)
    const r = await approve(id, proof)
    expect(r.status, JSON.stringify(r.body)).toBe(200)
    const run = await prisma.paymentRun.findUniqueOrThrow({ where: { id } })
    expect(run).toMatchObject({ status: 'APPROVED', approvedById: s.payroll })
    expect(run.approvedAt).toBeInstanceOf(Date)
    const passed = await prisma.securityEvent.findUniqueOrThrow({ where: { id: run.secondCheckEventId! } })
    expect(passed).toMatchObject({ event: 'SECOND_CHECK_PASSED', actorPersonId: s.payroll, targetKind: PAYMENT_RUN_ACT, targetId: id })
    // The page reads it as checked, with nothing held.
    const page = await json(await runsGet(req('GET', `/api/ap/payment-runs?currency=${s.currency}`)))
    const row = page.body.data.runs.find((x: any) => x.id === id)
    expect(row).toMatchObject({ checked: true, held: null })
    await prisma.paymentRun.update({ where: { id }, data: { status: 'CANCELLED' } })
  })

  it('a check made for one run does not approve another', async () => {
    const a = await draftRun()
    const b = await draftRun()
    const proof = await proofFor(a)
    as(PAYROLL)
    const r = await approve(b, proof)
    expect(r.status).toBe(403)
    expect((await prisma.paymentRun.findUniqueOrThrow({ where: { id: b } })).status).toBe('DRAFT')
    await prisma.paymentRun.updateMany({ where: { id: { in: [a, b] } }, data: { status: 'CANCELLED' } })
  })

  it('a check is spent once: the same proof pressed twice approves nothing the second time', async () => {
    const id = await draftRun()
    const proof = await proofFor(id)
    as(PAYROLL)
    expect((await approve(id, proof)).status).toBe(200)
    await prisma.paymentRun.update({ where: { id }, data: { status: 'DRAFT', approvedById: null, approvedAt: null, secondCheckEventId: null } })
    const again = await approve(id, proof)
    expect(again.status).toBe(403)
    expect((await prisma.paymentRun.findUniqueOrThrow({ where: { id } })).status).toBe('DRAFT')
    await prisma.paymentRun.update({ where: { id }, data: { status: 'CANCELLED' } })
  })

  it('an approved run with no second check behind it is held: no file, no Mark it paid, no confirmation, and each refusal is kept', async () => {
    const run = await prisma.paymentRun.create({
      data: {
        companyId: s.payer, currency: s.currency, status: 'APPROVED', scheduledFor: new Date(), totalCents: s.owed,
        createdById: s.finance, approvedById: s.payroll,
        items: { create: [{ vendorBillId: s.bill, amountCents: s.owed }] },
      },
      select: { id: true },
    })
    as(PAYROLL)
    const file = await json(await runsGet(req('GET', `/api/ap/payment-runs?export=${run.id}`)))
    expect(file.status).toBe(422)
    expect(file.body.error.message).toBe(RUN_CHECK_SAYS.approvedBeforeRule)
    const lines = await json(await receiptsFile(req('GET', `/api/ap/receipts-file?run=${run.id}`)))
    expect(lines.status, 'the invoice lines file is money leaving too').toBe(422)
    expect(await prisma.billFeedMessage.count({ where: { runId: run.id } })).toBe(0)
    const today = new Date().toISOString().slice(0, 10)
    const paid = await json(await runs(req('PATCH', '/api/ap/payment-runs', { action: 'pay', id: run.id, reference: 'ACH-HELD', paidOn: today })))
    expect(paid.status).toBe(422)
    expect(paid.body.error.message).toBe(RUN_CHECK_SAYS.approvedBeforeRule)
    const confirmed = await json(await runs(req('PATCH', '/api/ap/payment-runs', { action: 'confirm', id: run.id, reference: 'ACH-HELD', paidOn: today })))
    expect(confirmed.status).toBe(422)
    expect((await prisma.vendorBill.findUniqueOrThrow({ where: { id: s.bill } })).paidCents).toBe(0)
    const kept = await prisma.automationLog.count({ where: { companyId: s.payer, action: 'PAYMENT_REFUSED', payload: { path: ['why'], equals: 'SECOND_CHECK' } } })
    expect(kept).toBeGreaterThanOrEqual(2)
    const page = await json(await runsGet(req('GET', `/api/ap/payment-runs?currency=${s.currency}`)))
    expect(page.body.data.runs.find((x: any) => x.id === run.id)).toMatchObject({ checked: false, held: RUN_CHECK_SAYS.approvedBeforeRule })
    await prisma.paymentRun.update({ where: { id: run.id }, data: { status: 'CANCELLED' } })
  })

  it('a run marked approved by the person who assembled it is held as approved without a check, never as approved before the rule', async () => {
    const run = await prisma.paymentRun.create({
      data: {
        companyId: s.payer, currency: s.currency, status: 'APPROVED', scheduledFor: new Date(), totalCents: s.owed,
        createdById: s.finance, approvedById: s.finance,
        items: { create: [{ vendorBillId: s.bill, amountCents: s.owed }] },
      },
      select: { id: true },
    })
    as(PAYROLL)
    const lines = await json(await receiptsFile(req('GET', `/api/ap/receipts-file?run=${run.id}`)))
    expect(lines.status).toBe(422)
    expect(lines.body.error.message).toBe(RUN_CHECK_SAYS.heldWithoutCheck)
    await prisma.paymentRun.update({ where: { id: run.id }, data: { status: 'CANCELLED' } })
  })
})
