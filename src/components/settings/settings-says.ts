import { SAML_NOT_BUILT } from '@/lib/identity/saml-words'
/**
 * What Settings says about a setting, as pure sentences with no database
 * in them, so the panel, the route's reply and the tests read one copy
 * (fix list G1 and G3, 2026-11-15).
 *
 * No 'use client' here: the Ask Etyme route reads `modelStateSays` for its
 * reply, so the sentence after a press is the sentence the panel stands on.
 */

// ── Ask Etyme and the model (G1) ─────────────────────────────────────

/** The panel's heading line: true whatever the switch and the deployment say. */
export const MODEL_PANEL_SUBTITLE = 'Ask Etyme answers from your records first, whatever this is set to.'

/** The Company tab's card for the same switch: what it decides, and where the state is said. */
export const MODEL_CARD_SUBTITLE =
  'Whether a question your records cannot answer may be sent to a model, masked. The Ask Etyme tab says what happens now.'

export interface ModelFacts {
  /** The company's own switch. */
  on: boolean
  /** Whether this deployment has a model key at all. */
  modelSetUp: boolean
  /** Where the switch is on and the allowance holds it anyway, the sentence why. */
  heldSays?: string | null
}

/**
 * The one sentence that says what happens now, for every combination of
 * the company's switch, the deployment's key and the allowance. The only
 * place the state is said: nothing else on the panel says "may be sent".
 */
export function modelStateSays({ on, modelSetUp, heldSays }: ModelFacts): string {
  if (!on) {
    return modelSetUp
      ? 'Off. Ask Etyme answers from your records only and sends nothing outside.'
      : 'Off. Ask Etyme answers from your records only and sends nothing outside. No model is connected to this deployment yet either.'
  }
  if (!modelSetUp) {
    return 'On, but nothing is sent: no model is connected to this deployment yet. Ask Etyme answers from your records only.'
  }
  if (heldSays) return `On, but nothing is sent right now. ${heldSays}`
  return 'On. A question your records cannot answer may be sent, with names, rates and pay masked. Every one is listed below.'
}

// ── Walls (G3) ───────────────────────────────────────────────────────

/**
 * Every reader the account wall narrows today, by the file that calls
 * `accountFilterFor` (lib/account-walls). `walls-say-what-they-cover.test.ts`
 * fails when a file starts or stops calling it and this list is not
 * changed with it, so the sentence below cannot drift from the code.
 */
export const WALLED_READERS: Readonly<Record<string, string>> = Object.freeze({
  'src/app/api/contracts/route.ts': 'Contracts',
  'src/app/api/rolloff/route.ts': 'Rolloff',
  'src/app/api/program/view.ts': 'the program view',
  'src/app/api/program/summary.ts': 'the program view',
  'src/app/api/program/regions/read.ts': 'By region',
  'src/app/api/decisions/route.ts': 'the decisions waiting on each person',
  'src/app/api/conversations/twin/read.ts': 'Ask Etyme’s answers',
  'src/app/api/conversations/twin/billing.ts': 'Ask Etyme’s answers',
})

/** "Contracts, Rolloff, the program view, By region, … and Ask Etyme's answers": each once, in that order. */
export function wallCovers(): string {
  const seen: string[] = []
  for (const w of Object.values(WALLED_READERS)) if (!seen.includes(w)) seen.push(w)
  return seen.length > 1 ? `${seen.slice(0, -1).join(', ')} and ${seen[seen.length - 1]}` : seen[0] ?? ''
}

/** What one account is called at this kind of firm: a client's are its departments, a supplier's its client accounts. */
export function accountWord(kind: string): { one: string; many: string } {
  return kind === 'CLIENT' ? { one: 'department', many: 'departments' } : { one: 'client account', many: 'client accounts' }
}

/** The Walls checkbox's own sentences: what it does now, and what it covers. */
export function wallSays(kind: string, on: boolean): { state: string; covers: string } {
  const w = accountWord(kind)
  return {
    state: on
      ? `On. A person attached to a ${w.one} sees only that ${w.one}’s work. A person attached to none still sees every ${w.one}.`
      : `Off. Everybody here sees the work of every ${w.one}.`,
    covers: `It covers ${wallCovers()}.`,
  }
}

/** Beside a control the reader may not change. */
export const ONLY_OWNER_OR_ADMIN = 'Only the Owner or an Admin changes this.'

/** Beside a site's supplier ticks, for a seat that may not change them: true at a client, a supplier and an MSP alike. */
/** Beside a site's Region box, for a seat that covers one region: why the box does not change. */
export function regionFixedSays(region: string): string {
  return `Your seat covers ${region}, so a site you add or change stays in ${region}.`
}

export const SITE_SUPPLIERS_WHO = 'Only the Owner, an Admin or the person who manages your suppliers changes these ticks.'

// ── Sign-in (G3): recorded, not enforced ─────────────────────────────

export const ASSURANCE_SAYS = 'Recorded only. Sign-in does not check it yet.'
export const RESIDENCY_SAYS = 'Recorded only. Etyme runs in one region today, so this changes nothing yet.'
export const SAY_WHY_FIRST = 'Say why in the box above first. It is kept with your name.'

// ── What kind of company (A6) ────────────────────────────────────────

/** Beside Change type, for the Owner, while the kind chosen is the one the company is now. */
export const TYPE_UNCHANGED = 'This is what you are now. Choose another kind above to change it.'

// ── Import records (G7: a pointer to Suppliers, and the Companies sheet) ──────────────────────────────

export const SUPPLIERS_HREF = '/dashboard/suppliers'
/** The words of the link, for a seat that may paste suppliers. */
export const PASTE_SUPPLIERS_LINK = 'pasting them on Suppliers'
/** Said whole where the reader may not paste them: the role, with no link. */
export const PASTE_SUPPLIERS_WHO = 'by whoever manages who you trade with'
/** A sheet of companies loads on the same page (Pax, 2026-12-14): said to a seat that may, and to one that may not. */
export const COMPANIES_SHEET_YOURS = 'Any company loads from a sheet below, under Companies, each one not classified yet.'
export const COMPANIES_SHEET_WHO = 'A sheet of companies loads here too, for whoever manages who you trade with.'

// ── Settings → Sign-in (fix list G2, 2026-11-15) ─────────────────────

/** Where a domain is proved: the Your domain screen, under Settings → Company. */
export const PROVE_DOMAIN_HREF = '/dashboard/settings/domain'
export const NO_VERIFIED_DOMAIN = 'No verified domain yet. “Your company’s directory only” needs one.'
export const PROVE_DOMAIN_LINK = 'Prove your domain'

/** Said where a SAML directory is stored: the same words the sign-in refusal uses. */
export const SAML_NOT_AVAILABLE = SAML_NOT_BUILT

/**
 * The SCIM panel's line. The address is given only where it can be used:
 * once a token exists, and only on a deployment with a lasting public
 * address (`fixedAppUrl`). Otherwise the line says what to do first, or
 * that nothing can be done here yet.
 */
export function scimSays({ base, hasToken, on }: { base: string | null; hasToken: boolean; on: boolean }): string {
  const state = on ? 'On.' : 'Off: turn it on above.'
  if (!base) return `This deployment has no lasting public address yet, so no SCIM address can be given here. ${state}`
  if (!hasToken) return `Your directory adds and removes people by SCIM. Make a directory key to get the address to give it. ${state}`
  return `Your directory adds and removes people at ${base}. ${state}`
}

/** Under the SCIM panel where no token is issued, for the Owner who issues one, and for an Admin who reads. */
export function noScimTokenSays(mayIssue: boolean, hasBase: boolean): string {
  if (!hasBase) return 'No directory key yet. One can be made once this deployment has a lasting public address.'
  return mayIssue
    ? 'No directory key yet. Press Make a directory key, then give the key and the address to your directory, where it may be called the API token.'
    : 'No directory key yet. An Owner makes one on this page.'
}
