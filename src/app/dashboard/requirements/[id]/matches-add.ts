/**
 * D-007 row 12 (decision 151): "+ Add" beside "Which prime vendor" and
 * "Which MSP" on Ask to add this firm. Pure: no database, no React.
 *
 * "Which prime vendor" opens Add company as a Supplier (the SUPPLIER
 * field): an ACTIVE supplier row, which the add-firm route reads into the
 * client's panel. "Which MSP" opens it as an MSP (RUNS_OUR_PROGRAM): an
 * ACTIVE MSP row. After the add the dialog re-reads GET add-firm, so the
 * firm is chosen only from what the route itself now offers.
 */

import { INLINE_ADD, mayInlineAdd, type InlineField } from '@/components/inline-add/rules'

export type ComesInAs = 'PRIME_VENDOR' | 'SUB_UNDER_MSP' | 'SUB_UNDER_PRIME'

/** The MSP field, live once the shared rules carry it. */
const RUNS_OUR_PROGRAM = 'RUNS_OUR_PROGRAM' as InlineField

/** The "+ Add" field beside the "Which …" picker for a way, or null where none is drawn. */
export function underAddField(way: ComesInAs): InlineField | null {
  if (way === 'SUB_UNDER_PRIME') return 'SUPPLIER'
  if (way === 'SUB_UNDER_MSP') return RUNS_OUR_PROGRAM in INLINE_ADD ? RUNS_OUR_PROGRAM : null
  return null
}

/** Whether "+ Add" is drawn beside the picker for this seat. */
export function mayAddUnder(way: ComesInAs, permissions: readonly string[]): boolean {
  const field = underAddField(way)
  return field != null && mayInlineAdd(field, permissions)
}

/** The sentence where there is no prime vendor to choose: never a pointer to another page. */
export function noPrimeSays(mayAdd: boolean): string {
  return mayAdd
    ? 'You have no prime vendor to put them under yet. Add one here with + Add.'
    : 'You have no prime vendor to put them under yet. Choose As a prime vendor, or Under your MSP.'
}

/**
 * The firm to choose after the re-read: the one just added, if the route
 * now offers it under this way. Otherwise null with the sentence to show,
 * so nothing is chosen that the route would refuse.
 */
export function chooseAdded(
  ways: readonly { comesInAs: ComesInAs; under?: readonly { id: string | null; name: string }[] }[],
  way: ComesInAs,
  made: { id: string; name: string },
): { id: string } | { says: string } {
  const under = ways.find((w) => w.comesInAs === way)?.under ?? []
  if (under.some((o) => o.id === made.id)) return { id: made.id }
  return { says: `${made.name} was added, but cannot be chosen here yet. It is on your Companies list.` }
}
