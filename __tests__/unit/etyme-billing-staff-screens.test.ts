import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { WHO_PAYS } from '@/components/settings/absorb-panel'
import { absorbSavedSays } from '@/lib/money/absorb-setting'

/**
 * Duet package 3 (docs/plans/duet-brief-2026-12-12.md): the three walks that
 * were red because no screen offered their forms now name only fields,
 * buttons and sentences the screens draw. A walk that names a label the
 * screen lacks would fail on Forge's machine, so the words are held here.
 */
const src = (f: string) => readFileSync(join(process.cwd(), f), 'utf8')
const walks = ['walk-absorb', 'walk-confirm-payment', 'walk-refund'].map((n) => [n, src(`scripts/verify/${n}.mjs`)] as const)
const panel = src('src/components/settings/absorb-panel.tsx')
const queue = src('src/components/staff/etyme-payments-queue.tsx')

describe('the three Etyme-billing walks press real screens', () => {
  it('none of the three walks is a gap any more', () => {
    for (const [n, w] of walks) expect(w, n).not.toContain('w.gap(')
  })

  it('the Owner’s panel sits on Plan & billing and draws every label walk-absorb fills', () => {
    expect(src('src/app/dashboard/settings/billing/page.tsx')).toContain('<AbsorbPanel />')
    for (const label of ['label="Client"', 'label="Who pays the fee"', 'label="Reason for the change"', '>Save who pays<']) expect(panel).toContain(label)
    expect(walks[0][1]).toContain(`'${WHO_PAYS.US}'`)
    expect(walks[0][1]).toContain(`'${WHO_PAYS.CLIENT}'`)
  })

  it('the sentences walk-absorb waits for are the ones the route says', () => {
    expect(absorbSavedSays(true)).toMatch(/You pay this client’s fee/)
    expect(absorbSavedSays(false)).toMatch(/The client pays its own fee/)
  })

  it('a seat the route refuses sees no panel, never a refusal on the billing page it may read', () => {
    expect(panel).toMatch(/isRefusal\(e\)\) setHidden\(true\)/)
    expect(panel).toContain('if (hidden) return null')
  })

  it('Plan & billing asks for the client fee setting only for the Owner, so Finance opening the page writes no refusal in the access log', () => {
    const page = src('src/app/dashboard/settings/billing/page.tsx')
    // The billing route already says whether the reader is the Owner (mayBuy); the panel's route logs a refusal for anyone else.
    expect(src('src/app/api/settings/billing/route.ts')).toContain("mayBuy: role?.name === 'Owner'")
    expect(page).toContain('{d.mayBuy && <AbsorbPanel />}')
    expect(page.match(/<AbsorbPanel \/>/g)).toHaveLength(1)
  })

  it('the staff queue is drawn on the Superadmin page, where the staff walks open it', () => {
    expect(src('src/app/dashboard/superadmin/page.tsx')).toContain('<EtymePaymentsQueue embedded />')
    expect(src('src/app/dashboard/invoices/etyme-payments/page.tsx')).toContain('<EtymePaymentsQueue />')
  })

  it('every button and field the staff walks press is the queue’s own words', () => {
    expect(queue).toContain('aria-label={`Bank proof for ${x.number}`}')
    expect(queue).toContain('label={`Confirm ${x.number} against the bank’s proof`}')
    expect(queue).toContain('`${x.number} is paid.`')
    expect(queue).toContain('aria-label={`Refund amount for ${x.number}`}')
    expect(queue).toContain('aria-label={`Refund reason for ${x.number}`}')
    expect(queue).toContain('label={`Ask for a refund of ${x.number}`}')
    expect(queue).toContain("'Refund asked for. Another person approves it.'")
    expect(queue).toContain('You asked')
  })

  it('a second person is offered Approve refund only on a service invoice; a month invoice’s refund still reads that it waits on a ruling', () => {
    expect(queue).toContain("r.invoice.kind === 'SERVICE'")
    expect(queue).toContain('label="Approve refund"')
    expect(queue).toContain("act: 'APPROVE_REFUND'")
    expect(queue).toContain('Approval waits on a ruling')
  })
})

describe('the refund queue draws Approve only where the route takes it (decision 217 follow-up)', () => {
  it('the person who recorded the payment sees "You recorded this payment", never an Approve refund button', () => {
    const src = require('node:fs').readFileSync(require('node:path').join(process.cwd(), 'src/components/staff/etyme-payments-queue.tsx'), 'utf8') as string
    const recorded = src.indexOf('r.invoice.confirmedByPersonId === q.me')
    const approve = src.indexOf('label="Approve refund"')
    expect(recorded).toBeGreaterThan(-1)
    expect(recorded).toBeLessThan(approve)
    expect(src).toContain('You recorded this payment')
  })
  it('the queue reader carries who recorded each refunded invoice’s payment', () => {
    const src = require('node:fs').readFileSync(require('node:path').join(process.cwd(), 'src/lib/money/staff-payments-db.ts'), 'utf8') as string
    expect(src).toContain('invoice: x ? { ...head(x), confirmedByPersonId: x.confirmedByPersonId } : null')
  })
})
