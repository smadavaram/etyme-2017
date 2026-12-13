import { NextRequest, NextResponse } from 'next/server'
import { reportingErrors } from '@/lib/alerts'
import { cronAuthorized } from '@/lib/cron-auth'
import { retryDueMail } from '@/lib/notify/mail-retry-queue'
import { passSays } from '@/lib/notify/mail-retry'

/**
 * GET /api/cron/retry-mail
 *
 * One pass of the mail retry rule (owner ruling 2026-12-13,
 * lib/notify/mail-retry): every email notice that did not leave and is due
 * for another try is sent again, once. One that fails its third new try is
 * given up on and becomes a card on its firm's decision queue; where no
 * card can be opened, Etyme's staff are told. Nothing is dropped quietly.
 *
 * The waits between tries (5 minutes, 30 minutes, 2 hours) are the soonest
 * a try may go. How soon after that one really goes is how often this
 * route is called: the daily run calls it once, and a timer that calls it
 * every few minutes keeps the waits to the minute. Safe to call as often
 * as wanted, and from two places at once: a notice is claimed before it is
 * tried.
 */
export const GET = reportingErrors('cron/retry-mail', async (request: NextRequest) => {
  if (!cronAuthorized(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const pass = await retryDueMail(new Date())
  return NextResponse.json({ data: { ...pass, summary: passSays(pass) } })
})
