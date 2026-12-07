/**
 * Record 167: "Ask Etyme to change your site". The Owner writes a plain
 * request; the model, through the one gateway (`callModel`, skill
 * `site.edit`, tier LOW, logged and on the cost ledger), answers with a
 * proposal. The proposal is limited to four things: the layout, the branding
 * fields, the fonts and the page words. Nothing is written here: the
 * Settings screen shows the proposal beside the current site, and only the
 * Owner's yes saves it, through the same PATCH every manual change uses
 * (which also clears the branding yes where branding changed).
 *
 * The model never touches the record (jobs, bench, feed), anybody's
 * consent, or the honesty lines. A request that asks for those is refused
 * in one sentence before anything is sent.
 */
import { callModel, type ModelDeps } from '@/lib/model-gateway/call'
import { mayActOnCredits, TOP_UP_PATH } from '@/lib/money/pricing-flow'
import { readTenantRoutes } from '@/lib/model-gateway/tenant-routes-db'
import type { RouteRow } from '@/lib/model-gateway/tenant-routes'
import {
  SITE_LAYOUTS, SITE_TEMPLATE_NAMES, FONT_PAIRINGS, isOfferedLayout, checkBranding, checkPages, customFontsOf,
  type Branding, type SitePage,
} from '@/lib/site-settings'

export const SITE_EDIT_SKILL = 'site.edit'
export const SITE_EDIT_PURPOSE = 'SITE_EDIT'

/** The only keys a proposal may carry. Anything else the model returns is dropped. */
export const PROPOSAL_KEYS = ['template', 'branding', 'tagline', 'pages'] as const

export type SiteNow = { template: string; branding: Branding; tagline: string | null; pages: SitePage[]; firm: string }
export type Proposal = { template?: string; branding?: Branding; tagline?: string | null; pages?: SitePage[]; why: string }

/** Asks about the record, consent or the honesty lines. Refused before the model is asked. */
const RECORD_ASK = /\b(jobs?|job posts?|openings?|bench|candidates?|consultants?|people|person|feed|updates?|placements?|consent|honesty|recommendation|on etyme since|counts?|numbers?|figures?)\b.*\b(add|remove|delete|hide|change|edit|invent|fake|make up|post|show|rename|rewrite)\b|\b(add|remove|delete|hide|change|edit|invent|fake|make up|post|show|rename|rewrite)\b.*\b(jobs?|job posts?|openings?|bench|candidates?|consultants?|feed|placements?|consent|honesty lines?|footer lines?|counts?|numbers?|figures?)\b/i
/** Words that only describe the look or the page words are allowed even when they name a section. */
const LOOK_ONLY = /\b(colou?rs?|fonts?|layout|logo|cover|favicon|tagline|about page|page words?|pages?|social links?|display name|branding|style|look)\b/i

export const REFUSE_RECORD_SAYS =
  'Ask Etyme changes how your site looks and its page words; jobs, the bench, updates and the footer lines come from your record and change only there.'

export function refusesAsk(request: string): string | null {
  const r = request.trim()
  if (!r) return 'Write what you would like changed, like "warmer colors" or "use the job board layout".'
  if (r.length > 600) return 'Keep the request under 600 characters.'
  if (RECORD_ASK.test(r) && !LOOK_ONLY.test(r)) return REFUSE_RECORD_SAYS
  return null
}

/** Pure: what is sent. Only the look and the page words, never a record row. */
export function editPrompt(request: string, now: SiteNow, draft: boolean): { system: string; prompt: string } {
  const system = [
    'You change a company\'s public website settings. Answer with one JSON object and nothing else.',
    `Allowed keys: template, branding, tagline, pages, why. template is one of: ${SITE_LAYOUTS.join(', ')}.`,
    'branding has: primaryColor and secondaryColor (#RRGGBB), headFont and bodyFont (Google Fonts family names), displayName, logoRef, coverRef, faviconRef (https only), showContact (boolean), socialLinks ([{label,url}]).',
    'pages is a list of {slug, title, body} for the company\'s own pages. Write plain, short sentences. Never invent a number, a client, a person, a certification or a result.',
    'You cannot change jobs, people, the bench, updates, consent or footer lines. Leave out any key you do not change. why is one short sentence.',
  ].join('\n')
  const prompt = [
    `Company: ${now.firm}`,
    `Layout now: ${now.template} (${SITE_TEMPLATE_NAMES[now.template as keyof typeof SITE_TEMPLATE_NAMES] ?? now.template})`,
    `Branding now: ${JSON.stringify(now.branding)}`,
    `Tagline now: ${now.tagline ?? '(none)'}`,
    `Pages now: ${JSON.stringify(now.pages)}`,
    draft ? `Draft the whole site from this one sentence: ${request}` : `Request: ${request}`,
  ].join('\n')
  return { system, prompt }
}

function firstJson(text: string): Record<string, unknown> | null {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start < 0 || end <= start) return null
  try { const v = JSON.parse(text.slice(start, end + 1)); return v && typeof v === 'object' ? v : null } catch { return null }
}

/**
 * Pure: the model's answer, checked against the same rules as a manual save.
 * Keys outside the four are dropped; a value that fails a rule is dropped with
 * a sentence. The branding is merged over what is stored, so a proposal that
 * names one color keeps the rest.
 */
export function checkProposal(raw: unknown, now: SiteNow): { ok: true; proposal: Proposal; dropped: string[] } | { ok: false; says: string } {
  const o = typeof raw === 'string' ? firstJson(raw) : raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null
  if (!o) return { ok: false, says: 'The answer could not be read as a change to your site, so nothing is proposed. Try saying it another way.' }
  const dropped: string[] = []
  const p: Proposal = { why: typeof o.why === 'string' ? o.why.slice(0, 200) : 'Proposed from your request.' }
  for (const k of Object.keys(o)) if (k !== 'why' && !(PROPOSAL_KEYS as readonly string[]).includes(k)) dropped.push(`${k} is not something Ask Etyme may change on your site.`)
  if (o.template !== undefined) {
    if (isOfferedLayout(o.template)) { if (o.template !== now.template) p.template = o.template }
    else dropped.push('The layout named is not one of the six.')
  }
  if (o.branding !== undefined && o.branding && typeof o.branding === 'object') {
    const b = o.branding as Record<string, unknown>
    const cur = customFontsOf(now.branding.fontPairing)
    const merged: Record<string, unknown> = { ...now.branding, ...b }
    if (b.headFont === undefined && b.bodyFont === undefined) { merged.headFont = undefined; merged.bodyFont = undefined }
    else { merged.headFont = b.headFont ?? cur?.head; merged.bodyFont = b.bodyFont ?? cur?.body }
    const checked = checkBranding(merged)
    if (checked.ok) p.branding = checked.value
    else dropped.push(checked.says)
  }
  if (o.tagline !== undefined) {
    if (o.tagline === null || (typeof o.tagline === 'string' && o.tagline.trim().length <= 140)) p.tagline = typeof o.tagline === 'string' ? o.tagline.trim() || null : null
    else dropped.push('The tagline is up to 140 characters.')
  }
  if (o.pages !== undefined) {
    const checked = checkPages(o.pages)
    if (checked.ok) p.pages = checked.value
    else dropped.push(checked.says)
  }
  if (p.template === undefined && p.branding === undefined && p.tagline === undefined && p.pages === undefined) {
    return { ok: false, says: dropped[0] ?? 'Nothing in the answer would change your site, so nothing is proposed.' }
  }
  return { ok: true, proposal: p, dropped }
}

/** The PATCH body a yes sends: the proposal's four fields, nothing more. */
export function patchFor(p: Proposal): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  if (p.template !== undefined) out.template = p.template
  if (p.branding !== undefined) {
    const c = customFontsOf(p.branding.fontPairing)
    out.branding = { ...p.branding, ...(c ? { headFont: c.head, bodyFont: c.body } : {}) }
  }
  if (p.tagline !== undefined) out.tagline = p.tagline
  if (p.pages !== undefined) out.pages = p.pages
  return out
}

export type AskResult =
  | { ok: true; proposal: Proposal; dropped: string[]; model: string }
  | { ok: false; status: 'REFUSED' | 'NOT_CONFIGURED' | 'OFF' | 'FAILED' | 'UNREADABLE' | 'AI_OFF' | 'CAPPED'; says: string }

/**
 * Who pays for an AI edit (records 164 and 169). The firm's own model key
 * first (record 125): it draws nothing from Etyme. Otherwise Etyme's AI, and
 * only on the firm's prepaid credits: each edit draws its cost from the
 * balance, with the serving model recorded, and an empty balance stops the
 * edit and offers a top-up. Never free and never unmetered. Each call is
 * ledgered on the firm (an AgentRun) and shows on the Owner's usage page.
 */
export const AI_EDITS_OFF_SAYS =
  'AI edits are off for your site. Add your company’s own AI key, or buy credits on your usage page. Every change below still works by hand.'
export const AI_EDITS_ON_SAYS = 'AI edits run on your company’s own AI model key and show on your usage page.'
export const AI_EDITS_ON_CREDITS_SAYS = 'AI edits run on your credits. Each one draws from your balance and shows on your usage page.'

/** The site editor's model calls are LOW tier; the firm needs its own route there. */
export function aiEditsOn(rows: readonly Pick<RouteRow, 'tier' | 'enabled'>[]): boolean {
  return rows.some((r) => r.tier === 'LOW' && r.enabled)
}

/** How an edit is paid: the firm's own key, Etyme's AI on credits, or not at all. */
export type EditPaidBy = 'OWN_KEY' | 'CREDITS' | 'OFF'

/** Reads and writes the credit balance; injected so a test needs no database. */
export interface CreditDeps {
  /** The firm's credit balance (decision 175). */
  balance?: (companyId: string) => Promise<number>
  draw?: (i: {
    companyId: string; actionClass: 'QUICK' | 'WORK' | 'DEEP'; completed: boolean; ownKey: boolean; actorPersonId: string | null
    servingModel: string; skillKey: string; agentRunId: string | null; key: string
  }) => Promise<unknown>
}

/** Decision 175: a site change from a request is a Work action, 4 credits. */
export const SITE_EDIT_CLASS = 'WORK' as const
type EditDeps = Pick<ModelDeps, 'tenantRoutes' | 'models'> & CreditDeps

const dbBalance = async (companyId: string) => (await import('@/lib/money/billing-db')).creditBalance(companyId)
const dbDraw: NonNullable<CreditDeps['draw']> = async (i) => (await import('@/lib/money/billing-db')).drawCredits(i)

/** Whether this firm may ask for AI edits now, how it is paid, and the sentence the screen shows. */
export async function aiEditsFor(companyId: string, deps: EditDeps = {}): Promise<{ on: boolean; says: string; paidBy: EditPaidBy; topUp?: string }> {
  const own = deps.tenantRoutes
    ? await deps.tenantRoutes(companyId).catch(() => ({ rows: [] as RouteRow[] }))
    : deps.models ? { rows: [] as RouteRow[] } : await readTenantRoutes(companyId).catch(() => ({ rows: [] as RouteRow[] }))
  if (aiEditsOn(own.rows)) return { on: true, says: AI_EDITS_ON_SAYS, paidBy: 'OWN_KEY' }
  const balance = await (deps.balance ?? (deps.models || deps.tenantRoutes ? async () => 0 : dbBalance))(companyId).catch(() => 0)
  const gate = mayActOnCredits({ ownKey: false, balanceCredits: balance, actionClass: SITE_EDIT_CLASS })
  if (gate.ok) return { on: true, says: AI_EDITS_ON_CREDITS_SAYS, paidBy: 'CREDITS' }
  return { on: false, says: AI_EDITS_OFF_SAYS, paidBy: 'OFF', topUp: TOP_UP_PATH }
}

/** The one model path: the gateway. Nothing is written. */
export async function askForSiteChange(
  a: { companyId: string; personId: string; request: string; now: SiteNow; draft?: boolean },
  deps: ModelDeps & CreditDeps = {},
): Promise<AskResult> {
  const refused = refusesAsk(a.request)
  if (refused) return { ok: false, status: 'REFUSED', says: refused }
  const edits = await aiEditsFor(a.companyId, deps)
  if (!edits.on) return { ok: false, status: 'AI_OFF', says: edits.says }
  const { system, prompt } = editPrompt(a.request, a.now, Boolean(a.draft))
  const res = await callModel({
    companyId: a.companyId, personId: a.personId, skillKey: SITE_EDIT_SKILL, purpose: SITE_EDIT_PURPOSE,
    system, prompt, maxTokens: 1500, actionClass: SITE_EDIT_CLASS,
    // The site's own public words; nothing in them is a person to hide.
    vocab: { keep: [a.now.firm, ...Object.keys(FONT_PAIRINGS), ...SITE_LAYOUTS] },
    record: { recordType: 'TWIN_LEDGER', recordId: a.companyId },
  }, deps)
  if (!res.ok) {
    const status = res.status === 'NOT_CONFIGURED' || res.status === 'OFF' ? res.status : res.status === 'REFUSED' || res.status === 'LANE_C' ? 'REFUSED' : res.status === 'CAPPED' ? 'CAPPED' : 'FAILED'
    return { ok: false, status, says: res.says }
  }
  const checked = checkProposal(res.text, a.now)
  // Decision 175: only a completed action draws, 4 credits for a Work action on Etyme's AI. An answer that
  // could not be read is a failed action: the firm draws nothing and its cost stays Etyme's own line.
  // The firm's own key is metered at 0 credits. The run row carries the class and who asked either way.
  await (deps.draw ?? (deps.models || deps.tenantRoutes ? async () => null : dbDraw))({
    companyId: a.companyId, actionClass: SITE_EDIT_CLASS, completed: checked.ok, ownKey: res.byTenantModel === true, actorPersonId: a.personId,
    servingModel: res.model, skillKey: SITE_EDIT_SKILL, agentRunId: res.runId, key: `${a.companyId}:${Date.now()}`,
  })
  if (!checked.ok) return { ok: false, status: 'UNREADABLE', says: checked.says }
  return { ok: true, proposal: checked.proposal, dropped: checked.dropped, model: res.model }
}
