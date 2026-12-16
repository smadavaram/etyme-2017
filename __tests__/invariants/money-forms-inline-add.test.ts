import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expenseOnDraftRefusal, RECORDED_NOT_STARTED } from '@/lib/money/expense-on-draft'
import { INVITED_NAMED_ON_ACCEPT, RECORDED_RECEIPT_WAITS, invitedNotMemberSays, mayInviteCommissionPayee, mayRecordPlacementInline } from '@/lib/money/inline-placement'

/**
 * D-007 rows 5 to 8 (decision 151, 2026-12-03): "+ Add" on Add expense,
 * on the invoice receipt and beside a commission's payee. Each form opens
 * the existing create form in place, and never chooses what its own save
 * would refuse.
 */

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')
const expensesPage = read('src/app/dashboard/expenses/page.tsx')
const receiptForm = read('src/app/dashboard/ap/receipt-form.tsx')
const commissionPanel = read('src/app/dashboard/contracts/commission-panel.tsx')
const expensesRoute = read('src/app/api/expenses/route.ts')
const commissionsRoute = read('src/app/api/contracts/[id]/commissions/route.ts')
const commissionWrite = read('src/lib/money/commission-write.ts')

describe('Record a placement is one form, opened from wherever a placement is picked', () => {
  it('Record a placement lives in its own file and the Contracts page draws it from there', () => {
    expect(read('src/app/dashboard/contracts/record-placement-modal.tsx')).toContain('export function RecordPlacementModal(')
    const contracts = read('src/app/dashboard/contracts/page.tsx')
    expect(contracts).toContain("import { RecordPlacementModal, type StepLink } from './record-placement-modal'")
    expect(contracts).not.toContain('function RecordPlacementModal(')
  })

  it('+ Add to record a placement is drawn only for a seat that may write contracts, in its own firm’s book', () => {
    expect(mayRecordPlacementInline(['assignments.write'], false)).toBe(true)
    expect(mayRecordPlacementInline(['invoices.read'], false)).toBe(false)
    expect(mayRecordPlacementInline(['assignments.write'], true)).toBe(false)
  })
})

describe('Add expense: + Add beside Consultant (D-007 row 5)', () => {
  it('+ Add beside Consultant opens Record a placement in place, over the expense form', () => {
    expect(expensesPage).toContain("import { RecordPlacementModal } from '../contracts/record-placement-modal'")
    expect(expensesPage).toContain('mayRecordPlacementInline(session.permissions, false)')
    expect(expensesPage).toContain('layer="z-[60]"')
  })

  it('a placement recorded from Add expense is never chosen, and the form says an expense is filed once it starts', () => {
    expect(RECORDED_NOT_STARTED).toBe('Recorded. An expense is filed once the placement starts.')
    expect(expensesPage).toContain('onCreated={() => { setRecording(false); setRecorded(RECORDED_NOT_STARTED) }}')
    // The picker offers only placements that have started: live, or ended within the grace days. Never a draft.
    expect(expensesPage).toContain("for (const state of ['IN_PROGRESS', 'ENDED'])")
    expect(expensesPage).not.toMatch(/state=DRAFT/)
  })

  it('an expense on a placement that has not started is refused in a sentence naming her', () => {
    expect(expenseOnDraftRefusal('DRAFT', 'Priya Rao')).toBe('Priya Rao’s placement has not started yet. An expense is filed once the placement starts.')
    expect(expenseOnDraftRefusal('DRAFT', null)).toBe('This placement has not started yet. An expense is filed once the placement starts.')
    expect(expenseOnDraftRefusal('IN_PROGRESS', 'Priya Rao')).toBeNull()
  })

  it('both expense doors write the refusal to the access log before they send it', () => {
    const refusals = expensesRoute.split("code: 'NOT_STARTED'")
    expect(refusals.length).toBe(3)
    for (const before of refusals.slice(0, 2)) {
      const tail = before.slice(before.lastIndexOf("=== 'DRAFT'"))
      expect(tail).toContain('await recordRefusal(')
    }
  })
})

describe('Invoice receipt: + Add beside Supplier and who the invoice is for (D-007 rows 6 and 7)', () => {
  it('+ Add beside Supplier and beside the line opens Record a placement in place', () => {
    expect(receiptForm).toContain("import { RecordPlacementModal } from '../contracts/record-placement-modal'")
    expect(receiptForm.match(/\{mayRecord && \(/g)?.length).toBe(2)
    expect(receiptForm).toContain("mayRecordPlacementInline(session.permissions, books !== 'own' && session.seat != null)")
  })

  it('after a placement is recorded, the receipt form chooses nothing and says it can be entered once the week is accepted', () => {
    expect(RECORDED_RECEIPT_WAITS).toBe('Recorded. The invoice receipt can be entered once the week is accepted.')
    const created = receiptForm.slice(receiptForm.indexOf('onCreated={() => {'), receiptForm.indexOf('onCreated={() => {') + 160)
    expect(created).toContain('setRecorded(RECORDED_RECEIPT_WAITS)')
    expect(created).not.toContain('setSupplierId')
    expect(created).not.toContain('setBuyId')
  })
})

describe('Commission payee: + Add invites a teammate, who earns only after she accepts (D-007 row 8)', () => {
  it('+ Add beside Who earns it is drawn only for a seat that may invite and may set commissions', () => {
    expect(mayInviteCommissionPayee(['team.manage'], true)).toBe(true)
    expect(mayInviteCommissionPayee(['team.manage'], false)).toBe(false)
    expect(mayInviteCommissionPayee([], true)).toBe(false)
    expect(commissionPanel).toContain('mayInviteCommissionPayee(session.permissions, data.mayEdit)')
  })

  it('+ Add opens Invite teammate in place, and after the invite the panel says she can be named once she accepts', () => {
    expect(commissionPanel).toContain("import { InviteTeammate } from '@/components/invite-teammate'")
    expect(INVITED_NAMED_ON_ACCEPT).toBe('Invited. They can be named here once they accept the invitation.')
    const invited = commissionPanel.slice(commissionPanel.indexOf('<InviteTeammate'), commissionPanel.indexOf('<InviteTeammate') + 200)
    expect(invited).toContain('INVITED_NAMED_ON_ACCEPT')
    expect(invited).not.toContain('earnedById')
  })

  it('a teammate invited and not yet accepted is never offered as a payee, and naming one is refused in a sentence', () => {
    expect(commissionsRoute).toContain('invitedAt: null')
    expect(commissionWrite).toContain('invitedNotMemberSays(earner.name)')
    expect(invitedNotMemberSays('Marisol Quintero')).toBe('Marisol Quintero is invited, not a member yet. They can be named once they accept the invitation.')
  })
})
