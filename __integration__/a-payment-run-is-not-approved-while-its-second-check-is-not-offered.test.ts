import { describe, it, expect, beforeAll, vi } from 'vitest'
import { as, req, json, prisma, freshWorld } from './harness'
import { GET as runsGet, PATCH as runs } from '@/app/api/ap/payment-runs/route'
import { RUN_CHECK_SAYS } from '@/lib/money/payment-run-check'

/**
 * WBS M6: until Platform lists the payment-run act for the second check,
 * no run is approved at all. Refused, never approved without the check.
 *
 * The act is listed now (lib/identity/second-check-words), so these cases
 * skipped themselves and proved nothing. The deployment that does not offer
 * the check is made here, by answering "not offered" where the route asks,
 * so the refusal stays proven if the act is ever taken off the list.
 */
vi.mock('@/lib/money/payment-run-check', async (original) => ({
  ...(await original<typeof import('@/lib/money/payment-run-check')>()),
  runCheckOffered: () => false,
}))

const D = '@demo.etyme.local'
const s: Record<string, string> = {}

beforeAll(async () => {
  await freshWorld()
  s.payer = (await prisma.company.findUniqueOrThrow({ where: { slug: 'world-brightmoor' }, select: { id: true } })).id
  s.finance = (await prisma.person.findFirstOrThrow({ where: { primaryEmail: `world-brightmoor-finance${D}` }, select: { id: true } })).id
}, 600_000)

describe('a payment run is not approved while its second check is not offered', () => {
  it('approving is refused in a sentence, the run stays a draft, and the refusal is kept', async () => {
    const run = await prisma.paymentRun.create({ data: { companyId: s.payer, currency: 'USD', status: 'DRAFT', scheduledFor: new Date(), totalCents: 0, createdById: s.finance }, select: { id: true } })
    as(`world-brightmoor-payroll${D}`)
    const r = await json(await runs(req('PATCH', '/api/ap/payment-runs', { action: 'approve', id: run.id })))
    expect(r.status, JSON.stringify(r.body)).toBe(503)
    expect(r.body.error).toEqual({ code: 'NOT_READY', message: RUN_CHECK_SAYS.notOffered })
    expect((await prisma.paymentRun.findUniqueOrThrow({ where: { id: run.id } })).status).toBe('DRAFT')
    expect(await prisma.automationLog.count({ where: { companyId: s.payer, action: 'PAYMENT_REFUSED', payload: { path: ['door'], equals: 'RUN_APPROVE' } } })).toBe(1)
  })

  it('the payments page draws no Approve it while the check is not offered, and says why once', async () => {
    const run = await prisma.paymentRun.create({ data: { companyId: s.payer, currency: 'USD', status: 'DRAFT', scheduledFor: new Date(), totalCents: 0, createdById: s.finance }, select: { id: true } })
    as(`world-brightmoor-payroll${D}`)
    const page = await json(await runsGet(req('GET', '/api/ap/payment-runs?currency=USD')))
    expect(page.status, JSON.stringify(page.body)).toBe(200)
    const row = page.body.data.runs.find((x: any) => x.id === run.id)
    expect(row.approve?.may ?? false).toBe(false)
    expect(page.body.data.runCheck).toEqual({ offered: false, says: RUN_CHECK_SAYS.notOffered })
  })
})
