/**
 * D-009 on the database: a company that loses its place after a batch's yes
 * gets nothing from that batch, and the batch page says it was excluded; a
 * person may remove one letter, pause, resume or cancel, with no new yes.
 * Made-up firms on reserved domains (the golden world).
 *
 * Each test raises its own batch. Earlier batches are marked REFUSED first
 * so the 180 days between letters to one company do not hold the new one
 * (an earlier refused batch never counts, `lastWrittenTo`).
 */
import { describe, it, expect, beforeAll } from 'vitest'
import { prisma, resetDatabase, as, req, json } from './harness'
import { buildGoldenWorld, switchAgent, GOLDEN_MONDAY, GOLDEN_TUESDAY, type GoldenWorld } from './golden-world'
import { addOutreachBatchWorld } from './golden-world-extras'
import { runAgent, registerAgent, unregisterAgent } from '@/lib/agents/runner'
import { walkOutreachBatches } from '@/lib/agents/outreach-batch'
import { createBatch, batchView } from '@/lib/outreach/batch'
import { OUTREACH_BATCH_AGENT, OUTREACH_BATCH_KIND } from '@/lib/outreach/batch-rules'
import { DIRECT_SIDE, directPlan } from '@/lib/outreach/direct-rules'
import { TASK_RECORD } from '@/lib/agents/tasks'
import { sendMail } from '@/lib/notify/mail-door'
import * as batchRoute from '@/app/api/outreach/batches/[id]/route'

process.env.NEXTAUTH_SECRET ||= 'test-secret-for-batch-membership'
process.env.NEXTAUTH_URL = 'https://etyme.example'
for (const k of ['RESEND_API_KEY', 'SENDGRID_API_KEY', 'NOTIFY_FROM_EMAIL']) delete process.env[k]
const KEY = OUTREACH_BATCH_AGENT
const LATER = new Date('2026-12-04T12:00:00Z') // past the five working days, so a follow-up is due
let w: GoldenWorld
let outsider: { id: string; primaryEmail: string }
const sentTo: string[] = []
const deps = { env: { NOTIFY_FROM_EMAIL: 'hello@etyme.example', RESEND_API_KEY: 'k' }, isDemo: () => false, hand: async (e: any) => { sentTo.push(String(e.to).toLowerCase()); return { provider: 'Resend' as const, messageId: 'm' } } }
const run = (when: Date) => {
  registerAgent(KEY, { ruleVersion: 't', step: (ctx) => walkOutreachBatches(ctx, { send: (m) => sendMail(m, deps as any) }) })
  return runAgent(KEY, w.firm.id, when).finally(() => unregisterAgent(KEY))
}
const companyNamed = (name: string) => prisma.company.findFirstOrThrow({ where: { name } })
const contactAt = async (name: string) => prisma.companyContact.findFirstOrThrow({ where: { companyId: w.firm.id, atCompany: { name } } })
/** A register row as the golden world writes it: on the register since June, so the census reads it on the test's day. */
const onRegister = (otherCompanyId: string) => ({ companyId: w.firm.id, otherCompanyId, relationship: 'CLIENT', status: 'ACTIVE', createdAt: new Date('2026-06-01T00:00:00Z') }) as any
const sentCountTo = (email: string | null) => sentTo.filter((t) => t.includes((email ?? "-").toLowerCase())).length

/** Take a company off the firm's register: no position is left on either row. */
async function declassify(name: string) {
  const c = await companyNamed(name)
  await prisma.counterparty.deleteMany({ where: { companyId: w.firm.id, otherCompanyId: c.id } })
  await prisma.masterAgreement.deleteMany({ where: { OR: [{ vendorId: w.firm.id, clientId: c.id }, { clientId: w.firm.id, vendorId: c.id }] } })
}

/** A new batch with its yes given on its card; earlier batches retired so cooling-off does not hold it. */
async function approvedBatch(audience: 'ALL_CUSTOMERS' | 'ALL_SUPPLIERS', subject: string): Promise<string> {
  await prisma.agentTask.updateMany({ where: { companyId: w.firm.id, kind: OUTREACH_BATCH_KIND }, data: { state: 'REFUSED' } })
  const made = await createBatch({ companyId: w.firm.id, personId: w.owner.id }, {
    audience, offerKind: 'HOT_LIST', offer: { lines: [{ skills: 'Spark, SQL', availability: 'from December 8' }] },
    subject, body: 'Two data engineers are free from December 8.',
  }, GOLDEN_MONDAY)
  const id = (made as { id: string }).id
  expect(id).toBeTruthy()
  const t = await prisma.agentTask.findUniqueOrThrow({ where: { id } })
  await prisma.decisionItem.update({ where: { id: t.decisionId }, data: { state: 'APPROVED', decidedByPersonId: w.am.id, decidedAt: new Date() } })
  return id
}
const letterTo = async (taskId: string, contactId: string) => prisma.outreachLetter.findFirstOrThrow({ where: { agentTaskId: taskId, contactId } })
const post = async (who: { primaryEmail: string }, id: string, body: unknown) => {
  as(who.primaryEmail)
  return json(await batchRoute.POST(req('POST', `/api/outreach/batches/${id}`, body), { params: Promise.resolve({ id }) }))
}

beforeAll(async () => {
  await resetDatabase()
  w = await buildGoldenWorld()
  await switchAgent(w, KEY, 'ON')
  await addOutreachBatchWorld(w)
  // Golden Quiet Supplier already holds one contact in the golden world (Sam Supplier); a second there would
  // not be the one its letter goes to, so only the busy supplier gains one.
  for (const [name, who] of [['Golden Busy Supplier', 'sam.supply']] as const) {
    const at = await companyNamed(name)
    await prisma.companyContact.create({ data: { companyId: w.firm.id, atCompanyId: at.id, name: who, email: `${who}@example.invalid`, kind: 'RECRUITING' } })
  }
  // The card goes to the Account Manager; give the seat the read the batch page's route asks.
  const am = await prisma.context.findFirstOrThrow({ where: { personId: w.am.id, companyId: w.firm.id }, include: { role: true } })
  await prisma.role.update({ where: { id: am.roleId! }, data: { permissions: [...(am.role!.permissions as string[]), 'vendors.read'] } })
  const recruiter = await prisma.role.create({ data: { companyId: w.firm.id, name: 'Recruiter', permissions: ['vendors.read'] } })
  outsider = await prisma.person.create({ data: { name: 'Rhea Recruiter', primaryEmail: 'rhea.recruiter@example.invalid' } })
  await prisma.context.create({ data: { personId: outsider.id, companyId: w.firm.id, type: 'EMPLOYEE', roleId: recruiter.id } as any })
}, 600_000)

describe('a company that loses its place after the yes', () => {
  it('approve a batch, declassify one member company, run the send path: that company receives nothing and the batch shows it excluded', async () => {
    const id = await approvedBatch('ALL_CUSTOMERS', 'Declassified')
    const gus = await contactAt('Golden Second Customer')
    await declassify('Golden Second Customer')
    await run(GOLDEN_TUESDAY)
    expect(sentCountTo(gus.email)).toBe(0)
    expect(await letterTo(id, gus.id)).toMatchObject({ state: 'STOPPED', stoppedReason: 'NO_LONGER_CUSTOMER', attempt: 0 })
    const letterId = (await letterTo(id, gus.id)).id
    const row = (await batchView(w.firm.id, id, GOLDEN_TUESDAY))!.rows.find((r) => r.id === letterId)!
    expect(row.excluded).toBe(true)
    expect(row.says).toMatch(/^Excluded\. The company is no longer one of your customers/)
    // The ledger row and the automation row, with an honest reversible flag.
    expect(await prisma.recordAction.count({ where: { recordType: TASK_RECORD, recordId: id, action: 'OUTREACH_LETTER_NOT_SENT', summary: { contains: 'Golden Second Customer is no longer one of your customers' } } })).toBe(1)
    const auto = await prisma.automationLog.findFirstOrThrow({ where: { companyId: w.firm.id, action: 'OUTREACH_LETTER_NOT_SENT', summary: { contains: 'Golden Second Customer' } } })
    expect(auto.reversible).toBe(false)
    expect(auto.reason).toMatch(/a new batch asks again/)
  })

  it('a company marked End client only is excluded from a supplier batch the same way', async () => {
    const id = await approvedBatch('ALL_SUPPLIERS', 'End client only')
    const sam = await contactAt('Golden Busy Supplier')
    const at = await companyNamed('Golden Busy Supplier')
    await prisma.partyRecord.upsert({ where: { companyId_otherCompanyId: { companyId: w.firm.id, otherCompanyId: at.id } }, create: { companyId: w.firm.id, otherCompanyId: at.id, firmClass: 'END_CLIENT_ONLY' } as any, update: { firmClass: 'END_CLIENT_ONLY' } })
    await run(GOLDEN_TUESDAY)
    expect(sentCountTo(sam.email)).toBe(0)
    expect(await letterTo(id, sam.id)).toMatchObject({ state: 'STOPPED', stoppedReason: 'END_CLIENT_ONLY' })
    await prisma.partyRecord.update({ where: { companyId_otherCompanyId: { companyId: w.firm.id, otherCompanyId: at.id } }, data: { firmClass: null } })
  })

  it('a prime above the firm is not a supplier: a supplier moved to Prime gets nothing from a supplier batch', async () => {
    const id = await approvedBatch('ALL_SUPPLIERS', 'Now a prime')
    const quill = await contactAt('Golden Quiet Supplier')
    const at = await companyNamed('Golden Quiet Supplier')
    await prisma.counterparty.updateMany({ where: { companyId: w.firm.id, otherCompanyId: at.id }, data: { relationship: 'PRIME' } })
    const before = sentCountTo(quill.email) // the earlier supplier batch wrote to this contact already
    await run(GOLDEN_TUESDAY)
    expect(sentCountTo(quill.email)).toBe(before)
    expect(await letterTo(id, quill.id)).toMatchObject({ state: 'STOPPED', stoppedReason: 'NO_LONGER_SUPPLIER' })
    await prisma.counterparty.updateMany({ where: { companyId: w.firm.id, otherCompanyId: at.id }, data: { relationship: 'SUPPLIER' } })
  })

  it('a follow-up is not sent once the company has lost its place after the first letter went', async () => {
    const id = await approvedBatch('ALL_CUSTOMERS', 'Follow-up stops')
    const bea = await contactAt('Golden Busy Customer')
    await run(GOLDEN_TUESDAY)
    expect(sentCountTo(bea.email)).toBeGreaterThan(0)
    const before = sentCountTo(bea.email)
    await declassify('Golden Busy Customer')
    await run(LATER)
    expect(sentCountTo(bea.email)).toBe(before)
    expect(await letterTo(id, bea.id)).toMatchObject({ state: 'STOPPED', stoppedReason: 'NO_LONGER_CUSTOMER', attempt: 1 })
  })

  it('a letter to one contact is never judged by company position', async () => {
    // The walker reads the side off the batch: a direct letter goes to the contact whatever the company's position.
    const quiet = await companyNamed('Golden Quiet Customer')
    if (!(await prisma.counterparty.count({ where: { companyId: w.firm.id, otherCompanyId: quiet.id } }))) await prisma.counterparty.create({ data: onRegister(quiet.id) })
    const id = await approvedBatch('ALL_CUSTOMERS', 'Direct')
    const t = await prisma.agentTask.findUniqueOrThrow({ where: { id } })
    await prisma.agentTask.update({ where: { id }, data: { payload: { ...(t.payload as object), side: DIRECT_SIDE }, plan: directPlan() as any } }) // a direct letter's task carries the direct plan
    const quinn = await contactAt('Golden Quiet Customer')
    await declassify('Golden Quiet Customer')
    const before = sentCountTo(quinn.email)
    await run(GOLDEN_TUESDAY)
    expect(sentCountTo(quinn.email)).toBe(before + 1)
  })
})

describe('a person changes a released batch', () => {
  let id = ''
  beforeAll(async () => {
    // Put the customers back on the register so the batch has letters to change.
    for (const name of ['Golden Busy Customer', 'Golden Second Customer', 'Golden Quiet Customer']) {
      const c = await companyNamed(name)
      if (!(await prisma.counterparty.count({ where: { companyId: w.firm.id, otherCompanyId: c.id } }))) {
        await prisma.counterparty.create({ data: onRegister(c.id) })
      }
    }
    id = await approvedBatch('ALL_CUSTOMERS', 'Changed by a person')
  })

  it('somebody who is neither the Owner nor the person the card was put to is refused in a sentence, and the refusal is logged first', async () => {
    const before = await prisma.accessLog.count({ where: { actorPersonId: outsider.id } })
    const out = await post(outsider, id, { act: 'PAUSE' })
    expect(out.status).toBe(403)
    expect(out.body.error.message).toMatch(/Only the Owner, or the person this batch was put to/)
    expect(await prisma.accessLog.count({ where: { actorPersonId: outsider.id } })).toBe(before + 1)
  })

  it('the person the card was put to removes one letter: that contact gets nothing and the row reads excluded', async () => {
    const gus = await contactAt('Golden Second Customer')
    const l = await letterTo(id, gus.id)
    const out = await post(w.am, id, { act: 'REMOVE', letterId: l.id })
    expect(out.status).toBe(200)
    expect(out.body.data.message).toMatch(/^Removed Gus Second from this batch/)
    const before = sentCountTo(gus.email)
    await run(GOLDEN_TUESDAY)
    expect(sentCountTo(gus.email)).toBe(before)
    expect(await letterTo(id, gus.id)).toMatchObject({ state: 'STOPPED', stoppedReason: 'REMOVED' })
  })

  it('pause sends nothing, and resume sends each letter not yet sent once and never a duplicate', async () => {
    const id2 = await approvedBatch('ALL_CUSTOMERS', 'Paused then resumed')
    expect((await post(w.owner, id2, { act: 'PAUSE' })).status).toBe(200)
    const sentBefore = sentTo.length
    await run(GOLDEN_TUESDAY); await run(GOLDEN_TUESDAY)
    expect(sentTo.length).toBe(sentBefore)
    expect((await batchView(w.firm.id, id2, GOLDEN_TUESDAY))!.stopped).toMatch(/^Paused by a person/)
    expect((await post(w.owner, id2, { act: 'PAUSE' })).body.error.message).toBe('This batch is already paused.')
    expect((await post(w.owner, id2, { act: 'RESUME' })).status).toBe(200)
    const ready = await prisma.outreachLetter.count({ where: { agentTaskId: id2, state: 'READY' } })
    await run(GOLDEN_TUESDAY); await run(GOLDEN_TUESDAY)
    expect(sentTo.length).toBe(sentBefore + ready)
    const rows = await prisma.mailSend.groupBy({ by: ['recordId'], where: { agentTaskId: id2, outcome: 'SENT' }, _count: true })
    expect(rows.every((r) => r._count === 1)).toBe(true)
    id = id2
  })

  it('cancel stops what is left, letters already sent stand, and the batch closes', async () => {
    const sentLetters = await prisma.outreachLetter.findMany({ where: { agentTaskId: id, state: 'SENT' } })
    const out = await post(w.owner, id, { act: 'CANCEL' })
    expect(out.status).toBe(200)
    expect(out.body.data.message).toMatch(/Letters already sent stand/)
    expect((await prisma.agentTask.findUniqueOrThrow({ where: { id } })).state).toBe('STOPPED')
    expect(await prisma.mailSend.count({ where: { agentTaskId: id, outcome: 'SENT' } })).toBeGreaterThanOrEqual(sentLetters.length)
    const before = sentTo.length
    await run(LATER)
    expect(sentTo.length).toBe(before) // no follow-up goes from a cancelled batch
    expect((await post(w.owner, id, { act: 'RESUME' })).body.error.message).toMatch(/This batch is closed/)
  })

  it('none of these acts asks a new yes: no new card is opened', async () => {
    const cards = await prisma.decisionItem.count({ where: { companyId: w.firm.id } })
    const id3 = await approvedBatch('ALL_CUSTOMERS', 'No new yes')
    const afterRaise = await prisma.decisionItem.count({ where: { companyId: w.firm.id } })
    expect(afterRaise).toBe(cards + 1) // the batch's own card
    await post(w.owner, id3, { act: 'PAUSE' }); await post(w.owner, id3, { act: 'RESUME' }); await post(w.owner, id3, { act: 'CANCEL' })
    expect(await prisma.decisionItem.count({ where: { companyId: w.firm.id } })).toBe(afterRaise)
  })

  it('a batch nobody has said yes to is refused: "Say Not now on its card."', async () => {
    await prisma.agentTask.updateMany({ where: { companyId: w.firm.id, kind: OUTREACH_BATCH_KIND }, data: { state: 'REFUSED' } })
    const made = await createBatch({ companyId: w.firm.id, personId: w.owner.id }, {
      audience: 'ALL_CUSTOMERS', offerKind: 'HOT_LIST', offer: { lines: [{ skills: 'Spark, SQL', availability: 'from December 8' }] },
      subject: 'Not yet approved', body: 'Two data engineers are free from December 8.',
    }, GOLDEN_MONDAY)
    const out = await post(w.owner, (made as { id: string }).id, { act: 'CANCEL' })
    expect(out.status).toBe(422)
    expect(out.body.error.message).toMatch(/Say Not now on its card\.$/)
  })
})
