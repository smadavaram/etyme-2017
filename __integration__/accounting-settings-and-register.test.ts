import { describe, it, expect, beforeAll } from 'vitest'
import { prisma, freshWorld } from './harness'
import { accountingSettingsFor, setAccountingSettings } from '@/lib/money/accounting-settings-db'
import { importPayrollRegister } from '@/lib/money/payroll-register-db'
import { bookEvent } from '@/lib/money/ledger-events'

/** Record 203, rows 2, 4, 6, 7, 11, against the database. */

let companyId = ''
let personId = ''
beforeAll(async () => {
  await freshWorld()
  const c = await prisma.company.findFirstOrThrow({ select: { id: true } })
  companyId = c.id
  personId = (await prisma.person.findFirstOrThrow({ select: { id: true } })).id
}, 300_000)

describe('the accounting settings are kept on the company row', () => {
  it('a company that answered nothing reads the defaults of decision 203', async () => {
    const s = await accountingSettingsFor(companyId)
    expect(s).toMatchObject({ paymentPath: { PAYROLL: 'ETYME_FILE', VENDOR: 'ETYME_FILE' }, payrollTaxRemitter: 'PROVIDER', salaryRunLeadDays: 3, w2PayWaitsOn: 'CLIENT_APPROVAL', setAt: null })
  })
  it('an answer is saved with who gave it and read back', async () => {
    const r = await setAccountingSettings(companyId, personId, { paymentPathVendor: 'OWN_ERP', salaryRunLeadDays: 2 })
    expect(r.ok).toBe(true)
    const s = await accountingSettingsFor(companyId)
    expect(s.paymentPath.VENDOR).toBe('OWN_ERP')
    expect(s.salaryRunLeadDays).toBe(2)
    expect(s.setById).toBe(personId)
  })
  it('a wrong answer is refused in a sentence and writes nothing', async () => {
    const r = await setAccountingSettings(companyId, personId, { payrollTaxRemitter: 'IRS' })
    expect(r).toMatchObject({ ok: false, field: 'payrollTaxRemitter' })
    expect((await accountingSettingsFor(companyId)).payrollTaxRemitter).toBe('PROVIDER')
  })
})

describe('the payroll register import posts the payroll result once', () => {
  const csv = (net: string, who = personId) => `person,gross,net,withholdings,employer taxes\n${who},2400.00,${net},600.00,190.00\n`
  const at = new Date('2026-12-31T00:00:00Z')
  const released = async (company: string, releaseId: string, person: string, cents: number) =>
    prisma.$transaction((tx) => bookEvent(tx, {
      kind: 'PAYROLL_RELEASED', releaseKey: `${releaseId}:line-1`, employerCompanyId: company, personId: person,
      amountCents: cents, currency: 'USD', releasedAt: at, label: 'test release', provider: null,
    }))
  const entryOf = (id: string) => prisma.journalEntry.findUniqueOrThrow({ where: { id }, select: { companyId: true, lines: { select: { debitCents: true, creditCents: true, personId: true, account: { select: { code: true } } } } } })
  beforeAll(async () => { await released(companyId, 'rel-1', personId, 2_300_00) })

  it('a register that does not add up is refused in a sentence and posts nothing', async () => {
    const r = await importPayrollRegister({ companyId, releaseId: 'rel-1', text: csv('1700.00'), postedAt: at })
    expect(r.ok).toBe(false)
    expect(await prisma.journalEntry.count({ where: { source: 'PAYROLL', sourceId: { startsWith: 'register:' } } })).toBe(0)
  })
  it('a register for a run that was never released is refused in a sentence and posts nothing', async () => {
    const r = await importPayrollRegister({ companyId, releaseId: 'rel-none', text: csv('1800.00'), postedAt: at })
    expect(r).toEqual({ ok: false, says: 'This run has not been released, so there is no payroll to post the register against. Release the run first.' })
  })
  it('a register naming somebody this run did not pay is refused in a sentence and posts nothing', async () => {
    const r = await importPayrollRegister({ companyId, releaseId: 'rel-1', text: csv('1800.00', 'Ana Smith'), postedAt: at })
    expect(r).toEqual({ ok: false, says: 'Row 2: Ana Smith was not paid by this run. Each row names a person the run paid.' })
    expect(await prisma.journalEntry.count({ where: { source: 'PAYROLL', sourceId: { startsWith: 'register:' } } })).toBe(0)
  })
  it('a register that adds up clears what the release moved to payroll clearing, with a true-up line for the difference', async () => {
    const r = await importPayrollRegister({ companyId, releaseId: 'rel-1', text: csv('1800.00'), postedAt: at })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    const e = await entryOf(r.entryId)
    const by = (c: string) => e.lines.find((l) => l.account.code === c)
    expect(by('2150')).toBeUndefined()
    expect(by('2400')).toMatchObject({ debitCents: 2_300_00, personId })
    expect(by('5000')).toMatchObject({ debitCents: 100_00 })
    expect(by('2410')).toMatchObject({ creditCents: 1_800_00 })
    expect(by('2420')).toMatchObject({ creditCents: 600_00 })
    expect(by('2200')).toMatchObject({ creditCents: 190_00 })
  })
  it('after the release and the register, accrued wages are cleared once and payroll clearing is closed for the run', async () => {
    const sum = async (code: string) => (await prisma.journalLine.findMany({ where: { account: { code, companyId }, entry: { source: 'PAYROLL', OR: [{ sourceId: { startsWith: 'rel-1:' } }, { sourceId: { startsWith: 'register:' } }] } }, select: { debitCents: true, creditCents: true } }))
      .reduce((n, l) => n + l.debitCents - l.creditCents, 0)
    expect(await sum('2150')).toBe(2_300_00)
    expect(await sum('2400')).toBe(0)
  })
  it('the same register uploaded twice posts once', async () => {
    await importPayrollRegister({ companyId, releaseId: 'rel-1', text: csv('1800.00'), postedAt: at })
    expect(await prisma.journalEntry.count({ where: { companyId, source: 'PAYROLL', sourceId: { startsWith: 'register:' } } })).toBe(1)
  })
  it('another company bringing back a register under this run is refused and is never handed this company’s entry', async () => {
    const other = await prisma.company.findFirstOrThrow({ where: { id: { not: companyId } }, select: { id: true } })
    const r = await importPayrollRegister({ companyId: other.id, releaseId: 'rel-1', text: csv('1800.00'), postedAt: at })
    expect(r.ok).toBe(false)
    expect(await prisma.journalEntry.count({ where: { companyId: other.id, source: 'PAYROLL', sourceId: { startsWith: 'register:' } } })).toBe(0)
  })
})
