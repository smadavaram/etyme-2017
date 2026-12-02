import { outreachNotYours } from '@/lib/outreach/rules-of-access'

/**
 * "Send who is available" on Our bench (D-005 a): the pure rules the
 * control reads. The letter, its audience and the card are the route's
 * (GET/POST /api/outreach/bench-batches); this decides only whether the
 * control is drawn, what it says, and what it sends.
 */

export type WhoGetsIt = 'ALL_CUSTOMERS' | 'ALL_SUPPLIERS'
export const WHO_GETS_IT: { value: WhoGetsIt; label: string }[] = [
  { value: 'ALL_CUSTOMERS', label: 'Our customers' },
  { value: 'ALL_SUPPLIERS', label: 'Our suppliers' },
]

/** Where the Outreach switch lives (Settings, Company, Plugins panel). */
export const OUTREACH_SWITCH_HREF = '/dashboard/settings?tab=company'
export const OUTREACH_OFF_SAYS = 'Outreach is off for your firm, so no letter about who is available can be raised from here. The Owner switches it on in Settings, Company.'

/**
 * What the control shows: nothing, the switch sentence, or the control.
 * The seat test is the route's own door (`outreachNotYours`, the same one
 * `outreachNo` answers with), so the control is never drawn where the
 * route refuses it.
 */
export function whoIsAvailableShows(s: { permissions: readonly string[]; companyKind: string | null | undefined; pluginsOn: readonly string[] | null | undefined }): 'NONE' | 'SWITCHED_OFF' | 'CONTROL' {
  if (outreachNotYours({ permissions: s.permissions, company: { kind: s.companyKind ?? null } })) return 'NONE'
  return s.pluginsOn?.includes('OUTREACH') ? 'CONTROL' : 'SWITCHED_OFF'
}

/** The line under the draft: how many on the bench are kept to the firm, or the route's own empty-bench sentence. */
export function keptLine(d: { says: string | null; onBench: number; shown: number; kept: number }): string {
  if (d.says) return d.says
  return `On your bench today: ${d.onBench}. In the letter: ${d.shown}. Kept to your firm: ${d.kept}.`
}

/** The body the route reads: the firms, and the words only where the person changed them. Never a person. */
export function benchAsk(audience: WhoGetsIt, edited: { subject: string; body: string }, drafted: { subject: string | null; body: string | null }) {
  const ask: { audience: WhoGetsIt; subject?: string; body?: string } = { audience }
  if (edited.subject.trim() && edited.subject.trim() !== (drafted.subject ?? '').trim()) ask.subject = edited.subject.trim()
  if (edited.body.trim() && edited.body.trim() !== (drafted.body ?? '').trim()) ask.body = edited.body.trim()
  return ask
}

/** The sentence after the batch is raised. A card waits for a yes; nothing has been sent. */
export function raisedSays(r: { contacts: number; held: number }): string {
  const held = r.held ? ` ${r.held} held, with the reason beside each company.` : ''
  return `A card now waits for a yes from your Account Manager, or the Owner where there is none, before ${r.contacts === 1 ? 'the 1 letter' : `the ${r.contacts} letters`} can go.${held}`
}
