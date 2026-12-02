/**
 * Whether a company still belongs in the outreach batch it was put in (D-009).
 * Pure.
 *
 * A batch decides its audience once, when the card is raised. A company can
 * lose its place after the yes: declassified, moved from Supplier to
 * Customer, or marked End client only. The sender asks this reader before
 * every letter and every follow-up, so a company that lost its place before
 * its letter goes is left out. The exclusion is permanent for that batch;
 * a new batch asks again.
 *
 * Positions come from `positionsFor` (the register row between the two
 * firms), never from the company's Kind. A prime above the firm holds
 * PRIME, which is a buyer's position: it is never a supplier.
 *
 * A candidate's update letter and a letter to one contact are not about a
 * company's position, so they are never judged here.
 */

import { supplierDirectionRefused } from '@/lib/counterparty/chain'
import type { Position } from '@/lib/counterparty'

export type MembershipStop = 'NO_LONGER_SUPPLIER' | 'NO_LONGER_CUSTOMER' | 'END_CLIENT_ONLY'

/** The positions that put a company on the buying side of the firm. */
const CUSTOMER_SIDE: readonly Position[] = ['CUSTOMER', 'PRIME', 'MSP']

export function membershipRefusal(i: {
  /** The batch's payload side: SUPPLIER, CUSTOMER, CANDIDATE or DIRECT. */
  side: string | null | undefined
  positions: readonly string[]
  firmClass: string | null | undefined
  companyName: string
}): { reason: MembershipStop; says: string } | null {
  if (i.side === 'SUPPLIER') {
    const endClient = supplierDirectionRefused(i.firmClass, i.companyName)
    if (endClient) return { reason: 'END_CLIENT_ONLY', says: `${endClient} Its letter was not sent.` }
    if (!i.positions.includes('SUPPLIER')) {
      return { reason: 'NO_LONGER_SUPPLIER', says: `${i.companyName} is no longer one of your suppliers on your record, so its letter was not sent.` }
    }
    return null
  }
  if (i.side === 'CUSTOMER') {
    if (!i.positions.some((p) => (CUSTOMER_SIDE as readonly string[]).includes(p))) {
      return { reason: 'NO_LONGER_CUSTOMER', says: `${i.companyName} is no longer one of your customers on your record, so its letter was not sent.` }
    }
    return null
  }
  return null
}

/** The batch page's sentence for a letter left out, by its stopped reason; null where the reason is not an exclusion. Pure. */
export function excludedWords(reason: string | null | undefined): string | null {
  switch (reason) {
    case 'NO_LONGER_SUPPLIER': return 'Excluded. The company is no longer one of your suppliers, so nothing was sent.'
    case 'NO_LONGER_CUSTOMER': return 'Excluded. The company is no longer one of your customers, so nothing was sent.'
    case 'END_CLIENT_ONLY': return 'Excluded. The company is marked End client only, so it cannot be your supplier and nothing was sent.'
    case 'REMOVED': return 'Excluded. A person removed it from this batch. Letters already sent stand.'
    case 'CANCELLED': return 'Excluded. The batch was cancelled. Letters already sent stand.'
    default: return null
  }
}

// ── What a person may do to a released batch ─────────────────────────

export type BatchAct = 'REMOVE' | 'PAUSE' | 'RESUME' | 'CANCEL'
export const BATCH_ACTS: readonly BatchAct[] = ['REMOVE', 'PAUSE', 'RESUME', 'CANCEL']

export const OUTREACH_BATCH_PAUSED = 'OUTREACH_BATCH_PAUSED'
export const OUTREACH_BATCH_RESUMED = 'OUTREACH_BATCH_RESUMED'
export const OUTREACH_BATCH_CANCELLED = 'OUTREACH_BATCH_CANCELLED'
export const OUTREACH_LETTER_REMOVED = 'OUTREACH_LETTER_REMOVED'

/** Paused by a person: the last pause or resume row wins. Pure. */
export function pausedByPerson(lastAction: string | null | undefined): boolean {
  return lastAction === OUTREACH_BATCH_PAUSED
}

export const BATCH_PAUSED_SAYS = 'Paused by a person. Nothing more is sent until somebody resumes it. Letters already sent stand.'

/** Who may change a released batch: the Owner, or the person its card was put to. Pure. */
export function mayChangeBatch(i: { isOwner: boolean; personId: string; cardOwnerId: string | null }): { ok: true } | { ok: false; says: string } {
  if (i.isOwner || (i.cardOwnerId !== null && i.personId === i.cardOwnerId)) return { ok: true }
  return { ok: false, says: 'Only the Owner, or the person this batch was put to for a yes, may remove, pause, resume or cancel it.' }
}

/**
 * Whether the act can be done on a batch in this state, and on this letter.
 * Null where it can; else the sentence. None of these asks a new yes. Pure.
 */
export function batchActRefusal(i: {
  act: BatchAct
  taskState: string
  paused: boolean
  letter?: { state: string; attempt: number; open: boolean } | null
}): string | null {
  if (i.taskState === 'PROPOSED') return 'Nobody has said yes to this batch yet, so nothing has gone. Say Not now on its card.'
  if (i.taskState !== 'APPROVED' && i.taskState !== 'RUNNING') return 'This batch is closed. Nothing more goes; anything more is a new batch and asks again.'
  if (i.act === 'PAUSE' && i.paused) return 'This batch is already paused.'
  if (i.act === 'RESUME' && !i.paused) return 'This batch is not paused.'
  if (i.act === 'REMOVE') {
    if (!i.letter) return 'Choose which letter to remove from this batch.'
    if (!i.letter.open) return 'That letter has nothing more to send, so there is nothing to remove.'
  }
  return null
}

/** The sentence a person reads after the act, in the same words as the control. Pure. */
export function batchActDone(act: BatchAct, who?: string): string {
  switch (act) {
    case 'REMOVE': return `Removed ${who ?? 'the contact'} from this batch. Nothing more goes to them from it.`
    case 'PAUSE': return 'Paused. Nothing more is sent until somebody resumes it.'
    case 'RESUME': return 'Resumed. Letters not yet sent go on the next run; nothing already sent goes again.'
    case 'CANCEL': return 'Cancelled. Nothing more is sent from this batch. Letters already sent stand.'
  }
}
