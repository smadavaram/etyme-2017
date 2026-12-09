/**
 * The one door for reading and writing a company's accounting settings
 * (record 203) on its row. The rules are accounting-settings.ts.
 */

import { prisma } from '@/lib/db'
import { accountingSettingsFrom, checkAccountingSettings, type AccountingChanges, type AccountingSettings } from './accounting-settings'

const SELECT = {
  paymentPathPayroll: true, paymentPathVendor: true, payrollTaxRemitter: true,
  salaryRunLeadDays: true, w2PayWaitsOn: true, accountingSettingsSetAt: true, accountingSettingsSetById: true,
} as const

export type AccountingSettingsRead = AccountingSettings & { setAt: Date | null; setById: string | null }

export async function accountingSettingsFor(companyId: string): Promise<AccountingSettingsRead> {
  const row = await prisma.company.findUnique({ where: { id: companyId }, select: SELECT })
  return { ...accountingSettingsFrom(row), setAt: row?.accountingSettingsSetAt ?? null, setById: row?.accountingSettingsSetById ?? null }
}

/** Saves the answers with who gave them, or refuses in a sentence and writes nothing. */
export async function setAccountingSettings(companyId: string, byPersonId: string, changes: AccountingChanges):
  Promise<{ ok: true; settings: AccountingSettingsRead } | { ok: false; field: string; message: string }> {
  const check = checkAccountingSettings(changes)
  if (!check.ok) return check
  if (Object.keys(check.row).length === 0) return { ok: false, field: '', message: 'Nothing to change.' }
  await prisma.company.update({ where: { id: companyId }, data: { ...check.row, accountingSettingsSetAt: new Date(), accountingSettingsSetById: byPersonId } })
  return { ok: true, settings: await accountingSettingsFor(companyId) }
}
