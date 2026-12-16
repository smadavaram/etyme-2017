/**
 * Her yes to each upward hop (decision 215, release 2).
 *
 * "She approves each upward hop, for one named next firm and one job,
 * with an expiry; the bench recruiter can ask, never approve for her."
 *
 * A hop is one firm sending her on to the next: the bench firm to the
 * firm with the job, a prime to its client, a supplier to the prime that
 * adopts her. Each goes only on an APPROVED `HopApproval` that names the
 * firm sending, the next firm, the job, and has not run out. A hop with no
 * yes is refused, and the refusal is the ask: she is asked, once, and the
 * firm is told it goes when she says yes. Her yes is written on the row
 * and so is the hop it let through, so nothing passes silently.
 *
 * Her own employer staffing her is not a hop she approves: the employment
 * contract is that consent (`submissions/route`, "Ours, or somebody
 * else's?"). Flagged for Pax in docs/plans/duet-progress.md.
 */
import { prisma } from '@/lib/db'
import { notify } from '@/lib/notify'
import { sign, read, baseUrl } from '@/lib/signed-link'
import { send } from '@/lib/messages'
import { plainDate } from '@/lib/plain-date'

/** How long her yes lasts: after it, the firm asks again. */
export const HOP_YES_DAYS = 14

export type HopState = 'ASKED' | 'APPROVED' | 'DECLINED'

export type HopRow = {
  id: string
  state: string
  expiresAt: Date | null
}

export type HopRefusal = 'HOP_ASKED' | 'HOP_DECLINED'

export type HopVerdict =
  | { ok: true; id: string }
  | { ok: false; code: HopRefusal | 'HOP_NOT_ASKED'; id: string | null }

/** Whether this row lets the hop go now. Pure. */
export function hopVerdict(row: HopRow | null, now: Date): HopVerdict {
  if (!row) return { ok: false, code: 'HOP_NOT_ASKED', id: null }
  if (row.state === 'APPROVED' && row.expiresAt && row.expiresAt > now) return { ok: true, id: row.id }
  if (row.state === 'DECLINED') return { ok: false, code: 'HOP_DECLINED', id: row.id }
  if (row.state === 'ASKED') return { ok: false, code: 'HOP_ASKED', id: row.id }
  // An approval that ran out: asked again.
  return { ok: false, code: 'HOP_NOT_ASKED', id: row.id }
}

/** When her yes given now runs out. */
export function hopYesUntil(now: Date): Date {
  return new Date(now.getTime() + HOP_YES_DAYS * 86_400_000)
}

/** What the firm sending reads when the hop cannot go. Never says more than her answer. */
export function hopSays(code: HopRefusal, names: { person: string; nextFirm: string; job: string }): string {
  if (code === 'HOP_DECLINED') {
    return `${names.person} said no to being sent to ${names.nextFirm} for ${names.job}.`
  }
  return `${names.person} has been asked to approve being sent to ${names.nextFirm} for ${names.job}. Send again once they say yes.`
}

/** What she reads on her own page about one ask. */
export function hopAskLine(a: { fromFirm: string; nextFirm: string; job: string }): string {
  return `${a.fromFirm} asks to send you to ${a.nextFirm} for ${a.job}.`
}

export type Hop = {
  personId: string
  fromCompanyId: string
  toCompanyId: string | null
  toEmail?: string | null
  requirementId: string
}

type Db = Pick<typeof prisma, 'hopApproval'>

/** The newest row for this exact hop: this sender, this next firm, this job. */
export function hopRow(hop: Hop, db: Db = prisma) {
  return db.hopApproval.findFirst({
    where: {
      personId: hop.personId,
      fromCompanyId: hop.fromCompanyId,
      requirementId: hop.requirementId,
      ...(hop.toCompanyId ? { toCompanyId: hop.toCompanyId } : { toCompanyId: null, toEmail: (hop.toEmail ?? '').toLowerCase() }),
    },
    orderBy: { askedAt: 'desc' },
    select: { id: true, state: true, expiresAt: true },
  })
}

/**
 * The gate every hop passes. Approved and live: it goes. Otherwise she is
 * asked, once (a pending ask is not asked again, and her no is not asked
 * again), and the firm is told in a sentence.
 */
export async function hopGate(
  hop: Hop & {
    askedById: string | null
    names: { person: string; fromFirm: string; nextFirm: string; job: string }
    now?: Date
  },
): Promise<{ ok: true; id: string } | { ok: false; code: HopRefusal; message: string; id: string }> {
  const now = hop.now ?? new Date()
  const verdict = hopVerdict(await hopRow(hop), now)
  if (verdict.ok) return verdict
  if (verdict.code === 'HOP_DECLINED') {
    return { ok: false, code: 'HOP_DECLINED', message: hopSays('HOP_DECLINED', hop.names), id: verdict.id! }
  }
  let id = verdict.id
  if (verdict.code === 'HOP_NOT_ASKED') {
    const asked = await prisma.hopApproval.create({
      data: {
        personId: hop.personId,
        fromCompanyId: hop.fromCompanyId,
        toCompanyId: hop.toCompanyId,
        toEmail: hop.toCompanyId ? null : (hop.toEmail ?? '').toLowerCase() || null,
        requirementId: hop.requirementId,
        state: 'ASKED',
        askedAt: now,
        askedById: hop.askedById,
      },
      select: { id: true },
    })
    id = asked.id
    void notify({
      personId: hop.personId,
      type: 'SUBMISSION',
      title: 'Approve where you are sent',
      body: `${hopAskLine(hop.names)} Nothing is sent until you say yes.`,
      entityId: asked.id,
      data: { hopApprovalId: asked.id },
    })
    // She may have no sign-in: the ask carries its own link, like a
    // bench invitation. No link can be built, no mail goes.
    const url = hopUrl(asked.id)
    const her = await prisma.person.findUnique({ where: { id: hop.personId }, select: { primaryEmail: true } })
    if (url && her?.primaryEmail) {
      const mail = hopAskMail(hop.names, url)
      void send({
        companyId: hop.fromCompanyId,
        personId: hop.personId,
        kind: 'LINK',
        to: her.primaryEmail,
        subject: mail.subject,
        body: mail.body,
        byPersonId: hop.askedById,
      }).catch(() => undefined)
    }
  }
  return { ok: false, code: 'HOP_ASKED', message: hopSays('HOP_ASKED', hop.names), id: id! }
}

/** Write on her yes the hop it let through. */
export async function hopUsed(ids: string[], submissionId: string, now: Date = new Date()) {
  if (!ids.length) return
  await prisma.hopApproval.updateMany({ where: { id: { in: ids }, usedAt: null }, data: { submissionId, usedAt: now } })
}

/** `HOP_APPROVAL`, so no other signed link can be posted here instead. */
const KIND = 'HOP_APPROVAL'

/** The token in her link: one ask, nothing else. */
export function signHop(id: string): string {
  return sign(KIND, [id])
}

/** The ask id back, or null for anything that is not exactly ours. */
export function readHop(token: string | undefined | null): string | null {
  const parts = read(KIND, token)
  return parts && parts[0] ? parts[0] : null
}

/** Her link, or empty where none can be built (no secret, no address). */
export function hopUrl(id: string): string {
  const base = baseUrl()
  if (!base) return ''
  try {
    return `${base}/hop-approval/${signHop(id)}`
  } catch {
    return ''
  }
}

/** The mail she gets. The link opens a page with two buttons; opening it does nothing. */
export function hopAskMail(names: { person: string; fromFirm: string; nextFirm: string; job: string }, url: string) {
  return {
    subject: `${names.fromFirm} asks to send you to ${names.nextFirm}`,
    body: [
      `Hi ${names.person.split(' ')[0]},`,
      '',
      hopAskLine(names),
      'Nothing is sent until you say yes. A yes lasts ' + HOP_YES_DAYS + ' days and covers this one firm and this one job.',
      '',
      `Approve or decline: ${url}`,
    ].join('\n'),
  }
}

export type HopAnswer =
  | { ok: true; id: string; state: 'APPROVED' | 'DECLINED'; expiresAt: string | null; message: string }
  | { ok: false; status: 404 | 409; code: 'NOT_FOUND' | 'ALREADY_SENT'; message: string }

/**
 * Her answer to one ask, written on the record and told to whoever
 * asked. The one door both ways in use: her own page and her link.
 */
export async function answerHop(id: string, personId: string, yes: boolean, now: Date = new Date()): Promise<HopAnswer> {
  const row = await prisma.hopApproval.findFirst({
    where: { id, personId },
    select: {
      id: true, usedAt: true, askedById: true, fromCompanyId: true, toEmail: true,
      person: { select: { name: true } },
      fromCompany: { select: { name: true } }, toCompany: { select: { name: true } }, requirement: { select: { title: true } },
    },
  })
  // Somebody else's row reads as no row: a refusal that confirms it exists leaks it.
  if (!row) return { ok: false, status: 404, code: 'NOT_FOUND', message: 'That ask is not here.' }
  if (row.usedAt) return { ok: false, status: 409, code: 'ALREADY_SENT', message: 'You were already sent on this one. Your yes was used.' }
  const until = yes ? hopYesUntil(now) : null
  await prisma.hopApproval.update({
    where: { id: row.id },
    data: { state: yes ? 'APPROVED' : 'DECLINED', decidedAt: now, expiresAt: until },
  })
  const nextFirm = row.toCompany?.name ?? row.toEmail ?? 'the next firm'
  const name = row.person.name
  if (row.askedById) {
    void notify({
      personId: row.askedById,
      companyId: row.fromCompanyId,
      type: 'SUBMISSION',
      title: yes ? `${name} approved ${nextFirm}` : `${name} said no to ${nextFirm}`,
      body: yes
        ? `${name} approved being sent to ${nextFirm} for ${row.requirement.title}, until ${plainDate(until!.toISOString())}. Send them again to go.`
        : `${name} said no to being sent to ${nextFirm} for ${row.requirement.title}.`,
      entityId: row.id,
    })
  }
  return {
    ok: true,
    id: row.id,
    state: yes ? 'APPROVED' : 'DECLINED',
    expiresAt: until?.toISOString() ?? null,
    message: yes
      ? `Approved: ${row.fromCompany.name} may send you to ${nextFirm} for ${row.requirement.title} for the next ${HOP_YES_DAYS} days.`
      : `Declined: ${row.fromCompany.name} will not send you to ${nextFirm} for ${row.requirement.title}.`,
  }
}

/** Said when a firm answers a job with nobody to ask her: she must be asked first. */
export const NEED_HER_EMAIL_SAYS = (name: string) =>
  `Give ${name}'s email address. They are asked to say yes before anything is sent in their name, and the email is how they are asked.`

/**
 * A firm answering a job with a candidate (Pax, 2026-12-15): she is asked
 * first, the same as every other hop. Nothing goes out under her name
 * without her yes, and her no means the answer does not go. Her own
 * employer is the exception: the employment is that consent.
 */
export async function askHerFirst(a: {
  personId: string
  fromCompanyId: string
  toCompanyId: string
  requirementId: string
  askedById: string | null
  names: { person: string; fromFirm: string; nextFirm: string; job: string }
}): Promise<{ ok: true; hopApprovalId: string | null; employed: boolean } | { ok: false; code: HopRefusal; message: string }> {
  const employs = await prisma.context.findFirst({
    where: {
      personId: a.personId, companyId: a.fromCompanyId, type: 'EMPLOYEE', revokedAt: null, suspendedAt: null,
      OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
    },
    select: { id: true },
  })
  if (employs) return { ok: true, hopApprovalId: null, employed: true }
  const gate = await hopGate({
    personId: a.personId, fromCompanyId: a.fromCompanyId, toCompanyId: a.toCompanyId,
    requirementId: a.requirementId, askedById: a.askedById, names: a.names,
  })
  if (gate.ok) return { ok: true, hopApprovalId: gate.id, employed: false }
  return { ok: false, code: gate.code, message: gate.message }
}
