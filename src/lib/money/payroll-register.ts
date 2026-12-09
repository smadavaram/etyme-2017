/**
 * Reads the payroll provider's register for one run (record 203): one row
 * per person with gross, net, withholdings and employer taxes. Pure. The
 * check that net + withholdings = gross, and the posting, are in lib/gl.
 */

import type { RegisterRow } from '@/lib/gl'

const NEED = ['person', 'gross', 'net', 'withholdings', 'employer taxes'] as const

function cents(s: string): number | null {
  const t = s.trim().replace(/[$,]/g, '')
  if (!/^-?\d+(\.\d{1,2})?$/.test(t)) return null
  return Math.round(Number(t) * 100)
}

export function parsePayrollRegister(text: string): { ok: true; rows: RegisterRow[] } | { ok: false; says: string } {
  const lines = text.split(/\r?\n/).filter((l) => l.trim() !== '')
  if (lines.length < 2) return { ok: false, says: 'The register is empty. Upload the provider’s register for this run.' }
  const head = lines[0].split(',').map((h) => h.trim().toLowerCase())
  for (const n of NEED) {
    if (!head.includes(n)) return { ok: false, says: `The register has no ${n} column. It needs person, gross, net, withholdings and employer taxes.` }
  }
  const at = (n: string) => head.indexOf(n)
  const rows: RegisterRow[] = []
  for (const [i, l] of lines.slice(1).entries()) {
    const cells = l.split(',')
    const person = (cells[at('person')] ?? '').trim()
    if (!person) return { ok: false, says: `Row ${i + 2}: no person.` }
    const amounts: number[] = []
    for (const n of ['gross', 'net', 'withholdings', 'employer taxes']) {
      const raw = (cells[at(n)] ?? '').trim()
      const c = cents(raw)
      if (c === null) return { ok: false, says: `Row ${i + 2}: ${n} “${raw}” is not an amount.` }
      amounts.push(c)
    }
    rows.push({ personId: person, label: person, grossCents: amounts[0], netCents: amounts[1], withholdingsCents: amounts[2], employerTaxesCents: amounts[3] })
  }
  return { ok: true, rows }
}
