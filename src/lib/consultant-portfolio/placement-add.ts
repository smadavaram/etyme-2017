/**
 * A consultant added from the placement form (decision 151, Sharath via
 * Pax, 2026-12-02, superseding D-007 answer 9): her consent comes first,
 * so the bench invitation is sent to her, and the placement is recorded
 * only once she says yes. A letter is promised only where mail can leave
 * (`mailLeaves`). The words the route answers with.
 */
import type { InviteMail } from '@/lib/bench-filter'

export function placementAddedSays(name: string, firm: string, mail: InviteMail): string {
  const placed = 'The placement can be recorded once they say yes.'
  if (mail === 'EMAILED') {
    return `${name} is added to ${firm} as a candidate. An invitation to your bench has gone to them. ${placed}`
  }
  if (mail === 'KEPT') {
    return `${name} is added to ${firm} as a candidate. No email can be sent from here yet, so the invitation to your bench is waiting. Send it from Bench. ${placed}`
  }
  return `${name} is added to ${firm} as a candidate. The invitation to your bench could not be emailed. Send it from Bench. ${placed}`
}

export function placementFoundSays(name: string, firm: string): string {
  return `${name} is already on ${firm}’s record, so that record is used. No new invitation was sent. The placement can be recorded once they have said yes to your bench.`
}
