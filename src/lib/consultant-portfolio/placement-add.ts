/**
 * A consultant added from the placement form (Pax, D-007 answer 9): a
 * candidate on the firm's record, nobody emailed, every consent ask that
 * exists still applies. The words the route answers with.
 */

export function placementAddedSays(name: string, firm: string): string {
  return `${name} is added to ${firm} as a candidate. Nobody was emailed. The ask to join your bench can be sent from Bench.`
}

export function placementFoundSays(name: string, firm: string): string {
  return `${name} is already on ${firm}’s record, so that record is used. Nobody was emailed.`
}
