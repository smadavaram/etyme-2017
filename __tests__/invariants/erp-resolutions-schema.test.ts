import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'

/**
 * Records 198, 203 and 205: the columns the ERP-style resolutions stand on,
 * read from the schema. The rules that use them live in lib/money.
 */

const schema = readFileSync(join(process.cwd(), 'prisma/schema.prisma'), 'utf8')

function body(name: string): string {
  const m = schema.match(new RegExp(`^model ${name} \\{([\\s\\S]*?)^\\}`, 'm'))
  expect(m, `model ${name} should exist`).not.toBeNull()
  return m![1]
}

describe('the ERP-style resolutions in the schema', () => {
  it('a bill line carries the service period it covers, and one day is billed once per sell line', () => {
    const b = body('InvoiceLine')
    expect(b).toMatch(/servicePeriodStart\s+DateTime\?\s+@db\.Date/)
    expect(b).toMatch(/servicePeriodEnd\s+DateTime\?\s+@db\.Date/)
    expect(b).toContain('@@unique([timesheetId, sellContractId, servicePeriodStart])')
    expect(b).not.toMatch(/@@unique\(\[timesheetId, sellContractId\]\)/)
  })

  it('a company keeps the last closed month, and every close and reopen is logged with who and when', () => {
    expect(body('Company')).toMatch(/booksClosedThrough\s+DateTime\?\s+@db\.Date/)
    const log = body('PostingPeriodEvent')
    for (const f of ['companyId', 'action', 'closedThrough', 'previousClosedThrough', 'byId', 'reason', 'createdAt']) {
      expect(log, f).toContain(f)
    }
  })

  it('an invoice receipt can carry a payment block with its reason, and who released it and when', () => {
    const b = body('VendorBill')
    for (const f of ['paymentBlockReason', 'paymentBlockedAt', 'paymentBlockReleasedById', 'paymentBlockReleasedAt']) {
      expect(b, f).toContain(f)
    }
  })

  it('a payment run has a run date and a next run date, and an item left out says why and who left it out', () => {
    expect(body('PaymentRun')).toMatch(/nextRunDate\s+DateTime\?/)
    const item = body('PaymentRunItem')
    for (const f of ['excludedReason', 'excludedById', 'excludedAt']) expect(item, f).toContain(f)
  })

  it('a company keeps its own expense types, each with an account defaulting to 5200', () => {
    const b = body('ExpenseType')
    expect(b).toMatch(/glAccount\s+String\s+@default\("5200"\)/)
    for (const f of ['name', 'receiptRequiredAboveCents', 'capCents', 'rateCents', 'billableDefault', 'taxable', 'active']) {
      expect(b, f).toContain(f)
    }
    expect(b).toContain('@@unique([companyId, name])')
  })

  it('an expense billed to a client is paid back when the client pays by default, and one not billed on approval', () => {
    const c = body('Company')
    expect(c).toMatch(/expenseRepayBillable\s+String\s+@default\("WHEN_CLIENT_PAYS"\)/)
    expect(c).toMatch(/expenseRepayNonBillable\s+String\s+@default\("ON_APPROVAL"\)/)
  })

  it('a company chooses its payment path for suppliers and for payroll', () => {
    const c = body('Company')
    expect(c).toMatch(/paymentPathVendor\s+String\s+@default\("ETYME_FILE"\)/)
    expect(c).toMatch(/paymentPathPayroll\s+String\s+@default\("ETYME_FILE"\)/)
  })
})
