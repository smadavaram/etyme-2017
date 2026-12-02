/**
 * "+ Add" beside an entity field (D-007, Sharath, 2026-12-01; rulings in
 * docs/queued/2026-12-01-d004-d007.md). Pure: no database, no React.
 *
 * A field that picks a company or a person may offer "+ Add". It opens
 * the existing create form over the form it sits on, posts to that
 * form's own route, and on save comes back with the new record chosen.
 * Nothing typed on the form underneath is touched, because the dialog
 * never owns it.
 *
 * What the field implies is carried into the dialog (record 147):
 *  - End client: an End Client, on the clients door.
 *  - Client (bill to): a customer whose type is chosen before saving
 *    (Pax answer 8: no untyped customer mid-form).
 *  - Bought from / Supplier: a Supplier. A firm its Owner marked End
 *    client only is refused by the route (`supplierDirectionRefused`).
 *  - Consultant: Candidate, nothing sent, Placed only when the placement
 *    saves (Pax answer 9). The Add consultant route asks her onto the
 *    bench by email today, so this one waits on supply (below).
 */

import { hasPermission, type Permission } from '@/lib/permissions'
import { CHAIN_ORDER, CHAIN_WORDS, type ChainPosition, type CustomerType } from '@/lib/counterparty/chain'

// ── The answers of Add company ("What are they to you?") ───────────────

/** The one field on Add a company (record 147), and what each answer writes. */
export type AddPosition = 'NOT_CLASSIFIED' | ChainPosition
export const ADD_POSITIONS: readonly AddPosition[] = ['NOT_CLASSIFIED', ...CHAIN_ORDER]
export const ADD_AS: Record<AddPosition, { word: string; means: string; kind: string; relationship: string | null; customerType: CustomerType | null }> = {
  NOT_CLASSIFIED: { word: 'Not classified yet', means: 'Not sure yet. Only the name is needed, and the position can be said later.', kind: 'UNCLASSIFIED', relationship: null, customerType: null },
  END_CLIENT: { word: CHAIN_WORDS.END_CLIENT, means: 'The company the work is for. It buys and never sells.', kind: 'CLIENT', relationship: 'CLIENT', customerType: 'END_CLIENT' },
  MSP: { word: CHAIN_WORDS.MSP, means: 'Runs a client’s contractor program, and you work in it.', kind: 'MSP', relationship: 'MSP', customerType: null },
  PRIME: { word: CHAIN_WORDS.PRIME, means: 'Sells to the client, and your work flows through them.', kind: 'VENDOR', relationship: 'PRIME', customerType: null },
  SI: { word: CHAIN_WORDS.SI, means: 'Delivers a project for a client and buys people for it from you.', kind: 'CLIENT', relationship: 'CLIENT', customerType: 'SI' },
  CUSTOMER_TYPE_NOT_SET: { word: CHAIN_WORDS.CUSTOMER_TYPE_NOT_SET, means: 'They buy from you. Say which kind of customer later.', kind: 'CLIENT', relationship: 'CLIENT', customerType: null },
  SUPPLIER: { word: CHAIN_WORDS.SUPPLIER, means: 'You buy people or work from them.', kind: 'VENDOR', relationship: 'SUPPLIER', customerType: null },
}

/** What the Add company form has typed. */
export interface AddCompanyTyped {
  name: string
  entityType: string
  domain: string
  slug: string
  contactName: string
  email: string
  invite: boolean
}

/**
 * The route and body Add company posts for an answer. `customerRow`
 * writes every customer answer, MSP and Prime Vendor too, as a customer
 * of that type on the clients door: a bill-to is a customer whatever it
 * is called. Null where no answer is chosen: nothing is posted.
 */
export function addCompanyRequest(
  position: AddPosition | '',
  typed: AddCompanyTyped,
  customerRow = false,
): { url: '/api/clients' | '/api/companies'; body: Record<string, unknown> } | null {
  if (position === '') return null
  const as = ADD_AS[position]
  const recording = position === 'NOT_CLASSIFIED'
  const relationship = customerRow && position !== 'SUPPLIER' && !recording ? 'CLIENT' : as.relationship
  const customerType: CustomerType | null = customerRow && (position === 'MSP' || position === 'PRIME') ? position : as.customerType
  const t = (s: string) => s.trim() || undefined
  if (!recording && relationship === 'CLIENT') {
    return {
      url: '/api/clients',
      body: {
        name: typed.name,
        contactName: t(typed.contactName),
        email: t(typed.email),
        domain: t(typed.domain),
        entityType: t(typed.entityType),
        address: t(typed.slug),
        invite: typed.invite && typed.email.trim() !== '',
        // Written on the new customer row in the same save (record 147).
        ...(customerType ? { customerType } : {}),
      },
    }
  }
  return {
    url: '/api/companies',
    body: {
      name: typed.name,
      kind: as.kind,
      // Nothing is sent for a company not classified yet.
      ...(recording ? {} : { relationship }),
      entityType: t(typed.entityType),
      domain: t(typed.domain),
      address: t(typed.slug),
    },
  }
}

/** The sentence when Save is pressed with no answer chosen on a bill-to. */
export const CHOOSE_CUSTOMER_TYPE = 'Choose what kind of customer they are: End Client, MSP, Prime Vendor or SI.'

// ── The fields that offer "+ Add" ──────────────────────────────────────

export type InlineField = 'CONSULTANT' | 'BILL_TO' | 'END_CLIENT' | 'SUPPLIER'

export interface InlineAddSpec {
  /** The existing form it opens, by its own title. */
  form: string
  /** The existing route that form posts to. Never a new one. */
  route: string
  /** What that route refuses without. "+ Add" is drawn only where the seat holds it. */
  needs: Permission
  /** The answers the form offers from this field, and the one it opens on (null: must choose). */
  choices: readonly AddPosition[]
  preset: AddPosition | null
  /** A customer of the chosen type, on the clients door. */
  customerRow: boolean
  /** Why "+ Add" is not drawn yet, though the seat could take it; null when it is live. */
  waitsOn: string | null
}

export const INLINE_ADD: Record<InlineField, InlineAddSpec> = {
  END_CLIENT: { form: 'Add company', route: '/api/clients', needs: 'assignments.write', choices: ['END_CLIENT'], preset: 'END_CLIENT', customerRow: true, waitsOn: null },
  BILL_TO: { form: 'Add company', route: '/api/clients', needs: 'assignments.write', choices: ['END_CLIENT', 'MSP', 'PRIME', 'SI'], preset: null, customerRow: true, waitsOn: null },
  SUPPLIER: { form: 'Add company', route: '/api/companies', needs: 'vendors.manage', choices: ['SUPPLIER'], preset: 'SUPPLIER', customerRow: false, waitsOn: null },
  CONSULTANT: {
    form: 'Add consultant',
    route: '/api/consultants',
    needs: 'consultants.write',
    choices: [],
    preset: null,
    customerRow: false,
    // Pax answer 9: a consultant added mid-placement starts as Candidate
    // with no email. POST /api/consultants requires an email and asks her
    // onto the bench by letter (`askOntoBench`), so opening it here would
    // send one. Live once supply gives that route a no-letter Candidate path.
    waitsOn: 'POST /api/consultants has no way to record a Candidate without sending her the bench ask by email (etyme-supply).',
  },
}

/** "+ Add" is drawn only where the field is live and its route would take it from this seat. */
export function mayInlineAdd(field: InlineField, permissions: readonly string[]): boolean {
  const spec = INLINE_ADD[field]
  return spec.waitsOn == null && hasPermission(permissions, spec.needs)
}

/** The field's options with the record just added, once, so it can be chosen. */
export function withAdded<T extends { id: string; name: string }>(options: readonly T[], made: { id: string; name: string }, build: (m: { id: string; name: string }) => T): T[] {
  return options.some((o) => o.id === made.id) ? [...options] : [...options, build(made)]
}
