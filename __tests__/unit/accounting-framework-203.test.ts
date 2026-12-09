import { describe, it, expect } from 'vitest'
import {
  DEFAULT_ACCOUNTS, wellFormed, checkPayrollRegister, onPayrollRegister,
  onNetPayReleased, onVendorPaid, onBankConfirmed, type Entry,
} from '@/lib/gl'
import {
  DEFAULT_ACCOUNTING_SETTINGS, accountingSettingsFrom, checkAccountingSettings, salaryRunOpens,
} from '@/lib/money/accounting-settings'
import { parsePayrollRegister } from '@/lib/money/payroll-register'

/** Decision 203, rows 2, 4, 6, 7 and 11, for Tapin's first cycle. */

const DAY = new Date('2026-12-31T00:00:00.000Z')
const line = (e: Entry, code: string) => e.lines.find((l) => l.accountCode === code)

describe('the chart of accounts carries bank clearing (203 row 2)', () => {
  it('account 1210 Bank clearing is on the starting chart as a debit-normal asset', () => {
    expect(DEFAULT_ACCOUNTS.find((a) => a.code === '1210')).toEqual({ code: '1210', name: 'Bank clearing', type: 'ASSET', normalSide: 'DEBIT' })
  })
})

describe('the company accounting settings and their defaults (203 rows 2, 6, 7, 11)', () => {
  it('a company that answered nothing pays salaries by Etyme’s bank file', () => {
    expect(accountingSettingsFrom(null).paymentPath.PAYROLL).toBe('ETYME_FILE')
  })
  it('a company that answered nothing pays suppliers by Etyme’s bank file', () => {
    expect(accountingSettingsFrom(null).paymentPath.VENDOR).toBe('ETYME_FILE')
  })
  it('a company that answered nothing has the payroll provider remit payroll taxes', () => {
    expect(accountingSettingsFrom(null).payrollTaxRemitter).toBe('PROVIDER')
  })
  it('a company that answered nothing opens the salary run 3 working days before pay day', () => {
    expect(accountingSettingsFrom(null).salaryRunLeadDays).toBe(3)
  })
  it('a company that answered nothing holds W-2 pay until the client approves the week', () => {
    expect(accountingSettingsFrom(null).w2PayWaitsOn).toBe('CLIENT_APPROVAL')
  })
  it('the defaults are the ones decision 203 names', () => {
    expect(DEFAULT_ACCOUNTING_SETTINGS).toEqual({
      paymentPath: { PAYROLL: 'ETYME_FILE', VENDOR: 'ETYME_FILE' },
      payrollTaxRemitter: 'PROVIDER', salaryRunLeadDays: 3, w2PayWaitsOn: 'CLIENT_APPROVAL',
    })
  })
  it('a company row’s answers are read over the defaults', () => {
    const s = accountingSettingsFrom({ paymentPathPayroll: 'OWN_ERP', paymentPathVendor: 'OWN_ERP', payrollTaxRemitter: 'FIRM', salaryRunLeadDays: 5, w2PayWaitsOn: 'EMPLOYER_ACCEPTANCE' })
    expect(s).toEqual({ paymentPath: { PAYROLL: 'OWN_ERP', VENDOR: 'OWN_ERP' }, payrollTaxRemitter: 'FIRM', salaryRunLeadDays: 5, w2PayWaitsOn: 'EMPLOYER_ACCEPTANCE' })
  })
  it('a payment path that is neither the bank file nor the company’s own system is refused in a sentence', () => {
    const r = checkAccountingSettings({ paymentPathPayroll: 'CHEQUE' })
    expect(r).toMatchObject({ ok: false, field: 'paymentPathPayroll' })
    if (!r.ok) expect(r.message).toMatch(/Etyme’s bank file or your own system/)
  })
  it('a supplier payment path that is not one of the two is refused in a sentence', () => {
    expect(checkAccountingSettings({ paymentPathVendor: 'x' })).toMatchObject({ ok: false, field: 'paymentPathVendor' })
  })
  it('who remits payroll taxes must be the provider or the firm', () => {
    expect(checkAccountingSettings({ payrollTaxRemitter: 'IRS' })).toMatchObject({ ok: false, field: 'payrollTaxRemitter' })
  })
  it('the salary run lead days must be a whole number from 0 to 10', () => {
    expect(checkAccountingSettings({ salaryRunLeadDays: 11 })).toMatchObject({ ok: false, field: 'salaryRunLeadDays' })
    expect(checkAccountingSettings({ salaryRunLeadDays: 2.5 })).toMatchObject({ ok: false, field: 'salaryRunLeadDays' })
    expect(checkAccountingSettings({ salaryRunLeadDays: 0 })).toMatchObject({ ok: true })
  })
  it('W-2 pay waits on client approval or employer acceptance and nothing else', () => {
    expect(checkAccountingSettings({ w2PayWaitsOn: 'NEVER' })).toMatchObject({ ok: false, field: 'w2PayWaitsOn' })
    expect(checkAccountingSettings({ w2PayWaitsOn: 'EMPLOYER_ACCEPTANCE' })).toMatchObject({ ok: true })
  })
  it('a field the settings do not hold is refused rather than ignored', () => {
    expect(checkAccountingSettings({ bankAccount: '1' } as never)).toMatchObject({ ok: false, field: 'bankAccount' })
  })
  it('the salary run opens 3 working days before a Thursday pay day, on the Monday', () => {
    expect(salaryRunOpens(new Date('2026-12-31T00:00:00.000Z'), 3).toISOString().slice(0, 10)).toBe('2026-12-28')
  })
  it('the salary run skips a weekend when it counts back from a Tuesday pay day', () => {
    expect(salaryRunOpens(new Date('2027-01-05T00:00:00.000Z'), 3).toISOString().slice(0, 10)).toBe('2026-12-31')
  })
})

describe('the payroll register import (203 rows 4 and 6)', () => {
  const ana = { personId: 'ana', grossCents: 2_400_00, netCents: 1_800_00, withholdingsCents: 600_00, employerTaxesCents: 190_00 }

  it('a register where net plus withholdings equals gross for every person is accepted', () => {
    expect(checkPayrollRegister([ana])).toEqual({ ok: true })
  })
  it('a register where net plus withholdings does not equal gross is refused in a sentence naming the person', () => {
    const r = checkPayrollRegister([{ ...ana, label: 'Ana Silva', netCents: 1_700_00 }])
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.says).toBe('Ana Silva: net pay $1,700.00 plus withholdings $600.00 is $2,300.00, not the gross $2,400.00. Fix the register and upload it again.')
  })
  it('an empty register is refused', () => {
    expect(checkPayrollRegister([]).ok).toBe(false)
  })
  it('the payroll result clears what the release moved to payroll clearing, and employer burden, against net pay, withholdings and employer taxes', () => {
    const e = onPayrollRegister({ postedAt: DAY, ref: 'run 1', rows: [ana], releasedCents: 2_400_00 })
    expect(line(e, '2400')).toMatchObject({ debitCents: 2_400_00 })
    expect(line(e, '2150')).toBeUndefined()
    expect(line(e, '5100')).toMatchObject({ debitCents: 190_00 })
    expect(line(e, '2410')).toMatchObject({ creditCents: 1_800_00 })
    expect(line(e, '2420')).toMatchObject({ creditCents: 600_00 })
    expect(line(e, '2200')).toMatchObject({ creditCents: 190_00 })
    expect(line(e, '5000')).toBeUndefined()
    expect(wellFormed(e)).toEqual([])
  })
  it('a gross above what was released posts the difference to consultant pay as a payroll true-up with its reason', () => {
    const e = onPayrollRegister({ postedAt: DAY, ref: 'run 1', rows: [ana], releasedCents: 2_300_00 })
    expect(line(e, '2400')).toMatchObject({ debitCents: 2_300_00 })
    expect(line(e, '5000')).toMatchObject({ debitCents: 100_00 })
    expect(line(e, '5000')!.memo).toMatch(/Payroll true-up: the provider’s gross \$2,400.00 differs from the \$2,300.00 released/)
    expect(wellFormed(e)).toEqual([])
  })
  it('a gross below what was released credits consultant pay with the true-up', () => {
    const e = onPayrollRegister({ postedAt: DAY, ref: 'run 1', rows: [ana], releasedCents: 2_450_00 })
    expect(line(e, '5000')).toMatchObject({ creditCents: 50_00 })
    expect(wellFormed(e)).toEqual([])
  })
  it('an unbalanced register is never posted', () => {
    expect(() => onPayrollRegister({ postedAt: DAY, ref: 'run 1', rows: [{ ...ana, netCents: 1 }], releasedCents: 2_400_00 })).toThrow(/not the gross/)
  })
  it('a register with a negative amount is refused in a sentence naming the person', () => {
    const r = checkPayrollRegister([{ ...ana, label: 'Ana Silva', grossCents: -100_00, netCents: -100_00, withholdingsCents: 0, employerTaxesCents: -50_00 }])
    expect(r).toEqual({ ok: false, says: 'Ana Silva: gross is below zero. A register amount is never negative; fix the register and upload it again.' })
  })
  it('a register file is read as one row per person with gross, net, withholdings and employer taxes', () => {
    const r = parsePayrollRegister('person,gross,net,withholdings,employer taxes\nana,2400.00,1800.00,600.00,190.00\n')
    expect(r).toEqual({ ok: true, rows: [{ personId: 'ana', label: 'ana', grossCents: 2_400_00, netCents: 1_800_00, withholdingsCents: 600_00, employerTaxesCents: 190_00 }] })
  })
  it('a register file missing a column is refused in a sentence naming the column', () => {
    const r = parsePayrollRegister('person,gross,net\nana,1,1\n')
    expect(r).toEqual({ ok: false, says: 'The register has no withholdings column. It needs person, gross, net, withholdings and employer taxes.' })
  })
  it('a register file with an amount that is not money is refused naming the row', () => {
    const r = parsePayrollRegister('person,gross,net,withholdings,employer taxes\nana,abc,1,1,1\n')
    expect(r).toEqual({ ok: false, says: 'Row 2: gross “abc” is not an amount.' })
  })
})

describe('cash moves through bank clearing only on Etyme’s bank file (203 row 2)', () => {
  it('net pay released by Etyme’s bank file posts Dr net pay payable / Cr bank clearing', () => {
    const e = onNetPayReleased({ postedAt: DAY, ref: 'run 1', amountCents: 1_800_00, path: 'ETYME_FILE' })!
    expect(line(e, '2410')).toMatchObject({ debitCents: 1_800_00 })
    expect(line(e, '1210')).toMatchObject({ creditCents: 1_800_00 })
  })
  it('a supplier paid by Etyme’s bank file posts Dr accounts payable / Cr bank clearing', () => {
    const e = onVendorPaid({ postedAt: DAY, ref: 'receipt 9', amountCents: 500_00, path: 'ETYME_FILE' })!
    expect(line(e, '2100')).toMatchObject({ debitCents: 500_00 })
    expect(line(e, '1210')).toMatchObject({ creditCents: 500_00 })
  })
  it('the bank’s confirmation posts Dr bank clearing / Cr cash', () => {
    const e = onBankConfirmed({ postedAt: DAY, ref: 'file 3', amountCents: 2_300_00 })
    expect(line(e, '1210')).toMatchObject({ debitCents: 2_300_00 })
    expect(line(e, '1200')).toMatchObject({ creditCents: 2_300_00 })
  })
  it('when the company’s own system pays, Etyme posts no cash entry for net pay', () => {
    expect(onNetPayReleased({ postedAt: DAY, ref: 'run 1', amountCents: 1_800_00, path: 'OWN_ERP' })).toBeNull()
  })
  it('when the company’s own system pays a supplier, Etyme posts no cash entry', () => {
    expect(onVendorPaid({ postedAt: DAY, ref: 'receipt 9', amountCents: 500_00, path: 'OWN_ERP' })).toBeNull()
  })
})
