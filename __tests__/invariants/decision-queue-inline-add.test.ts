import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { mayAddCompanyToDecision } from '@/app/dashboard/decisions/company-add'

/** D-007 row 21: "+ Add" beside the decision queue's link-a-record picker. */

const queue = readFileSync(join(process.cwd(), 'src/app/dashboard/decisions/queue.tsx'), 'utf8')
const BOTH = ['vendors.manage', 'assignments.write']

describe('+ Add on the decision queue’s link-a-record picker', () => {
  it('+ Add shows only when the kind of record chosen is a company', () => {
    expect(mayAddCompanyToDecision({ linkType: 'Company', mayOpen: true, permissions: BOTH })).toBe(true)
    for (const t of ['', 'SellContract', 'Person', 'Invoice', 'VendorBill']) {
      expect(mayAddCompanyToDecision({ linkType: t, mayOpen: true, permissions: BOTH })).toBe(false)
    }
  })

  it('+ Add is not shown to a seat that may not open a decision, even one holding both company permissions', () => {
    expect(mayAddCompanyToDecision({ linkType: 'Company', mayOpen: false, permissions: ['*'] })).toBe(false)
  })

  it('+ Add is not shown to an Owner or Admin who lacks either create route’s permission, because one of the answers offered would be refused', () => {
    expect(mayAddCompanyToDecision({ linkType: 'Company', mayOpen: true, permissions: ['vendors.manage'] })).toBe(false)
    expect(mayAddCompanyToDecision({ linkType: 'Company', mayOpen: true, permissions: ['assignments.write'] })).toBe(false)
    expect(mayAddCompanyToDecision({ linkType: 'Company', mayOpen: true, permissions: [] })).toBe(false)
    expect(mayAddCompanyToDecision({ linkType: 'Company', mayOpen: true, permissions: ['*'] })).toBe(true)
  })

  it('the picker opens Add company with the queue’s own gate, re-reads the records and chooses the company added', () => {
    expect(queue).toContain('field="ANY_COMPANY"')
    expect(queue).toContain('allowed={mayAddCompany}')
    expect(queue).toContain('setReread((n) => n + 1)')
    expect(queue).toContain('addLink(made.id, made)')
  })
})
