import { describe, it, expect } from 'vitest'
import { sendWaitsSays } from '@/lib/money/send-waits'

const raised = { status: 'ISSUED', direction: 'RECEIVABLE', lineCount: 2, matched: true as boolean | null, permissions: ['invoices.issue'] as string[] | null }

describe('why a raised bill offers no Send button', () => {
  it('a raised bill that matches, read by a seat that sends bills, needs no sentence because Send is there', () => {
    expect(sendWaitsSays(raised)).toBeNull()
  })

  it('a raised bill with no lines says it has nothing to send and that it is voided and billed again', () => {
    const says = sendWaitsSays({ ...raised, lineCount: 0, matched: false })
    expect(says).toContain('no lines')
    expect(says).toContain('Void it')
  })

  it('a draft bill with no lines says the same, so a draft is never left with a bare icon', () => {
    expect(sendWaitsSays({ ...raised, status: 'DRAFT', lineCount: 0, matched: null })).toContain('no lines')
  })

  it('a raised bill that does not match its signed timesheets points to the checks below', () => {
    expect(sendWaitsSays({ ...raised, matched: false })).toContain('does not match its signed timesheets')
  })

  it('a seat that does not send bills is told that a seat that sends bills sends it', () => {
    expect(sendWaitsSays({ ...raised, permissions: ['invoices.read'] })).toContain('A seat that sends bills sends it')
  })

  it('a seat reading another company\u2019s book is not offered Send and is told so', () => {
    expect(sendWaitsSays({ ...raised, readingInASeat: true })).toContain('A seat that sends bills sends it')
  })

  it('nothing is said while the seat\u2019s permissions are still being read', () => {
    expect(sendWaitsSays({ ...raised, lineCount: 0, permissions: null })).toBeNull()
  })

  it('a bill already sent needs no sentence about Send', () => {
    expect(sendWaitsSays({ ...raised, status: 'SUBMITTED', lineCount: 0 })).toBeNull()
  })

  it('an invoice receipt from a supplier is never offered Send, so nothing is said about it', () => {
    expect(sendWaitsSays({ ...raised, direction: 'PAYABLE', lineCount: 0 })).toBeNull()
  })
})
