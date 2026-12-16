/**
 * Two records, one person, at one client.
 *
 * A client's compliance officer looks at two records, say "Rohan Menon"
 * from one supplier and "R. Menon" from another, and confirms on the
 * Identity screen that they are the same person. From then on that
 * person has ONE tenure at that client: every placement on either
 * record, read together.
 *
 * Ruled by Pax, 2026-12-14: "when two records are confirmed as the same
 * person, they merge into ONE person record ... the merged record's
 * tenure spans all of that person's placements automatically. There is
 * no separate tenure to combine; ... the computed tenure must read
 * across both."
 *
 * ── How it is done ───────────────────────────────────────────────────
 *
 * Tenure is computed, never typed (lib/tenure-days). So nothing is added
 * up here and nothing is stored: this file only answers "which records
 * are this person, at this client", and every reader that works out
 * tenure hands the placements of all of them to the one calculation.
 * Twelve months on one record and nine on the other are twenty-one
 * months, and two contracts over the same weeks are those weeks once,
 * because the calculation already unions the days.
 *
 * ── What it does not do ──────────────────────────────────────────────
 *
 * The two rows in the database are not fused. A person record carries a
 * sign-in, and the same record is read by every other firm it has been
 * sent to; a confirmation is one client's decision, taken from what that
 * client was shown (`IdentityMatch.companyId`), and it can be changed
 * back on the same screen. So the link is the client's, it changes
 * tenure at that client only, and undoing it puts both records back
 * exactly as they were. See docs/plans/duet-progress.md, "For Pax (one
 * person, one tenure)".
 *
 * Links chain: A confirmed with B, and B with C, is one person with
 * three records.
 */

import { prisma } from '@/lib/db'

/** One confirmed link, as the Identity screen saves it. */
export interface ConfirmedPair {
  personAId: string
  personBId: string
}

export interface OnePerson {
  /**
   * One key for every record that is the same person here. It is one of
   * the record ids, and the same one however the records are asked
   * about. A record nobody linked is its own key.
   */
  keyOf(personId: string): string
  /** Every record that is this person here, the one asked about first. */
  recordsOf(personId: string): string[]
  /** How many records that is. One, where nobody linked it. */
  countOf(personId: string): number
  /** The records to read for a list of people: theirs and every record linked to one of them. */
  widen(personIds: Iterable<string>): string[]
}

/** Works out who is one person from the confirmed links. No database. */
export function onePersonFrom(pairs: ConfirmedPair[]): OnePerson {
  // Union-find: each record points at another record of the same
  // person, and the root of the chain is the person's key.
  const parent = new Map<string, string>()
  const find = (id: string): string => {
    let root = id
    while (parent.has(root) && parent.get(root) !== root) root = parent.get(root)!
    // Point everything on the walk straight at the root.
    let cur = id
    while (parent.has(cur) && parent.get(cur) !== root) {
      const next = parent.get(cur)!
      parent.set(cur, root)
      cur = next
    }
    return root
  }
  for (const { personAId, personBId } of pairs) {
    if (!personAId || !personBId || personAId === personBId) continue
    if (!parent.has(personAId)) parent.set(personAId, personAId)
    if (!parent.has(personBId)) parent.set(personBId, personBId)
    const a = find(personAId)
    const b = find(personBId)
    if (a === b) continue
    // The smaller id is the key, so the key does not depend on the order
    // the links were confirmed in.
    if (a < b) parent.set(b, a)
    else parent.set(a, b)
  }

  const members = new Map<string, string[]>()
  for (const id of parent.keys()) {
    const key = find(id)
    members.set(key, [...(members.get(key) ?? []), id])
  }
  for (const list of members.values()) list.sort()

  const keyOf = (personId: string) => (parent.has(personId) ? find(personId) : personId)
  const recordsOf = (personId: string) => {
    const all = members.get(keyOf(personId))
    if (!all) return [personId]
    return [personId, ...all.filter((id) => id !== personId)]
  }
  return {
    keyOf,
    recordsOf,
    countOf: (personId) => recordsOf(personId).length,
    widen: (personIds) => {
      const out = new Set<string>()
      for (const id of personIds) for (const r of recordsOf(id)) out.add(r)
      return [...out]
    },
  }
}

/** Nobody is linked: every record is its own person. */
export const EVERY_RECORD_APART: OnePerson = onePersonFrom([])

/**
 * Who is one person at this client: the links its own staff confirmed.
 *
 * Only CONFIRMED links count. A suggestion nobody has decided, and a
 * pair somebody said are two people, change nothing. Another client's
 * links are not read: what one client decided about two records is not
 * a fact at the next client.
 */
export async function onePersonAt(
  clientCompanyId: string,
  db: Pick<typeof prisma, 'identityMatch' | 'personFusion'> = prisma
): Promise<OnePerson> {
  const pairs = await db.identityMatch.findMany({
    where: { companyId: clientCompanyId, state: 'CONFIRMED' },
    select: { personAId: true, personBId: true },
  })
  if (pairs.length === 0) return EVERY_RECORD_APART

  // A confirmed pair that was joined into one record (lib/person-fuse)
  // is one record now, not two read as one: the second is an emptied
  // copy, kept only so the join can be split. Each link is read as
  // naming the record the copy was joined into, so the joined pair
  // drops out and a chain through the copy still holds.
  const named = [...new Set(pairs.flatMap((p) => [p.personAId, p.personBId]))]
  const joins = await db.personFusion.findMany({
    where: { absorbedId: { in: named }, splitAt: null },
    select: { absorbedId: true, survivorId: true },
  })
  if (joins.length === 0) return onePersonFrom(pairs)
  const into = new Map(joins.map((j) => [j.absorbedId, j.survivorId]))
  const standing = (id: string) => {
    let at = id
    for (let hops = 0; into.has(at) && hops < 8; hops++) at = into.get(at)!
    return at
  }
  return onePersonFrom(pairs.map((p) => ({ personAId: standing(p.personAId), personBId: standing(p.personBId) })))
}

/** "Counted across 2 records confirmed as one person." For a row whose tenure reads more than one record. */
export function countedAcrossSays(records: number): string | null {
  return records > 1 ? `Counted across ${records} records confirmed as one person.` : null
}

/**
 * Lines grouped by person, not by record.
 *
 * Each group holds the lines of every record that is the same person,
 * and goes by the record on its first line, so the name and the id a
 * reader prints for the group belong to one record. The lines keep
 * their own record ids.
 */
export function byOnePerson<T extends { personId: string }>(lines: T[], one: OnePerson): Map<string, T[]> {
  const groups = new Map<string, { goesBy: string; lines: T[] }>()
  for (const l of lines) {
    const key = one.keyOf(l.personId)
    const g = groups.get(key)
    if (g) g.lines.push(l)
    else groups.set(key, { goesBy: l.personId, lines: [l] })
  }
  return new Map([...groups.values()].map((g) => [g.goesBy, g.lines]))
}
