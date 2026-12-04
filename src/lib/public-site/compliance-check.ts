/**
 * The free compliance check's email capture (decision 156, 2026-12-04).
 *
 * A firm that will not start today leaves a work email and ticks one yes.
 * That writes one consented lead and one ledger row, and nothing else:
 * no letter goes out on its own. A person at Etyme reads the request and
 * answers it, under the outreach rules (records 116, 117).
 *
 * The same rules as the course door (`./course-door`): the yes is a real
 * tick on the exact words, a hidden field and a clock turn scripts away,
 * one row per address. No database here. The route does that.
 */
import { looksScripted, normalEmail } from './leads'
import { CAPTURE } from './home-page-words'

export const COMPLIANCE_CHECK_ENDPOINT = '/api/market/compliance-check'
/** Where the lead row says it came from. */
export const COMPLIANCE_CHECK_SOURCE = 'COMPLIANCE_CHECK'
/** The lead type, kept on the row and the ledger. */
export const COMPLIANCE_CHECK_LEAD_TYPE = 'Firm'
export const COMPLIANCE_CHECK_LEDGER = 'COMPLIANCE_CHECK_LEAD'
export const COMPLIANCE_CHECK_ASKED = 'Free compliance check · Firm · from the home page'

export type ComplianceCheckVerdict =
  | { ok: true; email: string }
  | { ok: false; code: 'SCRIPTED' | 'CONSENT_NEEDED' | 'EMAIL_NEEDED'; says: string }

/** Pure. Whether this body may become a lead. */
export function checkComplianceCheckAsk(body: Record<string, unknown>): ComplianceCheckVerdict {
  const str = (k: string) => (typeof body[k] === 'string' ? (body[k] as string) : '')
  const scripted = looksScripted({
    honeypot: str('company_website'),
    filledInMs: typeof body.filledInMs === 'number' ? body.filledInMs : null,
  })
  if (scripted.scripted) return { ok: false, code: 'SCRIPTED', says: scripted.says }
  // Only a real tick is a yes. The string "true" is a script's guess.
  if (body.consent !== true) {
    return { ok: false, code: 'CONSENT_NEEDED', says: `Tick the box that says "${CAPTURE.consent}" and send again. Nothing was saved.` }
  }
  const email = normalEmail(str('email'))
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, code: 'EMAIL_NEEDED', says: 'Type your work email, like name@yourfirm.com. Nothing was saved.' }
  }
  return { ok: true, email }
}

/** What the visitor reads once the row is written. It promises no letter. */
export const COMPLIANCE_CHECK_THANKS =
  'Thank you. Your request is on our record. A person at Etyme will read it before anything is sent.'
