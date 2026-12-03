'use client'

/**
 * "+ Add" beside a consent-bearing person picker (D-007 rows 25 and 26).
 * Opens Add consultant in place; the person added is never chosen, and the
 * sentence it hands back names her yes (lib/document-stages/papers-inline-add).
 */

import { InlineAdd } from '@/components/inline-add'
import { addedForPapersSays, mayAddForPapers, type PapersPicker } from '@/lib/document-stages/papers-inline-add'

export function AddForPapers({ picker, permissions, onSays }: {
  picker: PapersPicker
  permissions: readonly string[]
  /** The sentence to show; the picker's own value is left as it was. */
  onSays: (says: string) => void
}) {
  if (!mayAddForPapers(picker, permissions)) return null
  // The dialog is a form drawn inside the picker's own form, and React
  // carries its submit up the tree: stopped here, so saving her never
  // files the petition or the request underneath.
  return (
    <span className="self-center" onSubmit={(e) => e.stopPropagation()}>
    <InlineAdd purpose={picker === 'PETITION' ? 'PETITION' : 'DOCUMENTS'}
      field="CONSULTANT"
      permissions={permissions}
      allowed
      onAdded={async (made) => {
        // Whether the letter left: the same reader the dialog used. A failed
        // read promises no letter.
        const mail = await fetch('/api/consultants?limit=1').then((r) => r.json()).then((b) => b?.data?.mailLeaves === true).catch(() => false)
        onSays(addedForPapersSays(picker, made.name, mail))
      }}
    />
    </span>
  )
}
