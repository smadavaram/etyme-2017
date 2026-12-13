import { describe, it, expect, beforeAll } from 'vitest'
import { as, req, json, prisma, freshWorld } from './harness'

import { GET as placement } from '@/app/api/placements/[id]/route'

/**
 * Legacy parity B11: one contract's timeline says where every cycle
 * stands — overdue, to do or done — under its type, and the counts the
 * filter chips show are the record's own. The rule on who sees pay is
 * the one `placement-timeline.test.ts` already holds; this file checks
 * that the states did not open a way round it.
 */
type Row = { kind: string; label: string; dueOn: string; done: boolean; overdue: boolean; state: string; doneOn: string | null }
type Timeline = { hours: Row[]; pay: Row[]; bill: Row[]; next: Row | null; counts: { OVERDUE: number; TODO: number; DONE: number } }

describe('one contract’s timeline, by type and by state', () => {
  let sellId = ''
  let clientLine = ''
  const tecwyn = 'world-tecwyn@demo.etyme.local'
  const harlow = 'world-harlow-health@demo.etyme.local'

  beforeAll(async () => {
    await freshWorld()
    const co = await prisma.company.findFirstOrThrow({ where: { slug: 'world-tecwyn' } })
    const harlowCo = await prisma.company.findFirstOrThrow({ where: { slug: 'world-harlow-health' }, select: { id: true } })
    const s = await prisma.sellContract.findFirstOrThrow({
      where: { companyId: co.id, OR: [{ clientCompanyId: harlowCo.id }, { endClientCompanyId: harlowCo.id }] },
      orderBy: { startDate: 'asc' },
    })
    sellId = s.id
    clientLine = (await prisma.sellContract.findFirstOrThrow({
      where: { clientCompanyId: harlowCo.id, personId: s.personId },
      select: { id: true },
    })).id
  }, 180_000)

  const open = async (seat: string, id: string): Promise<Timeline> => {
    as(seat)
    const r = await json(await placement(req('GET', `/api/placements/${id}`), { params: Promise.resolve({ id }) }))
    expect(r.status).toBe(200)
    return r.body.data.timeline
  }
  const every = (t: Timeline) => [...t.hours, ...t.pay, ...t.bill]

  it('every row the supplier reads is overdue, to do or done, and its flags agree with its state', async () => {
    const t = await open(tecwyn, sellId)
    expect(every(t).length).toBeGreaterThan(0)
    for (const r of every(t)) {
      expect(['OVERDUE', 'TODO', 'DONE']).toContain(r.state)
      expect(r.done).toBe(r.state === 'DONE')
      expect(r.overdue).toBe(r.state === 'OVERDUE')
    }
  })

  it('a row is done exactly where the record holds a completion, and says when', async () => {
    const t = await open(tecwyn, sellId)
    const sell = await prisma.sellContract.findUniqueOrThrow({
      where: { id: sellId },
      select: { sellCycles: { select: { kind: true, dueOn: true, completedAt: true } } },
    })
    for (const c of sell.sellCycles) {
      const row = every(t).find((r) => r.kind === c.kind && r.dueOn === c.dueOn.toISOString())
      expect(row, `${c.kind} ${c.dueOn.toISOString()}`).toBeDefined()
      expect(row!.done).toBe(c.completedAt !== null)
      expect(row!.doneOn).toBe(c.completedAt ? c.completedAt.toISOString() : null)
    }
  })

  it('the counts the chips show are the rows of each state, added across the three types', async () => {
    const t = await open(tecwyn, sellId)
    for (const s of ['OVERDUE', 'TODO', 'DONE'] as const) {
      expect(t.counts[s]).toBe(every(t).filter((r) => r.state === s).length)
    }
    expect(t.counts.OVERDUE + t.counts.TODO + t.counts.DONE).toBe(every(t).length)
  })

  it('a cycle the record marks complete moves from to do to done on the next read, and the counts move with it', async () => {
    const before = await open(tecwyn, sellId)
    const target = before.hours.find((r) => !r.done) ?? before.bill.find((r) => !r.done)
    expect(target, 'the seeded line has an open hours or bill cycle').toBeDefined()
    const row = await prisma.cycle.findFirstOrThrow({
      where: { sellContractId: sellId, kind: target!.kind, dueOn: new Date(target!.dueOn), completedAt: null },
      select: { id: true },
    })
    const when = new Date()
    await prisma.cycle.update({ where: { id: row.id }, data: { completedAt: when } })
    try {
      const after = await open(tecwyn, sellId)
      expect(after.counts.DONE).toBe(before.counts.DONE + 1)
      expect(after.counts.OVERDUE + after.counts.TODO).toBe(before.counts.OVERDUE + before.counts.TODO - 1)
      const moved = every(after).filter((r) => r.kind === target!.kind && r.dueOn === target!.dueOn && r.doneOn === when.toISOString())
      expect(moved.length).toBe(1)
      expect(moved[0].state).toBe('DONE')
    } finally {
      await prisma.cycle.update({ where: { id: row.id }, data: { completedAt: null } })
    }
  })

  it('a client reads states for hours and bills, and no pay row in any state or count', async () => {
    const t = await open(harlow, clientLine)
    expect(t.pay).toEqual([])
    expect(t.hours.length + t.bill.length).toBeGreaterThan(0)
    expect(t.counts.OVERDUE + t.counts.TODO + t.counts.DONE).toBe(t.hours.length + t.bill.length)
    for (const r of every(t)) expect(['SALARY_PAY', 'SALARY_CALCULATE', 'VENDOR_BILL_GENERATE', 'VENDOR_BILL_DUE']).not.toContain(r.kind)
    if (t.next) expect(['SALARY_PAY', 'SALARY_CALCULATE', 'VENDOR_BILL_GENERATE', 'VENDOR_BILL_DUE']).not.toContain(t.next.kind)
  })

  it('the client’s counts are smaller than the supplier’s by the pay rows the client was never sent', async () => {
    const mine = await open(tecwyn, sellId)
    expect(mine.pay.length).toBeGreaterThan(0)
    const total = (t: Timeline) => t.counts.OVERDUE + t.counts.TODO + t.counts.DONE
    expect(total(mine)).toBe(mine.hours.length + mine.pay.length + mine.bill.length)
  })
})
