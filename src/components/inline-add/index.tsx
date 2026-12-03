'use client'

/**
 * "+ Add" beside an entity field (D-007). Opens the existing create form
 * over the form it sits on, and hands back the record it wrote or linked
 * so the field can choose it. The form underneath keeps everything
 * typed: the dialog owns none of it, and Cancel only closes the dialog.
 *
 * Drawn only where the seat's permissions let the form's route take it
 * (`mayInlineAdd`), so no "+ Add" leads to a refusal.
 */

import { useState } from 'react'
import { AddCompanyModal } from './add-company'
import { AddConsultantInline } from './add-consultant'
import { AddContactInline } from './add-contact'
import { INLINE_ADD, INLINE_COMPANY_FIELDS, mayInlineAdd, type AddConsultantPurpose, type InlineField } from './rules'

export { INLINE_ADD, mayInlineAdd, withAdded, type AddConsultantPurpose, type InlineField } from './rules'

export interface Added {
  id: string
  name: string
  /** What the route said, to show beside the field. */
  says: string
  /** The contact's email, on a CONTACT field. */
  email?: string
}

export function InlineAdd({ field, permissions, onAdded, label = '+ Add', allowed, atCompanyId, atCompanyName, purpose }: {
  field: InlineField
  /** This use's own gate, replacing the route's permission (the decision queue: Owner or Admin). */
  allowed?: boolean
  /** CONTACT: the company the contact works at, fixed. */
  atCompanyId?: string
  atCompanyName?: string
  /** The seat's permissions, as `/api/me` gives them. */
  permissions: readonly string[]
  /** The record to choose on the field. */
  onAdded: (made: Added) => void
  label?: string
  /** CONSULTANT: why she is added (default PLACE). */
  purpose?: AddConsultantPurpose
}) {
  const [open, setOpen] = useState(false)
  if (!mayInlineAdd(field, permissions, allowed)) return null
  // PLACEMENT and TEAMMATE are not drawn here: a placement recorded in
  // place is a draft nobody chooses, and a teammate is named only once she
  // accepts, so neither hands a record back to the field. The money forms
  // open Record a placement and Invite teammate themselves
  // (lib/money/inline-placement). Never Add company for either.
  if (!INLINE_COMPANY_FIELDS.has(field) && field !== 'CONSULTANT' && field !== 'CONTACT') return null
  if (field === 'CONTACT' && !atCompanyId) return null
  const spec = INLINE_ADD[field]
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="text-[12px] font-semibold text-etyme-action hover:underline">
        {label}
      </button>
      {open && field === 'CONSULTANT' && (
        <AddConsultantInline purpose={purpose} onClose={() => setOpen(false)} onChosen={(made) => onAdded(made)} />
      )}
      {open && field === 'CONTACT' && atCompanyId && (
        <AddContactInline atCompanyId={atCompanyId} atCompanyName={atCompanyName} onClose={() => setOpen(false)} onChosen={(made) => onAdded(made)} />
      )}
      {open && INLINE_COMPANY_FIELDS.has(field) && (
        <AddCompanyModal
          title={spec.form}
          layer="z-[60]"
          choices={spec.choices}
          preset={spec.preset}
          customerRow={spec.customerRow}
          onClose={() => setOpen(false)}
          onCreated={(says, made) => { if (made) onAdded({ ...made, says }) }}
          // Already on this firm's list: choose that one.
          onOpenExisting={(id, name) => onAdded({ id, name, says: '' })}
        />
      )}
    </>
  )
}
