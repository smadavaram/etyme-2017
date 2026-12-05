/**
 * The learner sequence, against the database (Phase 4.2). The rules are in
 * `learner-sequence`; this reads the record, writes the ledger and sends
 * through the one mail door.
 *
 *  - The pack approval is one `AutomationLog` row (LEARNER_PACK_APPROVED)
 *    naming the pack, its fingerprint and every word approved, written by
 *    an Owner seat of the course tenant. The newest row is the one read.
 *  - Each letter is claimed on the ledger before it is sent, so two runs at
 *    once cannot send it twice, and a stage once claimed never sends again.
 *  - A send the provider refused marks the address bounced: nothing more
 *    goes to it.
 *  - A door lead's stop link is the course door's own unsubscribe. A
 *    signed-in learner with a door lead on the same address gets the same
 *    link; one without gets the stop link of her yes to updates, which ends
 *    the yes the sequence reads.
 */
import { prisma } from '@/lib/db'
import { baseUrl } from '@/lib/signed-link'
import { mailLeaves } from './mail-leaves'
import { sendEmailNow } from './send-now'
import { stopUpdatesUrlFor } from './updates-links'
import { saidYesToUpdates } from '@/lib/updates-consent'
import { postalLine } from '@/lib/agents/dormant-outreach-rules'
import { LEDGER as DOOR_LEDGER, unsubscribeToken } from '@/lib/public-site/course-door'
import { COURSE_TENANT_SLUG } from '@/lib/public-site/course-door-page'
import { OPENING_CARDS, trackIsOpen } from '@/lib/training/courses/opening'
import { trackOf, lessonsOf } from '@/lib/training/courses/index'
import { readProgress, nextLessonKey } from '@/lib/training/learn-progress'
import { tenantLearnHref } from '@/lib/plugin-host'
import {
  SAYS, STAGES, dueStage, packFingerprint, packOnRecord, sequenceBlock, trackKeyForLabel, writeLetter,
  type Stage,
} from './learner-sequence'

const DOOR_PATH = '/api/market/course-door'

async function tenant() {
  return prisma.company.findUnique({ where: { slug: COURSE_TENANT_SLUG }, select: { id: true, name: true } })
}

/** The tenant's postal address, as Settings holds it: the legal address, else the billing one. */
export async function postalOf(companyId: string): Promise<string | null> {
  const rows = await prisma.companyAddress.findMany({ where: { companyId } })
  return postalLine(rows.find((a) => a.kind === 'LEGAL') ?? rows.find((a) => a.kind === 'BILLING') ?? null)
}

async function latestApproval(companyId: string) {
  const row = await prisma.automationLog.findFirst({ where: { action: 'LEARNER_PACK_APPROVED', companyId }, orderBy: { at: 'desc' }, select: { payload: true } })
  return (row?.payload as { fingerprint?: string } | null) ?? null
}

export interface SequenceState { approved: boolean; fingerprint: string; says: string; pack: ReturnType<typeof packOnRecord> }

/** What the screen shows: the pack's words, whether it is approved as it reads now, and the one reason nothing sends. */
export async function sequenceState(): Promise<SequenceState> {
  const pack = packOnRecord()
  const t = await tenant()
  if (!t) return { approved: false, fingerprint: pack.fingerprint, says: SAYS.noTenant, pack }
  const approval = await latestApproval(t.id)
  const block = sequenceBlock({ approval, postal: await postalOf(t.id), base: baseUrl() || null, mail: mailLeaves() })
  return { approved: !!approval && approval.fingerprint === pack.fingerprint, fingerprint: pack.fingerprint, says: block ?? SAYS.ready, pack }
}

/** An Owner of the course tenant approves the pack as it reads now: one ledger row naming it and its words. */
export async function approvePack(personId: string): Promise<{ ok: true; says: string } | { ok: false; status: number; says: string }> {
  const t = await tenant()
  if (!t) return { ok: false, status: 404, says: SAYS.noTenant }
  const owner = await prisma.context.findFirst({ where: { personId, companyId: t.id, revokedAt: null, role: { name: 'Owner' } }, select: { id: true } })
  if (!owner) return { ok: false, status: 403, says: SAYS.notOwner }
  const pack = packOnRecord()
  const approval = await latestApproval(t.id)
  if (approval?.fingerprint === pack.fingerprint) return { ok: true, says: SAYS.alreadyApproved }
  await prisma.automationLog.create({
    data: {
      companyId: t.id, action: 'LEARNER_PACK_APPROVED',
      summary: 'The four learner letters were approved as one pack',
      reason: 'An Owner of the course firm approved the pack once; each letter then sends without another approval until a word changes',
      payload: JSON.parse(JSON.stringify({ ...pack, approvedByPersonId: personId, approvedByContextId: owner.id })),
      reversible: false,
    },
  })
  return { ok: true, says: SAYS.approved }
}

type Sent = Record<string, Partial<Record<Stage, Date>>>

export interface RunResult { sent: number; failed: number; says: string }

/** One pass: every consented person due a letter gets the one letter due, once. */
export async function runLearnerSequence(now: Date = new Date()): Promise<RunResult> {
  const t = await tenant()
  if (!t) return { sent: 0, failed: 0, says: SAYS.noTenant }
  const postal = await postalOf(t.id)
  const base = baseUrl() || null
  const block = sequenceBlock({ approval: await latestApproval(t.id), postal, base, mail: mailLeaves(), fingerprint: packFingerprint() })
  if (block || !postal || !base) return { sent: 0, failed: 0, says: block ?? SAYS.noLink }
  const secret = process.env.NEXTAUTH_SECRET ?? ''

  // The ledger: who has had which letter, who bounced, who stopped.
  const logs = await prisma.automationLog.findMany({ where: { companyId: t.id, action: { in: ['LEARNER_LETTER_SENT', 'LEARNER_LETTER_FAILED'] } }, select: { action: true, payload: true, at: true } })
  const sent: Sent = {}
  const bounced = new Set<string>()
  for (const r of logs) {
    const p = r.payload as { email?: string; stage?: Stage; state?: string }
    if (!p?.email || !p.stage) continue
    if (r.action === 'LEARNER_LETTER_SENT') (sent[p.email] ??= {})[p.stage] = r.at
    if (r.action === 'LEARNER_LETTER_FAILED' && p.state === 'FAILED') bounced.add(p.email)
  }
  const doorLogs = await prisma.automationLog.findMany({ where: { action: { in: [DOOR_LEDGER.lead, DOOR_LEDGER.unsubscribed] } }, select: { action: true, payload: true } })
  const stopped = new Set<string>()
  const doorTrack = new Map<string, string>()
  for (const r of doorLogs) {
    const p = r.payload as { leadId?: string; track?: string }
    if (!p?.leadId) continue
    if (r.action === DOOR_LEDGER.unsubscribed) stopped.add(p.leadId)
    else if (p.track) doorTrack.set(p.leadId, p.track)
  }
  const leads = await prisma.marketingLead.findMany({ where: { source: 'COURSE_DOOR' }, select: { id: true, email: true, consentAt: true } })
  const leadByEmail = new Map(leads.map((l) => [l.email.toLowerCase(), l]))
  // Every course link is the course firm's own learning site (record 137 correction): its address once the session reaches it, else /learn/<slug> on ours.
  const learnAt = (rest: string) => { const h = tenantLearnHref(COURSE_TENANT_SLUG, rest, base, process.env.NEXT_PUBLIC_PLATFORM_HOST ?? 'etyme.com'); return h.startsWith('http') ? h : `${base}${h}` }
  const doorStop = (email: string) => (secret ? `${base}${DOOR_PATH}/unsubscribe?email=${encodeURIComponent(email)}&token=${unsubscribeToken(email, secret)}` : null)

  let nSent = 0
  let nFailed = 0
  const send = async (email: string, stage: Stage, personId: string | null, leadId: string | null, letter: { subject: string; body: string }) => {
    // Claimed first, so a second run that starts now finds it.
    await prisma.automationLog.create({ data: { companyId: t.id, action: 'LEARNER_LETTER_SENT', summary: `Learner letter: ${stage.toLowerCase().replace('_', ' ')}`, reason: 'She reached this stage on her own record; the pack on record covers these words; once per stage, ever', payload: { email, stage, personId, leadId, fingerprint: packFingerprint() }, reversible: false } })
    const out = await sendEmailNow({ to: email, subject: letter.subject, body: letter.body, companyId: t.id, personId, about: { companyId: t.id, template: `learner-${stage.toLowerCase()}`, recordType: personId ? 'Person' : 'MarketingLead', recordId: personId ?? leadId, templateVersion: packFingerprint().slice(0, 12) } })
    if (out.left) { nSent++; return }
    nFailed++
    await prisma.automationLog.create({ data: { companyId: t.id, action: 'LEARNER_LETTER_FAILED', summary: `Learner letter not sent: ${stage.toLowerCase().replace('_', ' ')}`, reason: out.note, payload: { email, stage, state: out.state }, reversible: false } })
  }

  // Signed-in learners first: her own record decides, and her address is then not written to again as a door lead this run.
  const handled = new Set<string>()
  const enrollments = await prisma.enrollment.findMany({
    where: { companyId: t.id, trackKey: { not: null } },
    select: { personId: true, trackKey: true, progress: true, person: { select: { primaryEmail: true, updatesYesAt: true, updatesRevokedAt: true } }, credential: { select: { verificationCode: true, shownAt: true, revokedAt: true } } },
  })
  for (const e of enrollments) {
    const email = e.person.primaryEmail?.trim().toLowerCase()
    const track = e.trackKey ? trackOf(e.trackKey) : null
    if (!email || !track || handled.has(email)) continue
    handled.add(email)
    const keys = lessonsOf(track).map((l) => l.lesson.key)
    const progress = readProgress(e.progress)
    const done = keys.filter((k) => progress.done.includes(k)).length
    const lead = leadByEmail.get(email)
    const stage = dueStage({ kind: 'LEARNER', saidYes: saidYesToUpdates(e.person), unsubscribed: !!lead && stopped.has(lead.id), bounced: bounced.has(email), sent: sent[email] ?? {}, trackOpen: trackIsOpen(track.key), done, total: keys.length }, now)
    if (!stage) continue
    const stopUrl = lead ? doorStop(email) : stopUpdatesUrlFor(e.personId)
    if (!stopUrl) continue
    const next = nextLessonKey(progress, keys)
    const shown = e.credential && e.credential.shownAt && !e.credential.revokedAt ? learnAt(`credential/${e.credential.verificationCode}`) : null
    const letter = writeLetter(stage, {
      firm: t.name, postal, stopUrl, track: track.title, trackUrl: learnAt(track.key), firstLesson: lessonsOf(track)[0]?.lesson.title ?? '',
      learner: { done, total: keys.length, nextLesson: lessonsOf(track).find((l) => l.lesson.key === next)?.lesson.title ?? null, homeUrl: learnAt('home'), completionUrl: shown },
    })
    await send(email, stage, e.personId, lead?.id ?? null, letter)
  }

  for (const lead of leads) {
    const email = lead.email.toLowerCase()
    if (handled.has(email)) continue
    const label = doorTrack.get(lead.id)
    const key = label ? trackKeyForLabel(label, OPENING_CARDS) : null
    const track = key ? trackOf(key) : null
    const stage = dueStage({ kind: 'DOOR', consentAt: lead.consentAt, unsubscribed: stopped.has(lead.id), bounced: bounced.has(email), sent: sent[email] ?? {}, trackOpen: !!track && trackIsOpen(track.key) }, now)
    const stopUrl = doorStop(email)
    if (!stage || !track || !stopUrl) continue
    const letter = writeLetter(stage, { firm: t.name, postal, stopUrl, track: track.title, trackUrl: learnAt(track.key), firstLesson: lessonsOf(track)[0]?.lesson.title ?? '' })
    await send(email, stage, null, lead.id, letter)
  }

  return { sent: nSent, failed: nFailed, says: SAYS.ready }
}

export { STAGES }
