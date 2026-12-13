import { prisma } from '@/lib/db'
import { routeFor, attemptDelivery, type Recipient } from '@/lib/notification-delivery'
import { worthAnotherTry } from '@/lib/notify/mail-retry'
import { configuredSenders } from '@/lib/senders'
import { reportError } from '@/lib/alerts'
import { mailedUrl } from '@/lib/app-url'
import { ASK_ETYME_HREF } from '@/lib/nav-table'

/**
 * Central notification creator. Used by APIs and cron jobs to create
 * typed notifications with proper routing.
 *
 * CLAUDE.md: "Anything the system does unprompted writes an AutomationLog row"
 * This helper creates the notification record. AutomationLog is separate —
 * callers that are automations must write their own AutomationLog entry.
 *
 * Fire-and-forget pattern — matches logAccess in src/lib/access-log.ts.
 * Never blocks the caller and never throws. A failure is never only a
 * console line: the notice is kept as a FAILED row with the reason where
 * one can be written at all, and staff are told through `reportError`.
 *
 * The in-app row is written first and always. If the caller asked for the
 * message to leave the building as well, delivery is attempted afterwards
 * and the outcome is written back to the same row — so a notification is
 * never left claiming a channel it did not travel on. See
 * src/lib/notification-delivery.ts for why that distinction is worth the
 * extra write.
 */

export type NotificationType =
  | 'SUBMISSION'
  | 'TIMESHEET'
  | 'INVOICE'
  | 'EXPENSE'
  | 'CONTRACT'
  | 'ROLLOFF'
  | 'CONVERSATION'
  | 'SYSTEM'
  | 'CYCLE_DUE'
  | 'VISA_EXPIRY'
  | 'INTERVIEW'
  | 'MATCH_READY'
  /**
   * A person's stay on a firm's bench: renewed, about to end, ended, a
   * hold taken back. These were filed under SUBMISSION, so the bench
   * desk found them among submissions it had made and the filter could
   * not separate them (bench tester, 2026-10-03).
   */
  | 'BENCH'

export type NotificationChannel = 'IN_APP' | 'EMAIL' | 'TEAMS'

export interface NotifyParams {
  /** Who receives the notification */
  personId: string
  /** Company context (for filtering, routing to Teams channels) */
  companyId?: string
  /** Notification type — drives icon, chip color, and routing rules */
  type: NotificationType
  /** One-line summary shown in the bell dropdown and notification list */
  title: string
  /** Detail text — truncated in the dropdown, full in the notifications page */
  body: string
  /** The entity this notification is about — used for click-to-navigate */
  entityId?: string
  /** Delivery channel. Defaults to IN_APP. */
  channel?: NotificationChannel
  /** Structured metadata (petitionId, cycleId, deep links, template variables) */
  data?: Record<string, unknown>
}

/**
 * Create a single notification. Fire-and-forget — do not await in callers.
 *
 * Usage:
 *   notify({
 *     personId: consultant.id,
 *     companyId: company.id,
 *     type: 'SUBMISSION',
 *     title: 'New submission received',
 *     body: `${person.name} submitted to ${requirement.title}`,
 *     entityId: submission.id,
 *   })
 *
 * Returns a Promise that resolves to the created notification, or null on failure.
 * Callers should NOT await this — let it run in the background.
 */
export function notify(params: NotifyParams): Promise<{ id: string } | null> {
  const {
    personId,
    companyId,
    type,
    title,
    body,
    entityId,
    channel = 'IN_APP',
    data,
  } = params

  return writeOne(params).then((created) => {
    if (created && channel !== 'IN_APP') {
      // Not awaited: the caller wanted a notification written, not a
      // round trip to an email provider. The row already exists, so a
      // slow or dead sender delays only the delivery status.
      void deliver(created.id, personId, companyId ?? null, title, body, pageOf(type, entityId ?? null, data))
    }
    return created
  })
}

/**
 * The page a notice opens, outside the app as well as in it. A caller
 * that names the page in `data.href` has said where the reader acts, so
 * the email link and the Teams button go there too, rather than to the
 * type's general list. Anything that is not a path inside the app is
 * ignored, so a notice can never carry a link off the site.
 */
export function pageOf(type: string, entityId: string | null, data?: Record<string, unknown>): string {
  const href = data?.href
  // A notice written before the Notifications page was deleted may still
  // name it; it opens Ask Etyme, where its notices are read now.
  if (typeof href === 'string' && /^\/dashboard\/notifications(\/|\?|$)/.test(href)) return ASK_ETYME_HREF
  if (typeof href === 'string' && /^\/dashboard(\/|\?|$)/.test(href) && !href.includes('//')) return href
  return notificationHref(type, entityId)
}

/** The row `notify` writes for one notice — the one shape, used by both doors. */
function rowFor(n: NotifyParams) {
  const channel = n.channel ?? 'IN_APP'
  return {
    personId: n.personId,
    companyId: n.companyId ?? null,
    type: n.type,
    title: n.title,
    body: n.body,
    entityId: n.entityId ?? null,
    data: (n.data as any) ?? undefined,
    channel,
    status: 'UNREAD' as const,
    // In-app is delivered by being written. Anything else is a claim
    // until something proves it, so it starts as PENDING.
    deliveryState: channel === 'IN_APP' ? 'SENT' : 'PENDING',
    deliveryNote: channel === 'IN_APP' ? 'Shown in the app' : null,
    deliveredAt: channel === 'IN_APP' ? new Date() : null,
  }
}

function reasonOf(err: unknown): string {
  const text = err instanceof Error ? err.message : String(err)
  return (text || 'Unknown error').slice(0, 200)
}

/**
 * Write one notice, and never lose it quietly.
 *
 * The full row first. If that cannot be written — a company that no
 * longer exists, data the database refuses — a plain row is written in
 * its place: the person, the title and the body, marked FAILED with the
 * reason, so the person still sees the notice and support can see why it
 * arrived without its details. If even that cannot be written, staff are
 * told, because there is no row left to say so.
 *
 * Returns the full row's id, or null when the full row was not written.
 */
async function writeOne(n: NotifyParams): Promise<{ id: string } | null> {
  try {
    return await prisma.notification.create({ data: rowFor(n), select: { id: true } })
  } catch (err) {
    console.error(`[Notify] Failed to create ${n.type} notification for person ${n.personId}:`, err)
    await recordFailed(n, err)
    return null
  }
}

/**
 * The plain FAILED row for a notice whose full row was refused. Returns
 * whether it was written. Where it was not, staff hear about it here.
 */
async function recordFailed(n: NotifyParams, err: unknown): Promise<boolean> {
  try {
    await prisma.notification.create({
      data: {
        personId: n.personId,
        type: n.type,
        title: n.title,
        body: n.body,
        channel: n.channel ?? 'IN_APP',
        status: 'UNREAD',
        deliveryState: 'FAILED',
        deliveryNote: `Could not be written in full: ${reasonOf(err)}`.slice(0, 200),
        deliveredAt: null,
      },
      select: { id: true },
    })
    return true
  } catch (second) {
    void reportError('notify: a notice could not be written at all', second, {
      personId: n.personId,
      companyId: n.companyId ?? null,
    }).catch(() => {})
    return false
  }
}

/**
 * Send a notice that was written inside somebody's transaction.
 *
 * A notice that must exist whenever its fact does (a bill moved to sent
 * means its payer was told) is written in the same transaction as the
 * fact, through `notificationRowFor`, PENDING. A letter cannot be called
 * back, so the email or Teams message goes after the commit, here, read
 * off the row itself so it says exactly what the app shows. Awaited, and
 * never throws: what happened is written on the row.
 */
export async function deliverWritten(notificationId: string): Promise<void> {
  const row = await prisma.notification
    .findUnique({
      where: { id: notificationId },
      select: { personId: true, companyId: true, title: true, body: true, type: true, entityId: true, data: true, deliveryState: true },
    })
    .catch(() => null)
  if (!row || row.deliveryState !== 'PENDING') return
  const data = row.data && typeof row.data === 'object' && !Array.isArray(row.data) ? (row.data as Record<string, unknown>) : undefined
  await deliver(notificationId, row.personId, row.companyId, row.title, row.body, pageOf(row.type, row.entityId, data))
}

/**
 * Send again a notice whose email failed, read off its own row, for the
 * mail retry rule (lib/notify/mail-retry). Says what the notice's delivery
 * state is afterwards; null where the notice is gone. A notice that is no
 * longer FAILED is not sent again: its state is answered as it stands.
 * Awaited, and never throws.
 */
export async function deliverAgain(notificationId: string): Promise<{ state: string; note: string | null } | null> {
  const row = await prisma.notification
    .findUnique({
      where: { id: notificationId },
      select: { personId: true, companyId: true, title: true, body: true, type: true, entityId: true, data: true, deliveryState: true, deliveryNote: true },
    })
    .catch(() => undefined)
  // The row could not be read: the try failed, and the notice is not called gone.
  if (row === undefined) return { state: 'FAILED', note: 'The notice could not be read' }
  if (!row) return null
  if (row.deliveryState !== 'FAILED') return { state: row.deliveryState, note: row.deliveryNote }
  const data = row.data && typeof row.data === 'object' && !Array.isArray(row.data) ? (row.data as Record<string, unknown>) : undefined
  return deliver(notificationId, row.personId, row.companyId, row.title, row.body, pageOf(row.type, row.entityId, data), { again: true })
}

/** The row `notify` would write, for a caller writing it through its own transaction. */
export function notificationRowFor(n: NotifyParams) {
  return rowFor(n)
}

/**
 * Send one already-written notification and record what happened.
 *
 * Whether somebody is a consultant is decided by their contexts, not by
 * whether they have a company — a bench consultant belongs to a vendor and
 * still has no Teams tenant of their own.
 */
async function deliver(
  notificationId: string,
  personId: string,
  companyId: string | null,
  title: string,
  body: string,
  page: string,
  /** `again` is a new try by the mail retry rule, which keeps its own count. */
  opts: { again?: boolean } = {}
): Promise<{ state: string; note: string | null }> {
  try {
    const person = await prisma.person.findUnique({
      where: { id: personId },
      select: {
        primaryEmail: true,
        contexts: {
          where: { revokedAt: null },
          select: { type: true, company: { select: { teamsWebhookUrl: true } } },
        },
      },
    })
    if (!person) {
      // Left PENDING this would read as "still on its way" forever.
      await prisma.notification.update({
        where: { id: notificationId },
        data: { deliveryState: 'FAILED', deliveryNote: 'This person is no longer on the record' },
      })
      return { state: 'FAILED', note: 'This person is no longer on the record' }
    }

    const isConsultant = person.contexts.every((c) => c.type === 'CONSULTANT')

    // The company the notification was raised under wins, because that is
    // the channel the message belongs on; otherwise any company this
    // person works through that has one.
    const named = companyId
      ? await prisma.company.findUnique({
          where: { id: companyId },
          select: { teamsWebhookUrl: true },
        })
      : null
    // A company whose saved link is the retired kind still wins here:
    // routing sees the link, sends email instead, and writes why on the
    // row — rather than quietly posting to another company's channel.
    // So does a named company with no link at all: its news goes by
    // email, never into the channel of another firm this person also
    // works through, which would tell that firm somebody else's business.
    const teamsWebhookUrl = named
      ? named.teamsWebhookUrl ?? null
      : person.contexts.find((c) => c.company?.teamsWebhookUrl)?.company
          ?.teamsWebhookUrl ?? null

    const recipient: Recipient = {
      isConsultant,
      email: person.primaryEmail,
      teamsWebhookUrl,
    }
    const route = routeFor(recipient)
    const destination =
      route.channel === 'TEAMS' ? teamsWebhookUrl : recipient.email

    const outcome = await attemptDelivery(
      route,
      destination,
      title,
      body,
      configuredSenders(),
      new Date(),
      appLink(page),
      { companyId, personId, mail: { template: 'notice', recordType: 'Notification', recordId: notificationId } }
    )

    await prisma.notification.update({
      where: { id: notificationId },
      data: {
        // The channel is corrected to the one actually used. A business
        // user with no Teams channel gets an email, and the row should say
        // email rather than the channel somebody hoped for.
        channel: route.channel,
        deliveryState: outcome.state,
        deliveryNote: outcome.note,
        deliveredAt: outcome.deliveredAt,
      },
    })

    // An email that did not leave is tried again, and never dropped quietly
    // (owner ruling 2026-12-13, lib/notify/mail-retry). One that left shows
    // the sender is working, so what is waiting is tried now.
    if (!opts.again && route.channel === 'EMAIL') {
      if (worthAnotherTry(route.channel, outcome.state)) {
        const { holdForRetry } = await import('@/lib/notify/mail-retry-queue')
        await holdForRetry(notificationId, outcome.note)
      } else if (outcome.state === 'SENT') {
        void import('@/lib/notify/mail-retry-queue').then((q) => q.nudgeRetries()).catch(() => {})
      }
    }
    return { state: outcome.state, note: outcome.note }
  } catch (err) {
    console.error(`[Notify] Delivery attempt failed for ${notificationId}:`, err)
    await prisma.notification
      .update({
        where: { id: notificationId },
        data: {
          deliveryState: 'FAILED',
          deliveryNote:
            err instanceof Error ? err.message.slice(0, 200) : 'Delivery failed',
        },
      })
      .catch((second) => {
        // The row says PENDING and cannot be corrected. Somebody has to hear.
        void reportError('notify: delivery failed and could not be recorded', second, {
          personId,
          companyId,
        }).catch(() => {})
      })
    return { state: 'FAILED', note: err instanceof Error ? err.message.slice(0, 200) : 'Delivery failed' }
  }
}

/**
 * Create multiple notifications in a single database call.
 * Fire-and-forget — do not await in callers.
 *
 * One statement for every row, in the app and outward alike, the same row
 * per person `notify` writes (`rowFor`). A row asking for Teams or email
 * is then delivered by its own id, the same as a single notice, so a
 * fan-out is one insert and never "the row says it went and it did not"
 * (2026-11-02, demand's measurement of the award: each person told was an
 * insert of its own, about 15 of the award's 118 queries).
 *
 * Usage:
 *   notifyBulk([
 *     { personId: pm.id, type: 'ROLLOFF', title: '...', body: '...' },
 *     { personId: recruiter.id, type: 'ROLLOFF', title: '...', body: '...' },
 *   ])
 */
export function notifyBulk(
  notifications: NotifyParams[]
): Promise<{ count: number } | null> {
  if (notifications.length === 0) return Promise.resolve({ count: 0 })
  return prisma.notification
    .createManyAndReturn({
      data: notifications.map(rowFor),
      select: { id: true, personId: true, channel: true, title: true, entityId: true },
    })
    .then((created) => {
      for (const { n, id } of outwardIds(notifications, created)) {
        // Not awaited, as `notify` does not: the rows exist, so a slow
        // sender delays only the delivery status.
        void deliver(id, n.personId, n.companyId ?? null, n.title, n.body, pageOf(n.type, n.entityId ?? null, n.data))
      }
      return { count: created.length }
    })
    .catch((err) => writeEach(notifications, err))
}

/**
 * Which written row each outward notice is, matched on what was written
 * rather than on the order rows come back in. Two identical notices to one
 * person are two rows, and each is delivered once.
 */
export function outwardIds(
  notices: readonly NotifyParams[],
  created: readonly { id: string; personId: string; channel: string; title: string; entityId: string | null }[]
): { n: NotifyParams; id: string }[] {
  const key = (personId: string, channel: string, title: string, entityId: string | null) => `${personId}\u0000${channel}\u0000${title}\u0000${entityId ?? ''}`
  const free = new Map<string, string[]>()
  for (const c of created) {
    const k = key(c.personId, c.channel, c.title, c.entityId)
    free.set(k, [...(free.get(k) ?? []), c.id])
  }
  const out: { n: NotifyParams; id: string }[] = []
  for (const n of notices) {
    const channel = n.channel ?? 'IN_APP'
    if (channel === 'IN_APP') continue
    const ids = free.get(key(n.personId, channel, n.title, n.entityId ?? null))
    const id = ids?.shift()
    if (id) out.push({ n, id })
  }
  return out
}

/**
 * The bulk write was refused. One bad row — a company id that no longer
 * exists, a value the database will not take — fails the whole insert, so
 * every recipient is written again one at a time through the same door
 * `notify` uses. The good rows land; a bad one becomes a FAILED row with
 * the reason (or, failing that, an incident). Staff are told once, for the
 * batch, so a broken fan-out is heard rather than found.
 */
async function writeEach(
  notices: NotifyParams[],
  err: unknown
): Promise<{ count: number } | null> {
  console.error(`[Notify] Failed to bulk-create ${notices.length} notification(s):`, err)
  let count = 0
  for (const n of notices) {
    // An outward notice goes through `notify`, which writes it and delivers it.
    if (await ((n.channel ?? 'IN_APP') === 'IN_APP' ? writeOne(n) : notify(n))) count++
  }
  void reportError('notify: bulk in-app write failed', err, {
    companyId: notices.find((n) => n.companyId)?.companyId ?? null,
  }).catch(() => {})
  return count === 0 ? null : { count }
}

/**
 * Helper to route notification type to the appropriate dashboard page.
 * Used by the notification bell component for click-to-navigate.
 *
 * Returns the path segment after /dashboard/. The entityId is appended
 * by the caller when the page supports deep linking.
 */
export function notificationHref(type: string, entityId?: string | null): string {
  const routes: Record<string, string> = {
    SUBMISSION: '/dashboard/submissions',
    TIMESHEET: '/dashboard/timesheets',
    INVOICE: '/dashboard/invoices',
    EXPENSE: '/dashboard/expenses',
    CONTRACT: '/dashboard/contracts',
    ROLLOFF: '/dashboard/rolloff',
    CONVERSATION: '/dashboard/conversations',
    // The Notifications page is gone (2026-10-13); a notice with no page
    // of its own reads in Ask Etyme's greeting, under "Since you last looked".
    SYSTEM: ASK_ETYME_HREF,
    CYCLE_DUE: '/dashboard/timesheets',
    VISA_EXPIRY: '/dashboard/compliance',
    INTERVIEW: '/dashboard/submissions',
    MATCH_READY: '/dashboard/requirements',
    BENCH: '/dashboard/bench',
  }

  const base = routes[type] ?? ASK_ETYME_HREF

  // For requirement-linked types, entityId is the requirement ID
  if (entityId && type === 'MATCH_READY') {
    return `/dashboard/requirements/${entityId}`
  }
  // The thread itself, open, the way the bell opens it.
  if (entityId && type === 'CONVERSATION') {
    return `/dashboard/conversations?open=${entityId}`
  }

  return base
}

/**
 * The page a notice is about, as an address somebody outside the app can
 * open — the "Open in Etyme" button on a Teams card. Null where this
 * deployment does not know its own address, because a button to
 * localhost in somebody's Teams channel is a button to nowhere.
 */
export function appLink(path: string): string | null {
  // The same base every other mailed link uses (`appUrl` in
  // lib/app-url), so a card's button and the email beside it agree.
  // Its last resort is localhost, which is not https and so returns null.
  const base = mailedUrl()
  if (!/^https:\/\//i.test(base)) return null
  return `${base}${path}`
}

