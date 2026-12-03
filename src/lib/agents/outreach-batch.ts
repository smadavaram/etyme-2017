/**
 * The outreach batch (record 117, step 4; record 116). Key `outreach-batch`.
 *
 * The batch is raised by a person from Companies, Outreach (`lib/outreach/
 * batch`): one task, one card, one yes. This agent walks every released
 * batch on each run. With the agent On, each contact's letter goes through
 * the mail door as its own email with one To; a follow-up goes five working
 * days after the one before, twice at most. On Drafts only nothing is sent,
 * even after the yes. Before each send the contact is read again: an
 * unsubscribe, an "I'm interested", a bounce, or an address gone stops that
 * letter, and the door and the task ledger still refuse anything beyond the
 * yes. The company's place is read again too (D-009): a company no longer
 * on the batch's side, or marked End client only, is left out for good, and
 * a batch a person paused or cancelled sends nothing more. Each send counts one row against the agent's daily cap; what the cap
 * does not allow today stays ready for the next run. It never reads a
 * mailbox, and the links in the letters are signed and never kept.
 *
 * A candidate batch (payload side CANDIDATE, record 117) goes the same way,
 * with three differences: each letter is read against the candidate's own
 * yes to updates, which must still stand when her turn comes; the stop link
 * takes that yes back for every firm; and the letter is never sent again.
 */

import { prisma } from '@/lib/db'
import { baseUrl } from '@/lib/signed-link'
import { publicSite } from '@/lib/public-site'
import { sendMail, mailSendsAboutMany } from '@/lib/notify/mail-door'
import { unsubscribeUrlFor } from '@/lib/notify/outreach-optout'
import { stopUpdatesUrlFor } from '@/lib/notify/updates-links'
import { saidYesToUpdates } from '@/lib/updates-consent'
import { isOn } from '@/lib/plugins'
import { OUTREACH_PACK_KIND } from '@/lib/outreach/pack-rules'
import { trackedUrlFor } from '@/lib/outreach/visit'
import { mineOutcomes } from '@/lib/outreach/outcome-mining'
import { draftWeeklyPost } from '@/lib/outreach/publish/draft'
import { firmToday } from '@/lib/decision-items'
import { isFirmMonday } from './weekly-summary'
import { outsideTradeHours, tradeHoursOf } from '@/lib/outreach/trade-hours'
import { SALES_GATE_HELD, SALES_GATE_HELD_ACTION, gateLets } from '@/lib/outreach/sales-gate'
import { CANDIDATE_SIDE, buildCandidateLetter } from '@/lib/outreach/candidate-rules'
import { DIRECT_SIDE } from '@/lib/outreach/direct-rules'
import { interestedUrlFor } from '@/lib/notify/outreach-interest'
import { postalLine } from './dormant-outreach-rules'
import { TASK_RECORD, approvalOf, closeTask, mayAgentSend, outreachPause } from './tasks'
import { registerPlan } from './plans'
import { positionsFor, firmClassOf } from '@/app/api/companies/positions'
import { membershipRefusal, pausedByPerson, OUTREACH_BATCH_PAUSED, OUTREACH_BATCH_RESUMED, type MembershipStop } from '@/lib/outreach/membership'
import { runSkill } from '@/lib/skills/runner'
import { registerAgent, type AgentContext, type AgentDef } from './runner'
import {
  OUTREACH_BATCH_AGENT, OUTREACH_BATCH_KIND, OUTREACH_BATCH_RULE, OUTREACH_BATCH_TEMPLATE, CANDIDATE_UPDATE_TEMPLATE, DIRECT_LETTER_TEMPLATE, OUTREACH_LETTER_TYPE,
  batchBlock, buildLetter, letterDue, letterOpen, settleLetter, stopFor,
} from '@/lib/outreach/batch-rules'

// The skill this agent runs (record 123). The batch is raised by a person from Companies, Outreach, so the agent only sends.
registerPlan({ agentKey: OUTREACH_BATCH_AGENT, skills: ['chase.send'], outputSkill: 'chase.send' })

const OPEN = ['PROPOSED', 'APPROVED', 'RUNNING'] as const

async function postalOf(companyId: string): Promise<string | null> {
  const rows = await prisma.companyAddress.findMany({ where: { companyId } })
  return postalLine(rows.find((a) => a.kind === 'LEGAL') ?? rows.find((a) => a.kind === 'BILLING') ?? null)
}

/**
 * `gradeAsIfOpen` is for the test suite only: it grades the sending machinery
 * as it would run once the owner opens the gate. The registered agent never
 * passes it, and no route, seat or setting reaches it.
 */
export async function walkOutreachBatches(ctx: AgentContext, deps: { send?: typeof sendMail; gradeAsIfOpen?: boolean } = {}): Promise<void> {
  const send = deps.send ?? sendMail
  const { companyId, now } = ctx
  const tasks = await prisma.agentTask.findMany({
    where: { companyId, agentKey: ctx.agentKey, kind: { in: [OUTREACH_BATCH_KIND, OUTREACH_PACK_KIND] }, state: { in: [...OPEN] } }, orderBy: { createdAt: 'asc' },
  })
  if (tasks.length === 0) return
  const firm = await prisma.company.findUnique({ where: { id: companyId }, select: { name: true, slug: true, pluginsOn: true } })
  const postal = await postalOf(companyId)
  for (const t0 of tasks) {
    // The sales gate is read first for every advanced send (a pack or an outcome series). Basic letters never read it.
    const gated = (t0.payload as { pack?: boolean; series?: boolean } | null)
    if (gated?.pack && !deps.gradeAsIfOpen) {
      if (!gateLets(gated.series ? 'OUTCOME_SERIES' : 'PACK')) { await heldByGate(ctx, t0.id); continue }
      // Once the gate is open, a campaign still never sends inside trade hours, nor while they are unset.
      if (!outsideTradeHours(tradeHoursOf(companyId), now)) continue
    }
    const { task } = await approvalOf(t0.id)
    if (task.state !== 'APPROVED' && task.state !== 'RUNNING') continue // nothing is sent before a person's yes
    if (ctx.mode !== 'ON') continue // Drafts only: nothing is sent, even after a yes.
    if (await outreachPause(task)) continue // Outreach is off: the batch waits under its yes (record 123, answer 5)
    const block = batchBlock({ postal, base: baseUrl() })
    if (block || !postal || !firm) { await closeTask(task.id, `${block?.says ?? 'The firm has no postal address on record.'} Nothing more is sent.`, 'STOPPED'); continue }
    const payload = (task.payload ?? {}) as { subject?: string; body?: string; side?: string; pack?: boolean; replyTo?: string | null; letterContent?: Record<string, { subject: string; body: string; page: { pageKind: 'COURSE' | 'POD'; pageRef: string; path: string } | null }> }
    // A pack's letters are advanced outreach (record 135): every one of them waits while the firm's Outreach is off, a candidate's too.
    if (payload.pack && !isOn(firm.pluginsOn, 'OUTREACH')) continue
    const candidates = payload.side === CANDIDATE_SIDE
    const direct = payload.side === DIRECT_SIDE
    // Basic outreach (record 135) goes under its own template; only a selling batch carries the batch's.
    const template = candidates ? CANDIDATE_UPDATE_TEMPLATE : direct ? DIRECT_LETTER_TEMPLATE : OUTREACH_BATCH_TEMPLATE
    if (!payload.pack && (!payload.subject || !payload.body)) { await closeTask(task.id, 'The batch has no letter written down, so nothing is sent.', 'STOPPED'); continue }
    let storefront: string | null = null
    try { storefront = (await publicSite(firm.slug)) ? `${baseUrl()}/site/${firm.slug}` : null } catch { storefront = null }

    const letters = await prisma.outreachLetter.findMany({ where: { agentTaskId: task.id }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] })
    const contacts = candidates ? [] : await prisma.companyContact.findMany({ where: { id: { in: letters.map((l) => l.contactId) } }, select: { id: true, name: true, email: true, companyId: true, outreachOptOutAt: true } })
    // A candidate's letter is read against her own record: her name, her address, her yes, and that this firm still keeps her.
    const keptIds = candidates ? new Set((await prisma.consultantProfile.findMany({
      where: { personId: { in: letters.map((l) => l.contactId) }, OR: [{ listings: { some: { companyId, revokedAt: null, state: 'GRANTED' } } }, { person: { contexts: { some: { companyId, revokedAt: null } } } }] },
      select: { personId: true },
    })).map((p) => p.personId)) : new Set<string>()
    const people = candidates ? await prisma.person.findMany({ where: { id: { in: letters.map((l) => l.contactId) } }, select: { id: true, name: true, primaryEmail: true, updatesYesAt: true, updatesRevokedAt: true } }) : []
    const byId = new Map<string, { id: string; name: string; email: string | null; companyId: string; outreachOptOutAt: Date | null }>([
      ...contacts.map((c) => [c.id, c] as const),
      ...people.map((p) => [p.id, { id: p.id, name: p.name, email: p.primaryEmail, companyId: keptIds.has(p.id) ? companyId : '', outreachOptOutAt: saidYesToUpdates(p) ? null : (p.updatesRevokedAt ?? new Date(0)) }] as const),
    ])
    const names = new Map<string, string>(candidates ? [] : (await prisma.company.findMany({ where: { id: { in: letters.map((l) => l.atCompanyId) } }, select: { id: true, name: true } })).map((c) => [c.id, c.name] as [string, string]))
    const sends = letters.length ? await mailSendsAboutMany(companyId, OUTREACH_LETTER_TYPE, letters.map((l) => l.id)) : []
    const bouncedLetters = new Set(sends.filter((s) => s.outcome === 'FAILED_DELIVERY').map((s) => s.recordId))
    // An address that bounced in any letter of this batch or an earlier one is left alone.
    const bouncedEmails = new Set(letters.filter((l) => bouncedLetters.has(l.id)).map((l) => l.email.trim().toLowerCase()))

    for (const l of letters) {
      const stop = async (reason: string) => { await prisma.outreachLetter.updateMany({ where: { id: l.id, state: { not: 'STOPPED' } }, data: { state: 'STOPPED', stoppedReason: reason, nextDueAt: null } }) }
      if (!letterOpen(l)) continue
      const due = letterDue(l, now)
      if (!due) continue
      // Read again before every letter and every follow-up: the task still open, and no person has paused it.
      if (!(await batchStillGoes(companyId, task.id))) break
      // And the company still holds the place the batch was raised for (D-009). Left out for good where it does not.
      const out = await membershipNow(companyId, payload.side, l.atCompanyId, names.get(l.atCompanyId) ?? 'The company')
      if (out) {
        if (!(await ctx.mayAct(1))) return // the stop and its row are one unit; the letter is read again on the next run
        await excludeLetter(ctx, task.id, l, out)
        continue
      }
      const c = byId.get(l.contactId)
      const email = c?.email?.trim() ?? ''
      const why = stopFor(l, {
        optedOut: c?.outreachOptOutAt != null, interested: l.interestedAt !== null,
        bounced: bouncedLetters.has(l.id) || bouncedEmails.has(email.toLowerCase()),
        reachable: !!c && c.companyId === companyId && email !== '' && email.toLowerCase() === l.email.trim().toLowerCase(),
      })
      if (why) { await stop(why); continue }
      // The task's own yes is read again before every send; a refusal ends this batch's turn.
      const may = await mayAgentSend(task.id, { companyId, agentKey: ctx.agentKey, recordType: OUTREACH_LETTER_TYPE, recordId: l.id, template, attempt: l.attempt + 1 })
      if (!may.ok) break
      if (!(await ctx.mayAct(1))) return // the letter and its row are one unit; the rest wait for the next run
      // A pack's letter says what its own push drafted; a letter with no words on record is not sent.
      const words = payload.pack ? payload.letterContent?.[l.id] : { subject: payload.subject!, body: payload.body!, page: null }
      if (!words) { await stop('NOT_SENT'); continue }
      const pageUrl = words.page ? trackedUrlFor(l.id, words.page) : null
      const letter = candidates
        ? buildCandidateLetter({ firm: firm.name, postal, recipientName: c!.name, subject: words.subject, body: words.body, stopUrl: stopUpdatesUrlFor(l.contactId), storefrontUrl: storefront, pageUrl })
        : buildLetter({
          firm: firm.name, postal, recipientName: c!.name, companyName: names.get(l.atCompanyId) ?? 'your company', subject: words.subject, body: words.body,
          unsubscribeUrl: unsubscribeUrlFor(l.contactId), interestedUrl: direct ? null : interestedUrlFor(l.id), storefrontUrl: storefront, attempt: l.attempt + 1, direct, pageUrl,
        })
      // Claim the letter first, so two runs at once can never both send it: only the run whose claim moves it sends.
      const claimed = await prisma.outreachLetter.updateMany({ where: { id: l.id, state: l.state, attempt: l.attempt }, data: { attempt: l.attempt + 1, nextDueAt: null } })
      if (claimed.count !== 1) continue
      const { result: res } = await runSkill(ctx, 'chase.send', { recordType: OUTREACH_LETTER_TYPE, recordId: l.id, unitsPlanned: 1 }, async () => ({
        result: await send({
          to: email, subject: letter.subject, text: letter.text, ...(payload.pack && payload.replyTo ? { replyTo: payload.replyTo } : {}),
          about: { companyId, agentKey: ctx.agentKey, agentTaskId: task.id, agentAttempt: l.attempt + 1, recordType: OUTREACH_LETTER_TYPE, recordId: l.id, template },
        }),
      }))
      if (res.outcome === 'NOT_CONFIGURED') { // nothing can leave this deployment; the letter is let go and stays as it was
        await prisma.outreachLetter.update({ where: { id: l.id }, data: { attempt: l.attempt, nextDueAt: l.nextDueAt } })
        return
      }
      const next = settleLetter(l, res.outcome, now)
      if ((candidates || direct) && next.state === 'SENT') next.nextDueAt = null // an update letter and a letter to one contact are never sent again
      await prisma.outreachLetter.update({ where: { id: l.id }, data: { state: next.state, attempt: next.attempt, nextDueAt: next.nextDueAt, stoppedReason: next.stoppedReason } })
      const to = candidates ? c!.name : `${c!.name} at ${names.get(l.atCompanyId) ?? 'a company'}`
      await ctx.act({
        recordType: TASK_RECORD, recordId: task.id,
        action: res.outcome === 'SENT' ? (due === 'LETTER' ? 'OUTREACH_LETTER_SENT' : 'OUTREACH_FOLLOW_UP_SENT') : 'OUTREACH_LETTER_NOT_SENT',
        summary: res.outcome === 'SENT'
          ? `Sent ${due === 'LETTER' ? (candidates ? 'the update letter' : direct ? 'the letter' : 'the outreach letter') : `follow-up ${next.attempt - 1}`} to ${to}.`
          : `The outreach letter to ${to} was not sent: ${res.note}`,
      })
      l.state = next.state; l.attempt = next.attempt; l.nextDueAt = next.nextDueAt
    }

    // A pack stays open for the letters its pushes add; a person closes it, or the task ends with its last yes.
    if (payload.pack) continue
    const fresh = await prisma.outreachLetter.findMany({ where: { agentTaskId: task.id }, select: { state: true, attempt: true, nextDueAt: true } })
    // A candidate's or a direct letter is never sent again, so it is open only until it has gone.
    if (!fresh.some((l) => (candidates || direct ? l.state === 'READY' : letterOpen(l)))) await closeTask(task.id, 'Every letter has gone, been answered or been stopped. Anything more is a new batch and asks again.', 'DONE')
  }
}

/** The task is still released and no person has paused it. Read fresh, before every letter. */
export async function batchStillGoes(companyId: string, taskId: string): Promise<boolean> {
  const t = await prisma.agentTask.findUnique({ where: { id: taskId }, select: { state: true } })
  if (!t || (t.state !== 'APPROVED' && t.state !== 'RUNNING')) return false
  const last = await prisma.recordAction.findFirst({
    where: { companyId, recordType: TASK_RECORD, recordId: taskId, action: { in: [OUTREACH_BATCH_PAUSED, OUTREACH_BATCH_RESUMED] } },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], select: { action: true },
  })
  return !pausedByPerson(last?.action)
}

/** Why this company no longer belongs in the batch, read fresh from the firm's own register; null where it still does. */
async function membershipNow(companyId: string, side: string | undefined, atCompanyId: string, name: string): Promise<{ reason: MembershipStop; says: string } | null> {
  if (side !== 'SUPPLIER' && side !== 'CUSTOMER') return null // a candidate's or a direct letter is never judged by position
  const co = await prisma.company.findUnique({ where: { id: atCompanyId }, select: { id: true, kind: true, claimedAt: true, listedById: true } })
  const read = co ? (await positionsFor(companyId, [co])).get(co.id) : undefined
  return membershipRefusal({ side, positions: read?.positions ?? [], firmClass: co ? await firmClassOf(companyId, co.id) : null, companyName: name })
}

/** Leave one letter out for good, before anything is claimed: the letter, the task's ledger row and the automation row. */
async function excludeLetter(ctx: AgentContext, taskId: string, l: { id: string; atCompanyId: string }, out: { reason: MembershipStop; says: string }): Promise<void> {
  const moved = await prisma.outreachLetter.updateMany({ where: { id: l.id, state: { not: 'STOPPED' } }, data: { state: 'STOPPED', stoppedReason: out.reason, nextDueAt: null } })
  if (moved.count !== 1) return
  await ctx.act({ recordType: TASK_RECORD, recordId: taskId, action: 'OUTREACH_LETTER_NOT_SENT', summary: out.says })
  await prisma.automationLog.create({
    data: {
      companyId: ctx.companyId, action: 'OUTREACH_LETTER_NOT_SENT', summary: out.says,
      reason: 'A batch letter goes only to a company that still holds the place the batch was raised for. It is left out of this batch for good; a new batch asks again.',
      payload: { agentTaskId: taskId, letterId: l.id, atCompanyId: l.atCompanyId, stoppedReason: out.reason },
      reversible: false,
    },
  })
}

/** One line on the task's ledger, once: the gate holds it. Writing it again each run would be noise. */
async function heldByGate(ctx: AgentContext, taskId: string): Promise<void> {
  const already = await prisma.recordAction.count({ where: { companyId: ctx.companyId, recordType: TASK_RECORD, recordId: taskId, action: SALES_GATE_HELD_ACTION, summary: { contains: SALES_GATE_HELD } } })
  if (already > 0) return
  if (!(await ctx.mayAct(1))) return
  await ctx.act({ recordType: TASK_RECORD, recordId: taskId, action: SALES_GATE_HELD_ACTION, summary: `Nothing was sent, ${SALES_GATE_HELD}. Etyme is in learning mode; the pack keeps its yes and waits.` })
}

/**
 * Learning mode, once a week on the firm's Monday: mine last week's outcomes
 * and draft the week's post. Drafts only; it sends nothing and opens a card
 * only for a post that passed the anonymity check under a chosen pen name.
 * It runs only where the firm's Outreach plugin is on, which is no firm today.
 */
async function weeklyLearning(ctx: AgentContext): Promise<void> {
  const firm = await prisma.company.findUnique({ where: { id: ctx.companyId }, select: { pluginsOn: true } })
  if (!isOn(firm?.pluginsOn, 'OUTREACH')) return
  if (!isFirmMonday(await firmToday(ctx.companyId, ctx.now))) return
  await mineOutcomes(ctx.companyId, ctx.now)
  await draftWeeklyPost(ctx.companyId, ctx.now)
}

export const outreachBatchAgent: AgentDef = { ruleVersion: OUTREACH_BATCH_RULE, step: async (ctx) => { await walkOutreachBatches(ctx); await weeklyLearning(ctx) } }

export function registerOutreachBatch(): void { registerAgent(OUTREACH_BATCH_AGENT, outreachBatchAgent) }
