import { PRICING, bpOf, seatMonthPriceCents, type FlowOrigin } from '@/lib/money/pricing-flow'

/**
 * Decision 171: "Start Your AI Agency Tonight", the founder course's workbook.
 * The workbook is an engine, not pages: each of the seven sections takes the
 * learner's own answers and returns a structured result that is written to her
 * record. Everything here is pure; the route reads the record and stores.
 *
 * Rules held here:
 * - No invented numbers. A figure is the learner's own input, a count read
 *   from the record, or a constant ruled in 169. Where there is no evidence,
 *   the verdict says so.
 * - "Tonight" means the portal is set up tonight. Nothing here promises income.
 * - Horizontal: the niche catalog is not only IT.
 */

export const FOUNDER_COURSE = {
  key: 'founder',
  title: 'Start Your AI Agency Tonight',
  line: 'A workbook in one sitting. Your agency portal set up the same night.',
} as const

export const SECTIONS = ['strengths', 'market', 'freedom', 'signals', 'profit', 'insurance', 'partners'] as const
export type SectionKey = (typeof SECTIONS)[number]
export const SECTION_TITLE: Record<SectionKey, string> = {
  strengths: 'Your strengths and niche',
  market: 'Is there demand?',
  freedom: 'Your freedom number',
  signals: 'Buy signals',
  profit: 'How you profit',
  insurance: 'Insurance checklist',
  partners: 'Partners or solo',
}
export const isSection = (v: unknown): v is SectionKey => typeof v === 'string' && (SECTIONS as readonly string[]).includes(v)

export type Branch = 'EMPLOYED' | 'OWNER'
export const isBranch = (v: unknown): v is Branch => v === 'EMPLOYED' || v === 'OWNER'

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null)
const words = (v: unknown): string[] =>
  (Array.isArray(v) ? v : typeof v === 'string' ? v.split(/[,;\n]/) : []).map((s) => String(s).trim()).filter(Boolean).slice(0, 30)
const money = (n: number): string => `$${Math.round(n).toLocaleString('en-US')}`

// ── 1. Strengths → niche ────────────────────────────────────────────────

/** A lane a firm can supply. Horizontal: office, care, industrial and tech alike. */
export const LANES: readonly { lane: string; keys: readonly string[] }[] = [
  { lane: 'Data and analytics', keys: ['data', 'sql', 'etl', 'tableau', 'power bi', 'analytics', 'snowflake', 'dbt', 'warehouse data'] },
  { lane: 'AI readiness', keys: ['ai', 'machine learning', 'ml', 'llm', 'python', 'automation', 'prompt'] },
  { lane: 'Software engineering', keys: ['java', '.net', 'javascript', 'react', 'developer', 'software', 'node', 'c#'] },
  { lane: 'Cloud and DevOps', keys: ['aws', 'azure', 'gcp', 'cloud', 'devops', 'kubernetes', 'terraform'] },
  { lane: 'Quality and testing', keys: ['qa', 'testing', 'test', 'selenium', 'quality'] },
  { lane: 'Finance and accounting', keys: ['accounting', 'finance', 'payroll', 'ap', 'ar', 'bookkeeping', 'audit'] },
  { lane: 'Healthcare staffing', keys: ['nurse', 'nursing', 'care', 'clinical', 'healthcare', 'medical'] },
  { lane: 'Light industrial and warehouse', keys: ['warehouse', 'forklift', 'logistics', 'industrial', 'manufacturing', 'shipping'] },
  { lane: 'Office and admin', keys: ['admin', 'office', 'reception', 'data entry', 'customer service'] },
  { lane: 'Sales and marketing', keys: ['sales', 'marketing', 'seo', 'content', 'recruiting', 'recruiter'] },
]

export interface StrengthsResult { lanes: string[]; positioning: string; matched: Record<string, string[]> }

export function niche(i: { strengths: unknown; firm: string }): StrengthsResult {
  const said = words(i.strengths).map((w) => w.toLowerCase())
  const scored = LANES.map((l) => {
    const hits = l.keys.filter((k) => said.some((w) => w === k || w.includes(k)))
    return { lane: l.lane, hits }
  }).filter((x) => x.hits.length > 0)
  scored.sort((a, b) => b.hits.length - a.hits.length || LANES.findIndex((l) => l.lane === a.lane) - LANES.findIndex((l) => l.lane === b.lane))
  const lanes = scored.slice(0, 3).map((s) => s.lane)
  const matched = Object.fromEntries(scored.slice(0, 3).map((s) => [s.lane, s.hits]))
  const positioning = lanes.length === 0
    ? ''
    : `${i.firm} supplies ${lanes.length === 1 ? lanes[0] : `${lanes.slice(0, -1).join(', ')} and ${lanes[lanes.length - 1]}`} people.`
  return { lanes, positioning, matched }
}

// ── 2. Market alignment ─────────────────────────────────────────────────

export interface EvidenceLine { source: 'RECORD' | 'YOURS'; says: string }
export type MarketVerdict = 'DEMAND_SEEN' | 'THIN' | 'NO_EVIDENCE'
export const MARKET_SAYS: Record<MarketVerdict, string> = {
  DEMAND_SEEN: 'Demand seen.',
  THIN: 'Thin evidence. Add more before you rely on it.',
  NO_EVIDENCE: 'No evidence yet.',
}

/**
 * The verdict always carries its evidence. `recordCounts` are counts read from
 * the firm's own record per lane (open job requests); `yours` are the learner's
 * own notes (a buyer she spoke to, a job she saw). No number is invented.
 */
export function marketAlignment(i: { lanes: string[]; recordCounts: Record<string, number>; yours: unknown }): { verdict: MarketVerdict; says: string; evidence: EvidenceLine[] } {
  const evidence: EvidenceLine[] = []
  for (const lane of i.lanes) {
    const n = i.recordCounts[lane] ?? 0
    if (n > 0) evidence.push({ source: 'RECORD', says: `${n} open job request${n === 1 ? '' : 's'} in your record for ${lane}.` })
  }
  for (const note of words(i.yours)) evidence.push({ source: 'YOURS', says: note })
  const record = evidence.filter((e) => e.source === 'RECORD').length
  const verdict: MarketVerdict = evidence.length === 0 ? 'NO_EVIDENCE' : record > 0 || evidence.length >= 2 ? 'DEMAND_SEEN' : 'THIN'
  return { verdict, says: MARKET_SAYS[verdict], evidence }
}

// ── 3. Freedom number ───────────────────────────────────────────────────

/** Benefits on top of a base salary: shown as a range, never a single guess. */
export const BENEFITS_LOW = 0.25
export const BENEFITS_HIGH = 0.35

export const DEPTH = ['staffing', 'pods', 'managed services', 'training', 'products'] as const
export type Depth = (typeof DEPTH)[number]

export interface FreedomResult {
  monthly: number
  trueLow: number
  trueHigh: number
  runwayMonths: number | null
  bridge: { monthsToFirstRevenue: number | null; covered: boolean | null; gapMonths: number | null }
  stage: 1 | 2 | 3 | null
  says: string[]
}

/**
 * Employed consultant: freedom number = base salary ÷ 12; true breakeven adds
 * benefits at 25–35%. Existing owner: freedom number = monthly costs + draw;
 * true breakeven adds the same range on the draw. Runway = savings ÷ freedom
 * number, whole months, never rounded up. The ladder: ① below the freedom
 * number; ② scale, from the freedom number to the top of true breakeven;
 * ③ profitability, past it.
 */
export function freedomNumber(i: { branch: Branch; baseSalary?: unknown; monthlyCosts?: unknown; monthlyDraw?: unknown; savings?: unknown; monthsToFirstRevenue?: unknown; monthlyProfitNow?: unknown }): FreedomResult | { refused: string } {
  let monthly: number, low: number, high: number
  if (i.branch === 'EMPLOYED') {
    const salary = num(i.baseSalary)
    if (salary === null || salary === 0) return { refused: 'Enter your base salary for a year.' }
    monthly = salary / 12
    low = monthly * (1 + BENEFITS_LOW)
    high = monthly * (1 + BENEFITS_HIGH)
  } else {
    const costs = num(i.monthlyCosts)
    const draw = num(i.monthlyDraw)
    if (costs === null || draw === null) return { refused: 'Enter your monthly costs and the draw you pay yourself.' }
    monthly = costs + draw
    low = costs + draw * (1 + BENEFITS_LOW)
    high = costs + draw * (1 + BENEFITS_HIGH)
  }
  const savings = num(i.savings)
  const runwayMonths = savings === null || monthly === 0 ? null : Math.floor(savings / monthly)
  const toRevenue = num(i.monthsToFirstRevenue)
  const covered = runwayMonths === null || toRevenue === null ? null : runwayMonths >= toRevenue
  const gapMonths = covered === false && runwayMonths !== null && toRevenue !== null ? Math.ceil(toRevenue - runwayMonths) : null
  const profit = num(i.monthlyProfitNow)
  const stage = profit === null ? null : profit < monthly ? 1 : profit < high ? 2 : 3
  const says = [
    `Your freedom number: ${money(monthly)} a month.`,
    `True breakeven, with benefits: ${money(low)} to ${money(high)} a month.`,
  ]
  if (runwayMonths !== null) says.push(`Your savings cover ${runwayMonths} month${runwayMonths === 1 ? '' : 's'}.`)
  if (covered === true) says.push('Your runway reaches your first revenue.')
  if (covered === false) says.push(`Your runway falls ${gapMonths} month${gapMonths === 1 ? '' : 's'} short of your first revenue.`)
  return { monthly, trueLow: low, trueHigh: high, runwayMonths, bridge: { monthsToFirstRevenue: toRevenue, covered, gapMonths }, stage, says }
}

/** The agent's recommendation for the next service step, read from the record. The founder approves it. */
export function nextDepth(active: Partial<Record<Depth, boolean>>): { next: Depth | null; says: string } {
  const next = DEPTH.find((d) => !active[d]) ?? null
  return { next, says: next ? `Next step: ${next}.` : 'Every service step is in place.' }
}

// ── 4. Buy signals ──────────────────────────────────────────────────────

/** Rules first: buy signals are events on the firm's own record, never guessed. */
export function buySignals(i: { leads: number; questions: number; jobRequests90d: number; agentOn: boolean }): { verdict: 'SIGNALS' | 'NO_EVIDENCE'; evidence: string[]; agent: string } {
  const evidence: string[] = []
  if (i.jobRequests90d > 0) evidence.push(`${i.jobRequests90d} job request${i.jobRequests90d === 1 ? '' : 's'} received in the last 90 days.`)
  if (i.leads > 0) evidence.push(`${i.leads} lead${i.leads === 1 ? '' : 's'} on your record.`)
  if (i.questions > 0) evidence.push(`${i.questions} question${i.questions === 1 ? '' : 's'} from your public page.`)
  return {
    verdict: evidence.length ? 'SIGNALS' : 'NO_EVIDENCE',
    evidence,
    agent: i.agentOn
      ? 'Your agent can watch for new signals and write them here.'
      : 'Your agent is off: add credits or your own AI key to let it watch for signals.',
  }
}

// ── 5. How you profit ───────────────────────────────────────────────────

export interface ProfitLine { label: string; monthly: number; kind: 'IN' | 'OUT' }
export interface ProfitResult { lines: ProfitLine[]; gross: number; net: number; vsFreedom: number | null; says: string }

/**
 * Margin math on her own numbers. Platform costs are honest cost lines from
 * decision 175: team seats after the free days, the seller side of the flow
 * fee on money that moves through Etyme (1% on work she brought in herself,
 * 2% on work Etyme brought her), and her own credits budget.
 */
export function profitMath(i: { billRate: unknown; payRate: unknown; hoursPerMonth: unknown; contractors: unknown; teamSeats: unknown; creditsPerMonth?: unknown; paidThroughEtyme?: boolean; flowOrigin?: FlowOrigin; freedomMonthly?: number | null }): ProfitResult | { refused: string } {
  const bill = num(i.billRate), pay = num(i.payRate), hours = num(i.hoursPerMonth), n = num(i.contractors), seats = num(i.teamSeats)
  if (bill === null || pay === null || hours === null || n === null || seats === null) {
    return { refused: 'Enter the bill rate, pay rate, hours a month, contractors and team seats.' }
  }
  const revenue = bill * hours * n
  const payCost = pay * hours * n
  // Decision 210: one tier price by seat count; decision 220: $8 a month for each seat past 25.
  const tier = seatMonthPriceCents(seats)
  if (!tier.ok) return { refused: tier.says }
  const seatCost = seats === 0 ? 0 : tier.cents / 100
  const origin: FlowOrigin = i.flowOrigin ?? 'OWNED'
  const sellerBp = PRICING.flowBp[origin].seller
  const flow = i.paidThroughEtyme === false ? 0 : bpOf(Math.round(revenue * 100), sellerBp) / 100
  const credits = num(i.creditsPerMonth) ?? 0
  const lines: ProfitLine[] = [
    { label: 'Billed to clients', monthly: revenue, kind: 'IN' },
    { label: 'Pay to contractors', monthly: payCost, kind: 'OUT' },
    { label: `${tier.tier.name} for ${seats} team seat${seats === 1 ? '' : 's'} (after ${PRICING.freeDays} free days)`, monthly: seatCost, kind: 'OUT' },
    { label: `Etyme ${sellerBp / 100}% on money paid through Etyme (${origin === 'OWNED' ? 'work you brought in' : 'work Etyme brought you'})`, monthly: flow, kind: 'OUT' },
    { label: 'Credits for your agents', monthly: credits, kind: 'OUT' },
  ]
  const gross = revenue - payCost
  const net = gross - seatCost - flow - credits
  const vsFreedom = i.freedomMonthly == null ? null : net - i.freedomMonthly
  const says = vsFreedom === null
    ? `Left after costs: ${money(net)} a month.`
    : vsFreedom >= 0
      ? `Left after costs: ${money(net)} a month, at or above your freedom number.`
      : `Left after costs: ${money(net)} a month, ${money(-vsFreedom)} below your freedom number.`
  return { lines, gross, net, vsFreedom, says }
}

// ── 6. Insurance ────────────────────────────────────────────────────────

export const INSURANCE = [
  { key: 'eo', label: 'Errors and omissions (E&O)' },
  { key: 'gl', label: 'General liability (GL)' },
  { key: 'cyber', label: 'Cyber liability' },
  { key: 'wc', label: "Workers' compensation" },
  { key: 'umbrella', label: 'Umbrella' },
] as const

export function insuranceChecklist(have: unknown): { items: { key: string; label: string; done: boolean }[]; done: number; total: number } {
  const set = new Set(words(have))
  const items = INSURANCE.map((c) => ({ key: c.key, label: c.label, done: set.has(c.key) }))
  return { items, done: items.filter((x) => x.done).length, total: items.length }
}

// ── 7. Partners or solo ─────────────────────────────────────────────────

/** Default one-person shop. A partner only when ownership multiplies what she can do. */
export function partnersOrSolo(i: { ownershipMultiplies?: unknown }): { verdict: 'SOLO' | 'PARTNER'; says: string } {
  return i.ownershipMultiplies === true
    ? { verdict: 'PARTNER', says: 'A partner, because their ownership multiplies what you can do.' }
    : { verdict: 'SOLO', says: 'Start solo. Add a partner only when their ownership multiplies the business.' }
}

// ── The workbook as a whole ─────────────────────────────────────────────

export type Sections = Partial<Record<SectionKey, { answers: Record<string, unknown>; result: unknown; doneAt: string }>>

export const CHECKLIST = [
  { key: 'niche', label: 'Choose your niche' },
  { key: 'freedom', label: 'Set your freedom number' },
  { key: 'profit', label: 'Check how you profit' },
  { key: 'insurance', label: 'Cover your insurance' },
  { key: 'portal', label: 'Publish your portal' },
] as const

export interface PortalConfig {
  lanes: string[]
  positioning: string
  freedomTarget: number | null
  checklist: { key: string; label: string; done: boolean }[]
}

/** What the workbook writes into the firm's portal and dashboard. */
export function portalConfig(sections: Sections, appliedAt: Date | string | null): PortalConfig {
  const s = (sections.strengths?.result ?? null) as StrengthsResult | null
  const f = (sections.freedom?.result ?? null) as FreedomResult | null
  const ins = (sections.insurance?.result ?? null) as { done: number; total: number } | null
  const done: Record<string, boolean> = {
    niche: Boolean(s?.lanes?.length),
    freedom: Boolean(f && typeof f.monthly === 'number'),
    profit: Boolean(sections.profit?.doneAt),
    insurance: Boolean(ins && ins.done === ins.total),
    portal: Boolean(appliedAt),
  }
  return {
    lanes: s?.lanes ?? [],
    positioning: s?.positioning ?? '',
    freedomTarget: f && typeof f.monthly === 'number' ? Math.round(f.monthly) : null,
    checklist: CHECKLIST.map((c) => ({ key: c.key, label: c.label, done: done[c.key] })),
  }
}

/** The page the portal gains from the workbook: what the firm supplies. Never a claim, only her lanes. */
export function lanesPage(cfg: PortalConfig): { slug: string; title: string; body: string } | null {
  if (cfg.lanes.length === 0) return null
  return { slug: 'what-we-supply', title: 'What we supply', body: [cfg.positioning, ...cfg.lanes.map((l) => `• ${l}`)].filter(Boolean).join('\n') }
}

/** Her snapshot to keep: the answers and results as they stand. Living data refreshes only inside Etyme. */
export function snapshot(i: { firm: string; branch: Branch; sections: Sections; at: Date }): Record<string, unknown> {
  return {
    course: FOUNDER_COURSE.title,
    firm: i.firm,
    branch: i.branch,
    takenAt: i.at.toISOString(),
    note: 'A snapshot. Market alignment and buy signals refresh only inside Etyme.',
    sections: Object.fromEntries(SECTIONS.filter((k) => i.sections[k]).map((k) => [SECTION_TITLE[k], i.sections[k]])),
  }
}
