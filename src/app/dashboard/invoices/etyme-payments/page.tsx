'use client'

import { EtymePaymentsQueue } from '@/components/staff/etyme-payments-queue'

/** Etyme staff: payments to Etyme and refunds (decision 189 rule 6). The queue itself is shared with the Superadmin page. */
export default function EtymePaymentsPage() {
  return <EtymePaymentsQueue />
}
