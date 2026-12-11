/**
 * The MSP fee as a rules configuration (decision 210, §2 layer 3). Pure.
 *
 * A fee applies only where an MSP runs the flow, and it is that MSP's own rule
 * set. Etyme's 1% client / 2% supplier, the cap bands and the $199 minimum are
 * Etyme-as-MSP's configuration, one entry among any number; they are never
 * platform law. A flow with no MSP, or with an MSP that configured no fee,
 * carries no fee.
 */
import { CLIENT_FEE, PRICING } from './pricing-flow'

export interface FeeRules {
  /** Basis points of the client's settled billings. */
  clientBp: number
  /** Cap per active contractor per month, by hourly bill rate, highest first; a boundary takes the higher band. */
  capBands: readonly { atLeastCents: number; capCents: number }[]
  /** One minimum per client per month, split between agencies by billing share. */
  minimumCentsPerClient: number
  /** Flat basis points on the supplier side. */
  supplierBp: number
  /** When the fee is earned. */
  chargedOn: 'CLIENT_INVOICE_PAID'
}

/** Etyme's own configuration, read from the one price book. */
export const ETYME_MSP_FEE_RULES: FeeRules = {
  clientBp: PRICING.flowBuyerBp,
  capBands: CLIENT_FEE.capBands,
  minimumCentsPerClient: CLIENT_FEE.minimumCents,
  supplierBp: PRICING.flowSellerBp,
  chargedOn: 'CLIENT_INVOICE_PAID',
}

export type FeeRulesOutcome = { applies: true; mspCompanyId: string; rules: FeeRules } | { applies: false; why: string }

/**
 * Which fee rules a flow carries: the MSP running it, by its own
 * configuration. `rulesByMsp` holds each MSP's configured rules; Etyme's own
 * MSP company is configured with ETYME_MSP_FEE_RULES.
 */
export function feeRulesForFlow(i: { mspCompanyId: string | null; rulesByMsp: ReadonlyMap<string, FeeRules> }): FeeRulesOutcome {
  if (!i.mspCompanyId) return { applies: false, why: 'No MSP runs this flow, so it carries no MSP fee.' }
  const rules = i.rulesByMsp.get(i.mspCompanyId)
  if (!rules) return { applies: false, why: 'The MSP running this flow has set no fee rules, so it carries no fee.' }
  const bad = invalidRules(rules)
  if (bad) return { applies: false, why: bad }
  return { applies: true, mspCompanyId: i.mspCompanyId, rules }
}

/** A configuration that cannot be charged from, in a sentence; null when it can. */
export function invalidRules(r: FeeRules): string | null {
  const bp = (n: number) => Number.isInteger(n) && n >= 0 && n <= 10000
  if (!bp(r.clientBp) || !bp(r.supplierBp)) return 'A fee rate is whole basis points between 0 and 10,000.'
  if (!Number.isInteger(r.minimumCentsPerClient) || r.minimumCentsPerClient < 0) return 'A minimum is whole cents, zero or more.'
  if (r.capBands.length === 0 || r.capBands[r.capBands.length - 1].atLeastCents !== 0) return 'The cap bands must end with a band from $0.'
  for (let k = 1; k < r.capBands.length; k++) if (r.capBands[k].atLeastCents >= r.capBands[k - 1].atLeastCents) return 'Cap bands run from the highest rate down.'
  return null
}

/** The cap for a contractor at this hourly bill rate under these rules; a boundary takes the higher band. */
export function capUnder(rules: FeeRules, rateCentsPerHour: number): number {
  return rules.capBands.find((b) => rateCentsPerHour >= b.atLeastCents)!.capCents
}

/**
 * Whether a back-pay amount for a service month counts toward that month's
 * minimum (decision 210): only for days the person was actually on site. The
 * fee itself is attributed to the service month either way.
 */
export function backPayCountsTowardMinimum(i: { daysOnSiteInServiceMonth: number }): boolean {
  return Number.isInteger(i.daysOnSiteInServiceMonth) && i.daysOnSiteInServiceMonth > 0
}

// ── Who runs the flow, and when ─────────────────────────────────────────

/** A stretch of time one MSP ran a client's whole program: from an instant, up to (not including) another, or still open. */
export interface MspWindow { mspCompanyId: string; from: Date; to: Date | null }

const utcDay = (d: Date) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())

/**
 * The fee rules a flow carries at one moment: the MSP running the client's
 * program then, by its own configuration. Where two MSPs sit at once, the one
 * that configured rules is read. No MSP then: no fee.
 */
export function feeRulesOn(i: { windows: readonly MspWindow[]; on: Date; rulesByMsp: ReadonlyMap<string, FeeRules> }): FeeRulesOutcome {
  const t = i.on.getTime()
  const live = i.windows.filter((w) => w.from.getTime() <= t && (w.to == null || t < w.to.getTime()))
  const running = live.find((w) => i.rulesByMsp.has(w.mspCompanyId)) ?? live[0]
  return feeRulesForFlow({ mspCompanyId: running?.mspCompanyId ?? null, rulesByMsp: i.rulesByMsp })
}

/**
 * A person's days on site, kept only where an MSP with fee rules ran the
 * program: the minimum counts nobody for a day no fee applied. Whole days,
 * both ends included; a seat granted or ended inside a day counts that day.
 */
export function clipToFeeWindows<S extends { from: Date; to: Date | null }>(spans: readonly S[], windows: readonly MspWindow[], rulesByMsp: ReadonlyMap<string, FeeRules>): S[] {
  const out: S[] = []
  for (const w of windows) {
    if (!rulesByMsp.has(w.mspCompanyId) || invalidRules(rulesByMsp.get(w.mspCompanyId)!)) continue
    if (w.to != null && w.to.getTime() <= w.from.getTime()) continue
    const wFrom = utcDay(w.from)
    const wTo = w.to == null ? null : utcDay(new Date(w.to.getTime() - 1))
    for (const s of spans) {
      const from = Math.max(utcDay(s.from), wFrom)
      const to = s.to == null ? wTo : wTo == null ? utcDay(s.to) : Math.min(utcDay(s.to), wTo)
      if (to != null && to < from) continue
      out.push({ ...s, from: new Date(from), to: to == null ? null : new Date(to) })
    }
  }
  return out
}
