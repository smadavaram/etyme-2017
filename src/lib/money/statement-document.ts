/**
 * The tenant's statement as a printable document (records 126, 127, 140).
 * Pure: it takes a `Statement` (from `statementOf`) and returns HTML. No
 * database, no clock of its own, no email, and no money moved: the tenant
 * pays outside Etyme and a person records the payment when it arrives.
 *
 * Etyme's bank details are printed only where a setting holds them. None
 * does today, so the document says "Ask us for our bank details".
 * Usage is not priced yet, so it reads "not priced yet", never $0.00.
 */
import { ADDRESS } from '@/lib/public-site/nav'
import { amount } from '@/lib/money-display'
import { PRICES } from './pricing'
import type { Statement } from './tenant-statement'

/** Etyme's own bank, as a setting would hold it. Absent today. */
export interface EtymeBank { bankName: string; accountName: string; routing: string; account: string }

export const HOW_TO_PAY_SAYS = 'Pay by bank transfer. We record your payment when it arrives.'
export const ASK_FOR_BANK_SAYS = 'Ask us for our bank details.'
export const USAGE_NOT_PRICED = 'not priced yet'

/** The calendar month holding `now`, in UTC: the period the statement covers. */
export function statementPeriod(now: Date): { start: Date; end: Date; label: string } {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0))
  return { start, end, label: `${start.toISOString().slice(0, 10)} to ${end.toISOString().slice(0, 10)}` }
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

/** What the document says is due. Null stays a sentence, never zero. */
export function amountDueSays(s: Statement): string {
  return s.dueMonthlyCents == null ? 'Not known: the number of active contractors could not be counted.' : amount(s.dueMonthlyCents)
}

/** Each price row is named for what it prices: never two rows both called Price. */
export function pricesSay(s: Statement): Array<[label: string, says: string]> {
  if (s.edition === 'STARTER') return [
    ['Price per contractor', `Starter: ${amount(PRICES.starterUnitCents)} per active contractor a month.`],
    ['Platform fee', `${amount(PRICES.starterPlatformFeeCents)} a year.`],
    ['Monthly floor', `At least ${amount(PRICES.starterFloorCents)} a month.`],
  ]
  if (s.edition === 'ENTERPRISE') return [
    ['Price per contractor', `Enterprise: ${amount(PRICES.enterpriseUnitCents)} per active contractor a month.`],
    ['Platform fee', `${amount(PRICES.enterprisePlatformFeeCents)} a year.`],
  ]
  return [['Edition', 'User edition: free inside another firm’s record.']]
}

export function statementDocument(i: { firmName: string; statement: Statement; now: Date; bank?: EtymeBank | null }): string {
  const s = i.statement
  const p = statementPeriod(i.now)
  const bank = i.bank
    ? `<p>${esc(i.bank.bankName)}, ${esc(i.bank.accountName)}. Routing ${esc(i.bank.routing)}, account ${esc(i.bank.account)}.</p>`
    : `<p>${esc(ASK_FOR_BANK_SAYS)} Write to ${esc(ADDRESS.email)} or call ${esc(ADDRESS.phone)}.</p>`
  const row = (k: string, v: string) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Statement for ${esc(i.firmName)}</title>
<style>
body{background:#FBFAF7;color:#1F1E1D;font:15px/1.5 Inter,system-ui,sans-serif;max-width:720px;margin:40px auto;padding:0 24px}
h1{font-family:'Iowan Old Style',Palatino,Georgia,serif;font-weight:500;font-size:28px;margin:0 0 4px}
.muted{color:#6B6862}table{width:100%;border-collapse:collapse;margin:16px 0}
th,td{text-align:left;padding:8px 0;border-bottom:1px solid #E3DFD5;vertical-align:top}
td{font-family:'IBM Plex Mono',monospace;font-variant-numeric:tabular-nums}
@media print{body{background:#fff;margin:0}}
</style></head><body>
<header><p><strong>${esc(ADDRESS.company)}</strong><br>${esc(ADDRESS.street)}<br>${esc(ADDRESS.city)}<br>${esc(ADDRESS.email)} · ${esc(ADDRESS.phone)}</p></header>
<h1>Statement</h1>
<p class="muted">For ${esc(i.firmName)} · Period ${esc(p.label)} · Issued ${esc(i.now.toISOString().slice(0, 10))}</p>
<p>${esc(s.says)}</p>
<table>
${row('Active contractors', String(s.activeContractors))}
${pricesSay(s).map(([k, v]) => row(k, v)).join('\n')}
${row('Contractor charge this month', s.charge ? amount(s.charge.monthlyCents) : 'Not known')}
${row('Usage', `${USAGE_NOT_PRICED}. ${s.usage.says}`)}
${row('Amount due this month', amountDueSays(s))}
</table>
<h2>How to pay</h2>
<p>${esc(HOW_TO_PAY_SAYS)} Etyme never takes money inside the product.</p>
${bank}
</body></html>
`
}
