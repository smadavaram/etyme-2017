/**
 * The payout hold (record 140, last section). Approving an affiliate
 * payout waits for the owner's ruling on corrections, ended seats and the
 * three payout choices. Closing a month, drafting a payout and reading a
 * statement still work; only the approval is held.
 *
 * One constant. It is lifted by an edit here, in the commit that records
 * the owner's ruling, and never by a setting or a flag a seat can reach.
 */
export const PAYOUTS_AWAIT_OWNER_RULING = true

export const PAYOUT_HOLD_SAYS = 'Payouts wait for the owner’s ruling on corrections, ended seats and three payout choices.'
