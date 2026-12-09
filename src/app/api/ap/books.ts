import { NextRequest, NextResponse } from 'next/server'
import { noteMoneyRead, type Books } from '@/lib/money/seated-books'
import { ownerView, journalView, grirBalance } from '@/lib/money/ledger-views'

/**
 * GET /api/ap?view=books|journal&month=YYYY-MM
 *
 * The Reports page's Books and Journal tabs (records 196, 197), behind the
 * AP route's own door. Books is the owner's plain view: earned, owed,
 * margin. Journal is the accountant's: every entry and its assignment, and
 * the month-end GR/IR balance.
 *
 * A firm that sells reads either only where it may see cost beside
 * revenue (margin). A client reads its own Journal, never Books: a
 * client's Reports never shows a margin.
 */
export async function booksAnswer(
  request: NextRequest,
  reading: Books,
  view: 'books' | 'journal',
  bothSides: boolean,
  isClient: boolean
) {
  if (view === 'books' && isClient) {
    return NextResponse.json({ error: { code: 'FORBIDDEN', message: 'A client’s Reports show what it owes its suppliers, never a margin. Open the Journal tab.' } }, { status: 403 })
  }
  if (!isClient && !bothSides) {
    return NextResponse.json({ error: { code: 'FORBIDDEN', message: 'The books show cost beside revenue, which is margin. Ask your Owner for Finance to read them.' } }, { status: 403 })
  }
  const { from, to, label } = monthOf(request.nextUrl.searchParams.get('month'))
  noteMoneyRead(reading, view === 'books' ? 'Books read' : 'Journal read')
  if (view === 'books') {
    return NextResponse.json({ data: { month: label, currencies: await ownerView(reading.companyId, from, to) } })
  }
  const [entries, grir] = await Promise.all([journalView(reading.companyId, from, to), grirBalance(reading.companyId, to)])
  return NextResponse.json({ data: { month: label, entries, grir } })
}

/** The calendar month asked for, else this one. */
export function monthOf(asked: string | null, now = new Date()): { from: Date; to: Date; label: string } {
  const m = asked && /^\d{4}-(0[1-9]|1[0-2])$/.test(asked) ? asked : now.toISOString().slice(0, 7)
  const [y, mo] = m.split('-').map(Number)
  return { from: new Date(Date.UTC(y, mo - 1, 1)), to: new Date(Date.UTC(y, mo, 1)), label: m }
}
