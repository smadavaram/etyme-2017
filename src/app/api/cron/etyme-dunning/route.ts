import { NextRequest, NextResponse } from 'next/server'
import { reportError } from '@/lib/alerts'
import { cronAuthorized } from '@/lib/cron-auth'
import { runDunning, etymeFlowPausedFirms } from '@/lib/money/etyme-books-db'

/**
 * GET /api/cron/etyme-dunning
 *
 * Decision 177 (with 175's simpler bills): Etyme's own invoices to firms get
 * one reminder at the due date, once, with how to pay; nothing is charged.
 * Fifteen days past due, the firm's new flow is paused (`flowPaused`); the
 * run lists those firms. Paying the invoice lifts it.
 */
export async function GET(request: NextRequest) {
  if (!cronAuthorized(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  try {
    const now = new Date()
    const { sent } = await runDunning(now)
    const paused = await etymeFlowPausedFirms(now)
    return NextResponse.json({ data: { reminders: sent.length, paused: paused.length, says: `${sent.length} reminder${sent.length === 1 ? '' : 's'} sent; ${paused.length} firm${paused.length === 1 ? '' : 's'} with new flow paused.` } })
  } catch (err) {
    reportError('etyme-dunning', err)
    return NextResponse.json({ error: { code: 'INTERNAL', message: 'The reminders on Etyme’s invoices did not run.' } }, { status: 500 })
  }
}
