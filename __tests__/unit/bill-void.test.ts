import { describe, it, expect } from 'vitest'
import { voidVerdict, voidBody, VOIDABLE, type VoidInput } from '@/lib/money/bill-void'
import { CREDIT_REASONS } from '@/lib/ar-ageing'

const week = (id: string, cents: number) => ({ timesheetId: id, expenseId: null, milestoneId: null, sellContractId: 'sc1', amountCents: cents, taxAmountCents: null })

const sent = (over: Partial<VoidInput> = {}): VoidInput => ({
  number: 'INV-1001', status: 'SUBMITTED', currency: 'USD',
  totalMinor: 627_000, paidMinor: 0, paymentCount: 0, creditNoteCount: 0,
  lines: [week('ts1', 528_000), { timesheetId: null, expenseId: 'ex1', milestoneId: null, sellContractId: 'sc1', amountCents: 99_000, taxAmountCents: null }],
  reasonCode: 'RATE_WRONG', note: null,
  ...over,
})

describe('voiding a bill', () => {
  it('a draft bill is not voided, and the refusal says to withdraw it instead', () => {
    const v = voidVerdict(sent({ status: 'DRAFT' }))
    expect(v.ok).toBe(false)
    if (!v.ok) expect(v.says).toBe('Bill INV-1001 is a draft nobody has sent. Withdraw it instead.')
  })

  it('a bill with any money received against it cannot be voided', () => {
    for (const o of [{ paidMinor: 1 }, { paymentCount: 1 }, { status: 'PAID' }, { status: 'PARTIALLY_PAID' }]) {
      const v = voidVerdict(sent(o))
      expect(v.ok).toBe(false)
      if (!v.ok) expect(v.code).toBe('MONEY_RECEIVED')
    }
  })

  it('a bill already void or cancelled cannot be voided again', () => {
    for (const status of ['VOID', 'CANCELLED']) {
      const v = voidVerdict(sent({ status }))
      expect(v.ok).toBe(false)
      if (!v.ok) expect(v.says).toContain('already')
    }
  })

  it('a bill already credited in part cannot be voided, because crediting the rest on top of a void is not ruled', () => {
    const v = voidVerdict(sent({ creditNoteCount: 1 }))
    expect(v.ok).toBe(false)
    if (!v.ok) expect(v.code).toBe('ALREADY_CREDITED')
  })

  it('a bill whose lines do not add up to its total cannot be voided, and the sentence names both figures', () => {
    const v = voidVerdict(sent({ totalMinor: 627_001 }))
    expect(v.ok).toBe(false)
    if (!v.ok) expect(v.says).toBe('Bill INV-1001 totals $6,270.01 but its lines add to $6,270.00, so a void would not match what it releases.')
  })

  it('a bill with tax on a line cannot be voided until a void of tax is ruled', () => {
    const v = voidVerdict(sent({ lines: [{ ...week('ts1', 627_000), taxAmountCents: 100 }] }))
    expect(v.ok).toBe(false)
    if (!v.ok) expect(v.code).toBe('TAX_NOT_RULED')
  })

  it('a bill with no lines cannot be voided, because there is nothing to release', () => {
    const v = voidVerdict(sent({ lines: [], totalMinor: 0 }))
    expect(v.ok).toBe(false)
  })

  it('a void needs a reason from the closed list, and "something else" needs a sentence', () => {
    const none = voidVerdict(sent({ reasonCode: '' }))
    expect(none.ok).toBe(false)
    if (!none.ok) expect(none.field).toBe('reasonCode')
    const bare = voidVerdict(sent({ reasonCode: 'OTHER_SAY_WHY', note: 'oops' }))
    expect(bare.ok).toBe(false)
    if (!bare.ok) expect(bare.field).toBe('note')
    expect(voidVerdict(sent({ reasonCode: 'OTHER_SAY_WHY', note: 'Billed to the wrong customer entity.' })).ok).toBe(true)
  })

  it('a raised, sent, held or disputed bill with nothing paid is credited for its whole total', () => {
    for (const status of VOIDABLE) {
      const v = voidVerdict(sent({ status }))
      expect(v.ok, status).toBe(true)
      if (v.ok) expect(v.amountMinor).toBe(627_000)
    }
  })

  it('the credit note releases every week, expense and milestone on the bill, one line each, at the line’s own cents', () => {
    const v = voidVerdict(sent({
      totalMinor: 727_000,
      lines: [...sent().lines, { timesheetId: null, expenseId: null, milestoneId: 'm1', sellContractId: null, amountCents: 100_000, taxAmountCents: null }],
    }))
    expect(v.ok).toBe(true)
    if (!v.ok) return
    expect(v.release).toEqual([
      { timesheetId: 'ts1', expenseId: null, milestoneId: null, sellContractId: 'sc1', amountCents: 528_000 },
      { timesheetId: null, expenseId: 'ex1', milestoneId: null, sellContractId: 'sc1', amountCents: 99_000 },
      { timesheetId: null, expenseId: null, milestoneId: 'm1', sellContractId: null, amountCents: 100_000 },
    ])
    expect(v.release.reduce((n, l) => n + l.amountCents, 0)).toBe(v.amountMinor)
  })

  it('every reason the void form offers is one the route accepts, and the form sends an empty note as none', () => {
    for (const code of CREDIT_REASONS) {
      const body = voidBody(code, code === 'OTHER_SAY_WHY' ? 'Billed to the wrong customer entity.' : '  ')
      expect(voidVerdict(sent(body)).ok, code).toBe(true)
    }
    expect(voidBody('GOODWILL', '   ').note).toBeNull()
  })
})
