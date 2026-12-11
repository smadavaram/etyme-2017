import { describe, it, expect, beforeAll } from 'vitest'
import { prisma, freshWorld } from './harness'
import { issueCreditNote, issueEtymeInvoice, runDunning, etymeFlowPausedFor, etymeFlowPausedFirms } from '@/lib/money/etyme-books-db'
import { TAX_NOT_CALCULATED } from '@/lib/money/billing-module'

/**
 * Review of B5 (decision 177): the reminder and the pause are for money a
 * firm still owes Etyme. An invoice its credit notes cover in full owes
 * nothing, so it is never reminded and never pauses new flow.
 *
 * SETUP: two Etyme invoices and their credit notes are written through the
 * books' own doors; no screen issues these yet.
 */
const DAY = 86_400_000
const s: Record<string, any> = {}

describe('an Etyme invoice that credit notes cover in full owes nothing', () => {
  beforeAll(async () => {
    await freshWorld()
    const [a, b] = await prisma.company.findMany({ orderBy: { id: 'asc' }, take: 2, select: { id: true } })
    const now = new Date(Date.UTC(2026, 5, 1))
    const lines = (cents: number) => [
      { kind: 'CLIENT_FEE' as const, description: 'Client fee', quantity: 1, unitCents: cents, amountCents: cents },
      { kind: 'TAX' as const, description: TAX_NOT_CALCULATED, quantity: 1, unitCents: 0, amountCents: 0 },
    ]
    const full = await issueEtymeInvoice({ tenantCompanyId: a.id, kind: 'SUBSCRIPTION', taxNote: TAX_NOT_CALCULATED, lines: lines(19900), dueDays: 30, sourceKey: 'review:credited-in-full', now })
    const part = await issueEtymeInvoice({ tenantCompanyId: b.id, kind: 'SUBSCRIPTION', taxNote: TAX_NOT_CALCULATED, lines: lines(19900), dueDays: 30, sourceKey: 'review:credited-in-part', now })
    if (!full.ok || !part.ok) throw new Error('setup')
    const n1 = await issueCreditNote({ invoiceId: full.invoice.id, amountCents: 19900, reason: 'The payment behind this fee was refunded in full.', byPersonId: 'system:review', sourceKey: 'review:cn-full', now })
    const n2 = await issueCreditNote({ invoiceId: part.invoice.id, amountCents: 5000, reason: 'Part of the payment behind this fee was refunded.', byPersonId: 'system:review', sourceKey: 'review:cn-part', now })
    if (!n1.ok || !n2.ok) throw new Error('setup')
    Object.assign(s, { a: a.id, b: b.id, full: full.invoice, part: part.invoice, note: n1.creditNote })
  }, 240_000)

  it('a credit note the cycle writes by itself is told to the firm as an event, though no person issued it', async () => {
    let told = null
    for (let k = 0; k < 20 && !told; k++) {
      told = await prisma.event.findFirst({ where: { type: 'billing.credit_note_issued', subjectId: s.note.id } })
      if (!told) await new Promise((r) => setTimeout(r, 100))
    }
    expect(told).toMatchObject({ actorKind: 'AUTOMATION', actorPersonId: null })
  })

  it('no reminder is sent on an invoice credited in full, and one is sent on an invoice credited in part', async () => {
    // Decision 210: the first nudge is on day 3 past due, never at the due date.
    const { sent } = await runDunning(new Date(s.full.dueAt.getTime() + 3 * DAY))
    expect(sent.filter((x) => x.invoiceId === s.full.id)).toEqual([])
    expect(sent.filter((x) => x.invoiceId === s.part.id)).toEqual([{ invoiceId: s.part.id, step: 3 }])
  })

  it('fourteen days past due (decision 210), an invoice credited in full pauses nobody’s new flow, and one credited in part still does', async () => {
    const late = new Date(s.full.dueAt.getTime() + 14 * DAY)
    expect(await etymeFlowPausedFor(s.a, late)).toEqual({ paused: false })
    expect(await etymeFlowPausedFor(s.b, late)).toMatchObject({ paused: true })
    const firms = await etymeFlowPausedFirms(late)
    expect(firms).not.toContain(s.a)
    expect(firms).toContain(s.b)
  })
})
