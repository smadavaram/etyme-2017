import { describe, it, expect } from 'vitest'
import { billPageView, type BillPageInput } from '@/lib/notify/bill-letter'
import { billPdf, billPdfFileName, billPdfLines, confirmByPhoneSays } from '@/lib/notify/bill-pdf'
import { PAY_TO_BEING_CONFIRMED, PAY_TO_NONE } from '@/lib/money/pay-to-words'

/**
 * Duet package 1 (docs/plans/duet-brief-2026-12-12.md): a bill as a PDF
 * for a client not on Etyme, printed from the same bill page view and the
 * same money words as the bill's own page, with the pay-to line and the
 * sentence the Owner asked for (CLAUDE.md, 2026-11-17 → 92).
 */

const NOW = new Date('2026-12-12T12:00:00Z')

const input = (over: Partial<BillPageInput> = {}): BillPageInput => ({
  supplierName: 'Corvane Staffing',
  clientName: 'Larchmont Foods',
  clientOnEtyme: false,
  invoiceId: 'inv1',
  number: 'INV-1042',
  status: 'SENT',
  total: 4200,
  paid: 0,
  currency: 'USD',
  periodStart: new Date('2026-11-30T00:00:00Z'),
  periodEnd: new Date('2026-12-06T00:00:00Z'),
  dueAt: new Date('2027-01-05T00:00:00Z'),
  lines: [{
    hours: 40, rateCents: 10500, amountCents: 420000, description: null, personName: 'Dana Whitfield',
    week: { start: new Date('2026-11-30T00:00:00Z'), end: new Date('2026-12-06T00:00:00Z') },
    expense: false, milestone: false,
  }],
  weeks: [{ person: 'Dana Whitfield', start: new Date('2026-11-30T00:00:00Z'), end: new Date('2026-12-06T00:00:00Z'), hours: 40, signedAt: new Date('2026-12-07T00:00:00Z'), signer: 'Rae Collins', byEmail: false }],
  signedBy: 'Larchmont Foods',
  remit: { legalName: 'Corvane Staffing LLC', paymentMethod: 'ACH', bankName: 'Bellrock Bank', accountLast4: '000123004421' },
  ...over,
})

const text = (bytes: Uint8Array) => Buffer.from(bytes).toString('latin1')

describe('a bill prints as a PDF from the same words as its page', () => {
  it('the PDF names the bill, both firms, the period, the due day and the total exactly as the bill page says them', () => {
    const view = billPageView(input(), NOW)
    const lines = billPdfLines(view, { payerOnEtyme: false }).join('\n')
    expect(lines).toContain('Invoice INV-1042')
    expect(lines).toContain('From: Corvane Staffing')
    expect(lines).toContain('To: Larchmont Foods')
    expect(lines).toContain(view.period)
    expect(lines).toContain(view.due)
    expect(lines).toContain(`Total: ${view.total}`)
  })

  it('each line of the bill prints its person, week, hours, rate and amount in the page’s own money words', () => {
    const view = billPageView(input(), NOW)
    const lines = billPdfLines(view, { payerOnEtyme: false })
    const row = lines.find((l) => l.includes('Dana Whitfield') && l.includes(view.lines[0].amount))
    expect(row, lines.join('\n')).toBeDefined()
    expect(row).toContain(String(view.lines[0].hours))
    expect(row).toContain(view.lines[0].rate!)
  })

  it('the pay-to line prints the checked account by its last four digits only, never more', () => {
    const view = billPageView(input(), NOW)
    const lines = billPdfLines(view, { payerOnEtyme: false }).join('\n')
    expect(lines).toContain('Pay to: Corvane Staffing LLC')
    expect(lines).toContain('Bellrock Bank')
    expect(lines).toContain('ending 4421')
    expect(lines).not.toContain('000123004421')
    expect(lines).not.toContain('123004421')
  })

  it('a bill to a client not on Etyme tells it to confirm the details with the supplier by phone before its first payment', () => {
    const view = billPageView(input(), NOW)
    const lines = billPdfLines(view, { payerOnEtyme: false })
    expect(confirmByPhoneSays('Corvane Staffing')).toBe('Confirm these details with Corvane Staffing by phone before your first payment.')
    expect(lines).toContain(confirmByPhoneSays('Corvane Staffing'))
  })

  it('a bill to a client on Etyme prints the account without the phone sentence', () => {
    const view = billPageView(input({ clientOnEtyme: true }), NOW)
    const lines = billPdfLines(view, { payerOnEtyme: true })
    expect(lines.join('\n')).toContain('ending 4421')
    expect(lines).not.toContain(confirmByPhoneSays('Corvane Staffing'))
  })

  it('while the firm’s payment details are unchecked, no account prints and the PDF says they are being confirmed', () => {
    const view = billPageView(input({ remit: null, remitConfirming: true }), NOW)
    const lines = billPdfLines(view, { payerOnEtyme: false })
    expect(lines).toContain(PAY_TO_BEING_CONFIRMED)
    expect(lines.join('\n')).not.toContain('Pay to:')
    expect(lines).not.toContain(confirmByPhoneSays('Corvane Staffing'))
  })

  it('with no payment details at all, the PDF says so and prints no account', () => {
    const view = billPageView(input({ remit: null }), NOW)
    const lines = billPdfLines(view, { payerOnEtyme: false })
    expect(lines).toContain(PAY_TO_NONE)
    expect(lines.join('\n')).not.toContain('Pay to:')
  })

  it('the file is a real PDF: it starts with the PDF header, ends with its end mark and carries the bill’s words', () => {
    const view = billPageView(input(), NOW)
    const bytes = billPdf(view, { payerOnEtyme: false })
    const t = text(bytes)
    expect(t.startsWith('%PDF-1.4')).toBe(true)
    expect(t.trimEnd().endsWith('%%EOF')).toBe(true)
    expect(t).toContain('/Type /Catalog')
    expect(t).toContain('Invoice INV-1042')
  })

  it('the cross-reference table points at each object exactly where it starts, so a reader can open the file', () => {
    const bytes = billPdf(billPageView(input(), NOW), { payerOnEtyme: false })
    const t = text(bytes)
    const start = Number(/startxref\s+(\d+)/.exec(t)![1])
    expect(t.slice(start, start + 4)).toBe('xref')
    const offsets = [...t.slice(start).matchAll(/^(\d{10}) 00000 n\s*$/gm)].map((m) => Number(m[1]))
    expect(offsets.length).toBeGreaterThan(3)
    offsets.forEach((o, i) => expect(t.slice(o, o + `${i + 1} 0 obj`.length)).toBe(`${i + 1} 0 obj`))
  })

  it('a long bill runs onto more pages rather than off the bottom of the first', () => {
    const many = Array.from({ length: 120 }, (_, k) => ({
      hours: 8, rateCents: 10000, amountCents: 80000, description: `Milestone ${k + 1}`, personName: null,
      week: null, expense: false, milestone: true,
    }))
    const t = text(billPdf(billPageView(input({ lines: many }), NOW), { payerOnEtyme: false }))
    const pages = (t.match(/\/Type \/Page\b(?!s)/g) ?? []).length
    expect(pages).toBeGreaterThan(1)
    expect(t).toContain(`/Count ${pages}`)
  })

  it('brackets and backslashes in a name cannot break the file, and letters outside the PDF font print as a plain question mark', () => {
    const t = text(billPdf(billPageView(input({ supplierName: 'Corvane (East) \\ Staffing 株式会社' }), NOW), { payerOnEtyme: false }))
    expect(t).toContain('Corvane \\(East\\) \\\\ Staffing ????')
  })

  it('the file is named for the bill, with nothing in the name that a file system refuses', () => {
    expect(billPdfFileName('INV-1042')).toBe('Invoice-INV-1042.pdf')
    expect(billPdfFileName('INV/10:42')).toBe('Invoice-INV-10-42.pdf')
  })
})
