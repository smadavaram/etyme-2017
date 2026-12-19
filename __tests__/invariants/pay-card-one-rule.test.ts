import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'fs'
import { join } from 'path'

/**
 * The chat's Pay card and the receipt screen pay by one rule (item 72).
 * The card's performer (`invoice_receipt.pay`) and POST
 * /api/invoices/:id/payments ask the same gate, write through the same one
 * payment function and tell the supplier the same way, so a payment made
 * from the chat and one made from the screen cannot differ. No other door
 * writes a payment row of its own.
 */
const ROOT = process.cwd()
const read = (f: string) => readFileSync(join(ROOT, f), 'utf8')
const between = (s: string, from: string, to: string) => s.slice(s.indexOf(from), s.indexOf(to, s.indexOf(from)))

const performers = read('src/lib/twin/performers.ts')
const card = between(performers, 'const payInvoiceReceipt: Performer = {', '// ── Telling people')
const route = read('src/app/api/invoices/[id]/payments/route.ts')
const match = read('src/lib/invoice-match.ts')
const cardGate = between(match, 'export async function mayPayInvoiceReceipt(', '\n}\n')

describe('one rule serves the chat Pay card and the receipt screen', () => {
  it('the Pay card is the performer the chat runs on a yes to pay', () => {
    expect(performers).toContain("'invoice_receipt.pay': payInvoiceReceipt,")
  })

  it('both ask the same gate before any money moves: the receipt state, then the three-way check', () => {
    expect(card).toContain('await mayPayInvoiceReceipt(c.entity.id)')
    expect(cardGate).toContain('receiptStateRefusal(inv)')
    expect(cardGate).toContain('payGate(inv, match)')
    expect(route).toContain('const byState = receiptStateRefusal(invoice)')
    expect(route).toContain('payGate(invoice, await matchInvoice(id))')
  })

  it('both write through the one payment function, inside a transaction, and never write a payment row themselves', () => {
    expect(card).toContain('await recordInvoicePayment(tx, {')
    expect(route).toMatch(/prisma\.\$transaction\(\(tx\) =>\s*recordInvoicePayment\(tx, \{/)
    for (const s of [card, route]) expect(s).not.toMatch(/\.payment\.create\(/)
  })

  it('both tell the supplier the same way, once the payment has committed', () => {
    expect(card).toContain('await emitInvoicePaid(paid,')
    expect(route).toContain('await emitInvoicePaid(recorded)')
  })

  it('a payment row is written only by the money functions, the cash-received door and the demo seeds', () => {
    const files: string[] = []
    const walk = (d: string) => { for (const n of readdirSync(d)) { const p = join(d, n); if (statSync(p).isDirectory()) walk(p); else if (/\.tsx?$/.test(n)) files.push(p) } }
    walk(join(ROOT, 'src'))
    const writers = files.filter((f) => /\.payment\.create\(/.test(readFileSync(f, 'utf8'))).map((f) => f.slice(ROOT.length + 1)).sort()
    expect(writers).toEqual([
      'src/app/api/ar/payments/route.ts', // cash a seller receives, keyed against its own bill
      'src/lib/demo-placement.ts',
      'src/lib/money/invoice-payment.ts', // recordInvoicePayment: the screen and the chat's Pay card
      'src/lib/money/keyed-payment.ts', // recordKeyedPayment: a typed-in receipt, from every door
      'src/lib/seed-programmes.ts',
      'src/lib/seed-world.ts',
    ])
  })
})
