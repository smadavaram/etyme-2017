import { describe, it, expect, beforeAll, vi } from 'vitest'
import { as, req, json, prisma, freshWorld } from './harness'
import { postAssertions } from '@/lib/order-postings'

import { POST as approve } from '@/app/api/timesheets/[id]/approve/route'
import { POST as assertHours } from '@/app/api/timesheets/[id]/assert/route'
import { markSent, planSend } from '@/lib/money/bill-send'
import { grirBalance, journalView, ownerView } from '@/lib/money/ledger-views'

/**
 * Record 196 on the seeded world, through the real approve and assert
 * routes. Helena Marsh works at Northbend Athletic, sold by Computer
 * Systems, employed by Tecwyn on W-2. Each acceptance lands in each firm's
 * own books: Northbend's goods receipt, Computer Systems' delivery against
 * GR/IR, Tecwyn's delivery against accrued wages.
 */

const D = '@demo.etyme.local'
const NORTHBEND = `world-northbend-hiring${D}`
const CS = `world-computer-systems${D}`
const TECWYN = `world-tecwyn${D}`

const sign = async (id: string) =>
  json(await approve(req('POST', `/api/timesheets/${id}/approve`, {}), { params: Promise.resolve({ id }) }))
const say = async (id: string, body: unknown) =>
  json(await assertHours(req('POST', `/api/timesheets/${id}/assert`, body), { params: Promise.resolve({ id }) }))

const s: Record<string, string> = {}
const live = (role: string) => prisma.workAssertion.findFirstOrThrow({ where: { timesheetId: s.week, role, state: 'LIVE' } })

/** The journal entries an acceptance booked, each with its lines. */
async function entriesOf(assertionId: string) {
  const postings = await prisma.orderPosting.findMany({ where: { source: 'TIMESHEET', sourceId: assertionId }, select: { id: true, kind: true, companyId: true, txAmountCents: true } })
  const keys = postings.flatMap((p) => [p.id, `gr:${p.id}`])
  const entries = await prisma.journalEntry.findMany({
    where: { source: 'TIMESHEET', sourceId: { in: keys } },
    select: { id: true, companyId: true, sourceId: true, postedAt: true, lines: { select: { debitCents: true, creditCents: true, personId: true, clientCompanyId: true, account: { select: { code: true } } } } },
  })
  return { postings, entries }
}
const hit = (e: { lines: { debitCents: number; creditCents: number; account: { code: string } }[] }, code: string) =>
  e.lines.find((l) => l.account.code === code)

describe('each acceptance of a week books delivery and goods receipt in each firm’s own books', () => {
  beforeAll(async () => {
    await freshWorld()
    s.helena = (await prisma.person.findFirstOrThrow({ where: { name: 'Helena Marsh' } })).id
    const week = await prisma.timesheet.findFirstOrThrow({
      where: { personId: s.helena, status: 'SUBMITTED', clientApprovedAt: null },
      orderBy: { periodStart: 'desc' },
    })
    s.week = week.id
    for (const slug of ['world-northbend', 'world-computer-systems', 'world-tecwyn']) {
      s[slug] = (await prisma.company.findUniqueOrThrow({ where: { slug }, select: { id: true } })).id
    }
  }, 600_000)

  it('a full week approved by the client books the client’s goods receipt: contract labor against GR/IR at its PO rate', async () => {
    as(NORTHBEND)
    const r = await sign(s.week)
    expect(r.body?.error, JSON.stringify(r.body)).toBeUndefined()
    const a = await live('CLIENT_APPROVAL')
    const { postings, entries } = await entriesOf(a.id)
    const revenue = postings.find((p) => p.kind === 'REVENUE')!
    const gr = entries.find((e) => e.sourceId === `gr:${revenue.id}`)!
    expect(gr.companyId).toBe(s['world-northbend'])
    expect(hit(gr, '5050')!.debitCents).toBe(revenue.txAmountCents)
    expect(hit(gr, '2160')!.creditCents).toBe(revenue.txAmountCents)
    expect(gr.lines.every((l) => l.personId === s.helena)).toBe(true)
  })

  it('the client’s approval books the top seller’s revenue earned, unbilled revenue against revenue, in its own books', async () => {
    const a = await live('CLIENT_APPROVAL')
    const { postings, entries } = await entriesOf(a.id)
    const revenue = postings.find((p) => p.kind === 'REVENUE')!
    const e = entries.find((x) => x.sourceId === revenue.id)!
    expect(e.companyId).toBe(revenue.companyId)
    expect(hit(e, '1150')!.debitCents).toBe(revenue.txAmountCents)
    expect(hit(e, '4000')!.creditCents).toBe(revenue.txAmountCents)
  })

  it('the firm in the middle accepting books contract labor against GR/IR on its buy line, and the firm below earns its revenue', async () => {
    as(CS)
    const r = await sign(s.week)
    expect(r.body?.error, JSON.stringify(r.body)).toBeUndefined()
    const a = await live('PASS_THROUGH')
    const { postings, entries } = await entriesOf(a.id)
    const pay = postings.find((p) => p.kind === 'PAY' && p.companyId === s['world-computer-systems'])!
    const e = entries.find((x) => x.sourceId === pay.id)!
    expect(e.companyId).toBe(s['world-computer-systems'])
    expect(hit(e, '5050')!.debitCents).toBe(-pay.txAmountCents)
    expect(hit(e, '2160')!.creditCents).toBe(-pay.txAmountCents)
    expect(e.lines[0].clientCompanyId).toBe(s['world-northbend'])
    const below = postings.find((p) => p.kind === 'REVENUE' && p.companyId !== s['world-computer-systems'])!
    const earned = entries.find((x) => x.sourceId === below.id)!
    expect(hit(earned, '1150')!.debitCents).toBe(below.txAmountCents)
    expect(hit(earned, '4000')!.creditCents).toBe(below.txAmountCents)
  })

  it('the employer accepting its own W-2 person’s week books delivery against accrued wages', async () => {
    as(TECWYN)
    const r = await sign(s.week)
    expect(r.body?.error, JSON.stringify(r.body)).toBeUndefined()
    const a = await live('EMPLOYER_ACCEPTANCE')
    const { postings, entries } = await entriesOf(a.id)
    const pay = postings.find((p) => p.kind === 'PAY')!
    const e = entries.find((x) => x.sourceId === pay.id)!
    expect(e.companyId).toBe(s['world-tecwyn'])
    expect(hit(e, '5000')!.debitCents).toBe(-pay.txAmountCents)
    expect(hit(e, '2150')!.creditCents).toBe(-pay.txAmountCents)
  })

  it('pressing approve again books nothing twice', async () => {
    as(TECWYN)
    await sign(s.week)
    const a = await live('EMPLOYER_ACCEPTANCE')
    const { entries } = await entriesOf(a.id)
    expect(entries.filter((e) => e.sourceId && !e.sourceId.startsWith('gr:'))).toHaveLength(1)
  })

  it('a corrected acceptance for fewer hours reverses the first entry and books a new one, never an edit', async () => {
    as(CS)
    const old = await live('PASS_THROUGH')
    const before = await entriesOf(old.id)
    const r = await say(s.week, { supersedes: old.id, hours: Number(old.hours) - 2, note: 'Two hours were a site outage.' })
    expect(r.status, JSON.stringify(r.body)).toBe(200)
    const cost = (x: { lines: { account: { code: string } }[] }) => !!hit(x as never, '2160')
    const original = before.entries.find((e) => !e.sourceId!.startsWith('gr:') && cost(e))!
    const reversal = await prisma.journalEntry.findFirst({ where: { reversalOfId: original.id }, select: { source: true, lines: { select: { debitCents: true, creditCents: true, account: { select: { code: true } } } } } })
    expect(reversal?.source).toBe('REVERSAL')
    expect(hit(reversal!, '2160')!.debitCents).toBe(hit(original, '2160')!.creditCents)
    const fresh = await live('PASS_THROUGH')
    const now = await entriesOf(fresh.id)
    const e = now.entries.find((x) => !x.sourceId!.startsWith('gr:') && cost(x))!
    expect(hit(e, '2160')!.creditCents).toBeLessThan(hit(original, '2160')!.creditCents)
    // Unchanged on the original.
    expect((await prisma.journalEntry.findUniqueOrThrow({ where: { id: original.id }, select: { memo: true } })).memo).toBeTruthy()
  })

  it('a bill sent moves unbilled revenue to the receivable in the sender’s books, once, through the one sending both Send doors call', async () => {
    // SETUP, as the raised-bill walk does: a bill raised and not sent, on
    // Brightmoor's order from Northbend.
    const [nb, bm] = await Promise.all(['world-northbend', 'world-brightmoor'].map((slug) => prisma.company.findUniqueOrThrow({ where: { slug }, select: { id: true } })))
    const order = await prisma.workOrder.findFirstOrThrow({ where: { issuedById: nb.id, issuedToId: bm.id }, orderBy: { startDate: 'asc' }, select: { id: true, currency: true } })
    const line = await prisma.sellContract.findFirstOrThrow({ where: { workOrderId: order.id, engagementId: { not: null } }, orderBy: { startDate: 'asc' }, select: { id: true, personId: true, engagementId: true } })
    const raised = await prisma.invoice.create({
      data: {
        engagementId: line.engagementId!, workOrderId: order.id, number: 'LEDGER-BILL-SENT-1', currency: order.currency,
        total: '1120.00', periodStart: new Date('2026-03-01T00:00:00Z'), periodEnd: new Date('2026-03-07T00:00:00Z'),
        dueAt: new Date('2026-04-06T00:00:00Z'), status: 'ISSUED',
        invoiceLines: { create: [{ sellContractId: line.id, personId: line.personId, hours: '10.00', rateCents: 11_200, amountCents: 112_000 }] },
      },
      select: { id: true, total: true, taxTotalCents: true, invoiceLines: { take: 1, select: { sellContract: { select: { companyId: true, clientCompanyId: true } } } } },
    })
    const seller = raised.invoiceLines[0].sellContract!.companyId
    const send = async () => {
      const plan = await planSend(raised.id)
      return prisma.$transaction((tx) => markSent(tx, { invoiceId: raised.id, companyId: seller, by: { personId: null, name: 'Ledger test' }, plan }))
    }
    await send()
    const e = await prisma.journalEntry.findUniqueOrThrow({
      where: { source_sourceId: { source: 'INVOICE', sourceId: raised.id } },
      select: { companyId: true, lines: { select: { debitCents: true, creditCents: true, clientCompanyId: true, account: { select: { code: true } } } } },
    })
    const cents = Math.round(Number(raised.total) * 100)
    expect(e.companyId).toBe(seller)
    expect(hit(e, '1100')!.debitCents).toBe(cents)
    expect(hit(e, '1150')!.creditCents).toBe(cents - (raised.taxTotalCents ?? 0))
    expect(hit(e, '4000')).toBeUndefined()
    expect(e.lines[0].clientCompanyId).toBe(raised.invoiceLines[0].sellContract!.clientCompanyId)
    await send().catch(() => null) // a second send is refused or books nothing
    expect(await prisma.journalEntry.count({ where: { source: 'INVOICE', sourceId: raised.id } })).toBe(1)
  })

  it('every journal entry in the three firms’ books balances', async () => {
    const entries = await prisma.journalEntry.findMany({
      where: { companyId: { in: [s['world-northbend'], s['world-computer-systems'], s['world-tecwyn']] } },
      select: { id: true, lines: { select: { debitCents: true, creditCents: true } } },
    })
    expect(entries.length).toBeGreaterThan(0)
    for (const e of entries) {
      expect(e.lines.reduce((n, l) => n + l.debitCents, 0), e.id).toBe(e.lines.reduce((n, l) => n + l.creditCents, 0))
    }
  })

  it('the month-end GR/IR balance is read per firm, and the journal and the owner’s view read the same entries', async () => {
    const cs = s['world-computer-systems']
    const grir = await grirBalance(cs)
    expect(grir.length).toBeGreaterThan(0)
    const week = await prisma.timesheet.findUniqueOrThrow({ where: { id: s.week }, select: { periodStart: true } })
    const from = new Date(Date.UTC(week.periodStart.getUTCFullYear(), week.periodStart.getUTCMonth(), 1))
    const to = new Date(Date.UTC(week.periodStart.getUTCFullYear(), week.periodStart.getUTCMonth() + 1, 1))
    const journal = await journalView(cs, from, to)
    expect(journal.some((j) => j.assignment.person === 'Helena Marsh' && j.assignment.line)).toBe(true)
    expect(journal.every((j) => j.balanced)).toBe(true)
    const owner = await ownerView(cs, from, to)
    expect(owner.find((o) => o.currency === 'USD')!.deliveredNotInvoicedCents).toBe((await grirBalance(cs, to)).find((g) => g.currency === 'USD')!.cents)
  })

  /**
   * The firm in the middle whose acceptance nothing posted (a door that
   * passed it over) is posted alongside the next signature on the week.
   * Its delivery is booked in its own books, once, whether or not another
   * call wrote some of the week's rows a moment before.
   */
  const taken = new Set<string>()
  async function middlePassedOver() {
    // A week of Helena's the client and the firm in the middle have both signed.
    const week = await prisma.timesheet.findFirstOrThrow({
      where: {
        personId: s.helena, id: { notIn: [s.week, ...taken] },
        AND: [
          { assertions: { some: { role: 'CLIENT_APPROVAL', state: 'LIVE' } } },
          { assertions: { some: { role: 'PASS_THROUGH', state: 'LIVE' } } },
        ],
      },
      orderBy: { periodStart: 'desc' },
      select: { id: true },
    })
    taken.add(week.id)
    const client = await prisma.workAssertion.findFirstOrThrow({ where: { timesheetId: week.id, role: 'CLIENT_APPROVAL', state: 'LIVE' } })
    const middle = await prisma.workAssertion.findFirstOrThrow({ where: { timesheetId: week.id, role: 'PASS_THROUGH', state: 'LIVE' } })
    // SETUP: what the door that passed the middle firm over leaves behind.
    const ids = (await prisma.orderPosting.findMany({ where: { source: 'TIMESHEET', sourceId: middle.id }, select: { id: true } })).map((p) => p.id)
    await prisma.journalEntry.deleteMany({ where: { sourceId: { in: [...ids, ...ids.map((id) => `gr:${id}`)] } } })
    await prisma.orderPosting.deleteMany({ where: { id: { in: ids } } })
    return { client, middle }
  }
  async function middleDeliveryEntries(middleId: string) {
    const pays = await prisma.orderPosting.findMany({ where: { source: 'TIMESHEET', sourceId: middleId, kind: 'PAY', companyId: s['world-computer-systems'] }, select: { id: true } })
    expect(pays).toHaveLength(1)
    return prisma.journalEntry.findMany({ where: { source: 'TIMESHEET', sourceId: pays[0].id, companyId: s['world-computer-systems'] }, select: { id: true } })
  }

  it('a middle firm’s acceptance posted alongside the client’s books its delivery in its own books', async () => {
    const { client, middle } = await middlePassedOver()
    const posted = await postAssertions([client.id], null)
    expect(posted.rows.some((r) => r.sourceId === middle.id && r.kind === 'PAY')).toBe(true)
    expect(await middleDeliveryEntries(middle.id)).toHaveLength(1)
  })

  it('where another call wrote some of the week’s rows a moment before, the middle firm’s delivery is still booked, once', async () => {
    const { client, middle } = await middlePassedOver()
    const real = prisma.orderPosting.createMany.bind(prisma.orderPosting)
    const spy = vi.spyOn(prisma.orderPosting, 'createMany').mockImplementationOnce((async (args: { data: Record<string, unknown>[] }) => {
      // Another call writes one of the rows first, under its own id.
      const first = args.data.find((r) => r.kind !== 'PAY') ?? args.data[0]
      await real({ data: [{ ...first, id: undefined }] } as never)
      return real(args as never)
    }) as never)
    try {
      await postAssertions([client.id], null)
      expect(spy).toHaveBeenCalledTimes(1)
    } finally {
      spy.mockRestore()
    }
    expect(await middleDeliveryEntries(middle.id)).toHaveLength(1)
  })
})
