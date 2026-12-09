import { describe, it, expect, beforeAll } from 'vitest'
import { as, req, json, prisma, freshWorld } from './harness'
import { GET as readPayroll } from '@/app/api/settings/payroll/route'
import { payPeriodAt } from '@/lib/payroll-settings'
import { companyPayPeriods } from '@/lib/money/company-pay-periods'
import { periodFor } from '@/lib/money/stored-pay-periods'
import { storedPeriods } from '@/lib/money/stored-pay-periods-db'

/**
 * Duplication sweep, 2026-12-09, items 1 to 5: Settings worked out a pay
 * period through a second loader, showed none for a twice-a-month or
 * monthly company, and could disagree with the Payroll page.
 */
let seat = { id: '', email: '' }
let companyId = ''
const today = new Date().toISOString().slice(0, 10)
const settings = async () => { as(seat.email); return json(await readPayroll(req('GET', '/api/settings/payroll', undefined, { 'x-context-id': seat.id }))) }

beforeAll(async () => {
  await freshWorld()
  const ctx = await prisma.context.findFirstOrThrow({ orderBy: { id: 'asc' },
    where: { type: 'EMPLOYEE', company: { kind: 'VENDOR' }, role: { permissions: { has: '*' } } }, include: { person: true } })
  seat = { id: ctx.id, email: ctx.person.primaryEmail }
  companyId = ctx.companyId!
})

describe('Settings and Payroll read one pay period', () => {
  for (const [payPeriod, days] of [['MONTHLY', [28]], ['SEMIMONTHLY', [15, 28]]] as const) {
    it(`a ${payPeriod === 'MONTHLY' ? 'once-a-month' : 'twice-a-month'} company sees its current pay period and pay day in Settings`, async () => {
      await prisma.company.update({ where: { id: companyId }, data: { payPeriod, payDaysOfMonth: [...days], payFirstPeriodStart: null, paySettingsSetAt: new Date() } })
      const r = await settings()
      expect(r.status).toBe(200)
      const p = r.body.data.firstPeriod
      expect(p, JSON.stringify(r.body.data)).not.toBeNull()
      expect(p.start <= today && today <= p.end).toBe(true)
      const own = await companyPayPeriods(companyId)
      expect(p).toEqual(periodFor(today, await storedPeriods(companyId), own.rhythm, own.rule))
    })
  }
  it('Settings’ period for a day is the Payroll page’s period for that day', async () => {
    await prisma.company.update({ where: { id: companyId }, data: { payPeriod: 'BIWEEKLY', payFirstPeriodStart: new Date('2026-12-27T00:00:00Z') } })
    const own = await companyPayPeriods(companyId)
    const written = await storedPeriods(companyId)
    for (const day of ['2026-12-27', '2027-01-20', '2027-03-04']) {
      expect(await payPeriodAt(companyId, day)).toEqual(periodFor(day, written, own.rhythm, own.rule))
    }
  })
})
