import { describe, it, expect, beforeAll } from 'vitest'
import { prisma, freshWorld } from './harness'
import { generateBill } from '@/lib/money/bill-generate'
import { refreshDraftBill } from '@/lib/money/draft-refresh'

/**
 * Decision 209, answer 4 (and 198): an unsent draft bill is redrawn with
 * the hours of its own month approved after it was drafted. A sent bill
 * never changes.
 *
 * SETUP: one week's client approval is taken off before drafting and put
 * back after, the way a week approved late reads; how a week is approved
 * is the approve route's own tests.
 */
const s: Record<string, any> = {}
const iso = (d: Date) => d.toISOString().slice(0, 10)

describe('an unsent draft bill takes the hours of its month approved after it was drafted', () => {
  beforeAll(async () => {
    await freshWorld()
    const lines = await prisma.sellContract.findMany({
      where: { state: 'IN_PROGRESS', billRate: { gt: 0 }, timesheets: { some: { status: 'APPROVED' } } },
      select: { id: true, companyId: true, engagementId: true, company: { select: { id: true, name: true, kind: true } } },
    })
    // A line with two approved weeks inside one month, on no bill yet.
    for (const l of lines) {
      const weeks = await prisma.timesheet.findMany({
        where: { sellContractId: l.id, status: 'APPROVED', invoiceLines: { none: {} } },
        select: { id: true, periodStart: true, periodEnd: true }, orderBy: { periodStart: 'asc' },
      })
      const inMonth = weeks.filter((w) => iso(w.periodStart).slice(0, 7) === iso(w.periodEnd).slice(0, 7))
      const byMonth = new Map<string, typeof inMonth>()
      for (const w of inMonth) byMonth.set(iso(w.periodStart).slice(0, 7), [...(byMonth.get(iso(w.periodStart).slice(0, 7)) ?? []), w])
      const pair = [...byMonth.entries()].find(([, ws]) => ws.length >= 2)
      if (!pair) continue
      const [month, ws] = pair
      const [y, m] = month.split('-').map(Number)
      Object.assign(s, {
        line: l, early: ws[0], late: ws[1],
        window: { engagementId: l.engagementId, periodStart: `${month}-01`, periodEnd: iso(new Date(Date.UTC(y, m, 0))) },
      })
      break
    }
    expect(s.line, 'the seeded world holds a line with two approved weeks in one month').toBeTruthy()
    s.caller = { company: s.line.company, person: { id: null, name: 'Ask Etyme' } }
    // SETUP: the late week not yet approved when the draft is written.
    s.assertions = await prisma.workAssertion.findMany({ where: { timesheetId: s.late.id, state: 'LIVE' } })
    await prisma.workAssertion.updateMany({ where: { id: { in: s.assertions.map((x: any) => x.id) } }, data: { state: 'WITHDRAWN' } })
    await prisma.timesheet.update({ where: { id: s.late.id }, data: { status: 'SUBMITTED' } })
    const made = await generateBill(s.caller, s.window, { status: 'DRAFT' })
    expect(made.ok && made.status === 201, JSON.stringify((made as any).body)).toBe(true)
    s.draft = (made as any).invoiceId
    // SETUP: the late week approved now.
    await prisma.timesheet.update({ where: { id: s.late.id }, data: { status: 'APPROVED' } })
    await prisma.workAssertion.updateMany({ where: { id: { in: s.assertions.map((x: any) => x.id) } }, data: { state: 'LIVE' } })
  }, 600_000)

  it('the draft written before the late week was approved does not hold it', async () => {
    const held = await prisma.invoiceLine.findMany({ where: { invoiceId: s.draft }, select: { timesheetId: true } })
    expect(held.map((x) => x.timesheetId)).toContain(s.early.id)
    expect(held.map((x) => x.timesheetId)).not.toContain(s.late.id)
  })

  it('redrawn, the unsent draft holds both weeks of its month, each once, and is still a draft', async () => {
    const r = await refreshDraftBill({ invoiceId: s.draft, caller: s.caller })
    expect(r.refreshed, r.says).toBe(true)
    if (!r.refreshed) return
    s.fresh = r.invoiceId
    expect(await prisma.invoice.findUnique({ where: { id: s.draft } })).toBeNull()
    const fresh = await prisma.invoice.findUniqueOrThrow({ where: { id: r.invoiceId }, select: { status: true, invoiceLines: { select: { timesheetId: true } } } })
    expect(fresh.status).toBe('DRAFT')
    const ids = fresh.invoiceLines.map((x) => x.timesheetId)
    expect(ids).toContain(s.early.id)
    expect(ids).toContain(s.late.id)
    expect(await prisma.invoiceLine.count({ where: { timesheetId: s.late.id, sellContractId: s.line.id } })).toBe(ids.filter((x) => x === s.late.id).length)
  })

  it('a draft that already holds every approved week of its period is left exactly as it is', async () => {
    const r = await refreshDraftBill({ invoiceId: s.fresh, caller: s.caller })
    expect(r.refreshed).toBe(false)
    expect(await prisma.invoice.findUnique({ where: { id: s.fresh } })).not.toBeNull()
  })

  it('a bill already sent is never redrawn, and says the later hours go on the next bill', async () => {
    await prisma.invoice.update({ where: { id: s.fresh }, data: { status: 'SUBMITTED' } })
    const r = await refreshDraftBill({ invoiceId: s.fresh, caller: s.caller })
    expect(r).toEqual({ refreshed: false, says: expect.stringContaining('was sent, so it never changes') })
  })
})
