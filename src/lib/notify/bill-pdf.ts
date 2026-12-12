import type { BillPageView } from '@/lib/notify/bill-letter'
import { PAY_TO_BEING_CONFIRMED, PAY_TO_NONE } from '@/lib/money/pay-to-words'

/**
 * A bill as a PDF, for a client not on Etyme (Duet package 1,
 * docs/plans/duet-brief-2026-12-12.md).
 *
 * Printed from the bill page view (`billPageView`, lib/notify/bill-letter):
 * every figure on it is a string that view already formatted with the one
 * money formatter, so the PDF, the bill's page and the letter say the same
 * thing. Nothing here does arithmetic on money.
 *
 * The pay-to block is the view's `remit`, which is the row `payToOnBill`
 * returns (lib/money/pay-to): checked, never an older or unchecked one,
 * and the account as its last four digits. A client not on Etyme is told to
 * confirm the details by phone before its first payment (CLAUDE.md, Owner's
 * answers 2026-11-17 → 92).
 *
 * The file is a plain PDF 1.4 written by hand: one built-in font, text
 * only, no library. A bill is a page of lines; a dependency for that would
 * be more code than the page.
 */

export interface BillPdfFacts {
  /** The paying firm is on Etyme. Off Etyme it is told to confirm the account by phone. */
  payerOnEtyme: boolean
}

/** The Owner's sentence, word for word, under the account on a bill to a client not on Etyme. */
export function confirmByPhoneSays(supplierName: string): string {
  return `Confirm these details with ${supplierName} by phone before your first payment.`
}

/** The bill's lines of text, top to bottom, as the PDF prints them. */
export function billPdfLines(view: BillPageView, facts: BillPdfFacts): string[] {
  const out: string[] = [
    `Invoice ${view.number}`,
    '',
    `From: ${view.supplierName}`,
    `To: ${view.clientName}`,
    `Period: ${view.period}`,
    `Status: ${view.status}`,
    `Due: ${view.due}`,
    `Total: ${view.total}`,
    '',
    'What this bill is for',
  ]
  for (const l of view.lines) {
    const who = l.person ? `${l.person}, ${l.what}` : l.what
    const how = l.hours != null && l.rate ? `${l.hours} hours at ${l.rate}` : l.hours != null ? `${l.hours} hours` : null
    out.push(`  ${who}: ${how ? `${how}, ` : ''}${l.amount}`)
  }
  if (view.weeks.length) {
    out.push('', 'The weeks behind it')
    for (const w of view.weeks) out.push(`  ${w.person}, ${w.week}: ${w.hours} hours. ${w.signed}`)
  }
  if (view.builtFrom) out.push('', view.builtFrom)

  out.push('', 'How to pay')
  if (view.remit) {
    out.push(`Pay to: ${view.remit.payTo}`)
    out.push(`Method: ${view.remit.method}`)
    if (view.remit.bank) out.push(`Bank: ${view.remit.bank}`)
    if (view.remit.account) out.push(`Account: ${view.remit.account}`)
    if (!facts.payerOnEtyme) out.push(confirmByPhoneSays(view.supplierName))
  } else {
    out.push(view.remitConfirming ? PAY_TO_BEING_CONFIRMED : PAY_TO_NONE)
  }
  return out
}

/** A file name for the bill, with nothing in it a file system refuses. */
export function billPdfFileName(number: string): string {
  return `Invoice-${number.replace(/[^A-Za-z0-9._-]+/g, '-')}.pdf`
}

/** The bill as the bytes of a PDF file. */
export function billPdf(view: BillPageView, facts: BillPdfFacts): Uint8Array {
  return pdfOfLines(`Invoice ${view.number}`, billPdfLines(view, facts))
}

// ── The file ──────────────────────────────────────────────────────────

const PAGE_W = 612 // US Letter, in points
const PAGE_H = 792
const MARGIN = 54
const SIZE = 10
const LEADING = 14
const WRAP = 92 // characters of 10pt Helvetica across the page, give or take
const PER_PAGE = Math.floor((PAGE_H - 2 * MARGIN) / LEADING)

/** Curly quotes and dashes to their plain forms; anything else outside the font's set prints as "?". */
function plain(s: string): string {
  return s
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/…/g, '...')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '?')
}

/** A string as the inside of a PDF literal string. */
function literal(s: string): string {
  return plain(s).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)')
}

function wrap(line: string): string[] {
  if (line.length <= WRAP) return [line]
  const indent = /^\s*/.exec(line)![0] + '  '
  const out: string[] = []
  let rest = line
  while (rest.length > WRAP) {
    let cut = rest.lastIndexOf(' ', WRAP)
    if (cut <= indent.length) cut = WRAP
    out.push(rest.slice(0, cut))
    rest = indent + rest.slice(cut).trimStart()
  }
  out.push(rest)
  return out
}

function pdfOfLines(title: string, lines: string[]): Uint8Array {
  const all = lines.flatMap(wrap)
  const pages: string[][] = []
  for (let i = 0; i < all.length; i += PER_PAGE) pages.push(all.slice(i, i + PER_PAGE))
  if (pages.length === 0) pages.push([])

  // Objects 1 catalog, 2 pages, 3 font, 4 info, then a page and its contents for each page.
  const objects: string[] = []
  const pageIds = pages.map((_, i) => 5 + i * 2)
  objects[1] = '<< /Type /Catalog /Pages 2 0 R >>'
  objects[2] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pages.length} >>`
  objects[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'
  objects[4] = `<< /Title (${literal(title)}) /Producer (Etyme) >>`
  pages.forEach((page, i) => {
    const id = pageIds[i]
    const body = [
      'BT',
      `/F1 ${SIZE} Tf`,
      `${LEADING} TL`,
      `${MARGIN} ${PAGE_H - MARGIN} Td`,
      ...page.map((l, k) => `${k === 0 ? '' : 'T* '}(${literal(l)}) Tj`),
      'ET',
    ].join('\n')
    objects[id] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << /F1 3 0 R >> >> /Contents ${id + 1} 0 R >>`
    objects[id + 1] = `<< /Length ${Buffer.byteLength(body, 'latin1')} >>\nstream\n${body}\nendstream`
  })

  let file = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n'
  const offsets: number[] = []
  for (let n = 1; n < objects.length; n++) {
    offsets[n] = Buffer.byteLength(file, 'latin1')
    file += `${n} 0 obj\n${objects[n]}\nendobj\n`
  }
  const xref = Buffer.byteLength(file, 'latin1')
  file += `xref\n0 ${objects.length}\n0000000000 65535 f \n`
  for (let n = 1; n < objects.length; n++) file += `${String(offsets[n]).padStart(10, '0')} 00000 n \n`
  file += `trailer\n<< /Size ${objects.length} /Root 1 0 R /Info 4 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  return new Uint8Array(Buffer.from(file, 'latin1'))
}
