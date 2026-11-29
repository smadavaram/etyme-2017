import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { mayTakeStep } from '@/lib/money/affiliate-payout-door'

/** Record 140 ungated the payout route; record 129's rules still hold: a fresh check, the Owner's yes, and a file instead of money. */

const staff = { staff: true, roleName: 'Admin', asHerself: true, atEtyme: true }
const owner = { staff: false, roleName: 'Owner', asHerself: true, atEtyme: true }

describe('who may take each payout step', () => {
  it('a payout is approved only by an Owner of Etyme’s own record', () => {
    expect(mayTakeStep('approve', owner)).toEqual({ ok: true })
    expect(mayTakeStep('approve', staff).ok).toBe(false)
    expect(mayTakeStep('approve', { ...owner, atEtyme: false }).ok).toBe(false)
  })
  it('an Owner signed in as somebody else, or a read-only view, approves nothing', () => {
    expect(mayTakeStep('approve', { ...owner, asHerself: false }).ok).toBe(false)
  })
  it('only Etyme staff close a month, draft a payout, issue its file and record the bank’s confirmation', () => {
    for (const s of ['close', 'draft', 'issue', 'confirm'] as const) {
      expect(mayTakeStep(s, staff)).toEqual({ ok: true })
      expect(mayTakeStep(s, owner).ok).toBe(false)
    }
  })
})

describe('the payout route', () => {
  const door = readFileSync(join(process.cwd(), 'src/lib/money/affiliate-payout-door.ts'), 'utf8')
  const route = readFileSync(join(process.cwd(), 'src/app/api/payroll/affiliate-payouts/route.ts'), 'utf8')
  const payout = readFileSync(join(process.cwd(), 'src/lib/money/affiliate-payout.ts'), 'utf8')

  it('a payout still needs a fresh check and the owner’s yes', () => {
    expect(door).toMatch(/needsVerifiedOwnerAt\(etymeId!, 'PAY_AFFILIATES'/)
    expect(door).toMatch(/spendCheck\(/)
    expect(door).toMatch(/approvePayout\(\{ batchId, gate, check: spent\.check \}/)
    expect(payout).toMatch(/PAYOUT_CHECK_FRESH_MINUTES = 5/)
  })
  it('nothing in the payout moves money: no outbound call, no payment provider, and the issue step answers with a file', () => {
    for (const src of [door, route, payout]) {
      expect(src).not.toMatch(/\bfetch\(|stripe|plaid|\bach\b|wire transfer|https?:\/\//i)
    }
    expect(route).toMatch(/text\/csv/)
    expect(route).toMatch(/getCallerContext/)
  })
})
