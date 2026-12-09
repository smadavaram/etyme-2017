/**
 * The payroll draft agent and its checker on a firm that pays twice a
 * month (docs/decisions/191: all four schedules are the company's choice).
 * The agent drafts the firm's own half-month periods; the checker must
 * work out the same period again, never the whole calendar month.
 *
 * SETUP: the golden world with its payroll lines, and one write of the
 * firm's pay schedule. The agent and the grader are the real ones.
 */
import { describe, it, expect, beforeAll } from 'vitest'
import { prisma, resetDatabase } from './harness'
import { buildGoldenWorld, switchAgent, GOLDEN_MONDAY, type GoldenWorld } from './golden-world'
import { addPayrollWorld } from './golden-world-extras'
import { runAgent, registerAgent, unregisterAgent } from '@/lib/agents/runner'
import { payrollDraftAgent, PAYROLL_DRAFT } from '@/lib/agents/payroll-draft'
import { gradeSkillRun } from '@/lib/skills/grade'

process.env.NEXTAUTH_SECRET ||= 'test-secret-for-golden'
process.env.NEXTAUTH_URL = 'https://etyme.example'
for (const k of ['RESEND_API_KEY', 'SENDGRID_API_KEY', 'NOTIFY_FROM_EMAIL']) delete process.env[k]
let w: GoldenWorld

beforeAll(async () => {
  await resetDatabase()
  w = await buildGoldenWorld()
  await addPayrollWorld(w)
  await prisma.company.update({ where: { id: w.firm.id }, data: { payPeriod: 'SEMIMONTHLY', payDaysOfMonth: [15, 28], payCalcDaysBefore: 3, paySettingsSetAt: new Date() } })
  await switchAgent(w, PAYROLL_DRAFT, 'ON')
  registerAgent(PAYROLL_DRAFT, payrollDraftAgent)
  await runAgent(PAYROLL_DRAFT, w.firm.id, GOLDEN_MONDAY)
  unregisterAgent(PAYROLL_DRAFT)
}, 600_000)

describe('the payroll draft on a firm that pays twice a month', () => {
  const runs = () => prisma.agentRun.findMany({ where: { companyId: w.firm.id, skillKey: 'payroll.draft' }, orderBy: [{ recordId: 'asc' }, { id: 'asc' }] })

  it('one draft is written for each half-month that holds accepted hours nobody has paid', async () => {
    expect((await runs()).map((r) => r.recordId)).toEqual(['2026-10-01:2026-10-15', '2026-10-16:2026-10-31'])
  })

  it('each draft passes when its own half-month is worked out again, never compared with the whole month', async () => {
    for (const r of await runs()) {
      await prisma.check.deleteMany({ where: { runId: r.id } })
      expect(await gradeSkillRun(r.id), r.recordId ?? '').toMatchObject({ graded: true, verdict: 'PASS' })
    }
  })
})
