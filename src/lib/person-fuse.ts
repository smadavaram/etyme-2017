import { Prisma } from '@prisma/client'

/**
 * Two records joined into one, and split again (owner, 2026-12-15:
 * "Fuse with undo").
 *
 * ── What a join is ────────────────────────────────────────────────────
 *
 * A client confirms on the Duplicate check that two records are one
 * person. The older record survives. Every row that names the newer
 * record is moved to name the older one: placements, submissions,
 * timesheets, seats, documents, each firm's own notes. The newer record
 * is not deleted (a person row never is). It is emptied, its address
 * becomes a tombstone on a domain nothing can be sent to, the same way
 * an erased record's does, and it stays as the hidden copy.
 *
 * Nothing is blended. A fact is never copied from one record onto the
 * other, so there is nothing to un-blend: where both records hold a row
 * only one may hold (a profile, a current résumé, a submission to the
 * same job), the older record's stands and the newer record's stays on
 * the hidden copy, listed in the manifest.
 *
 * ── What a split is ───────────────────────────────────────────────────
 *
 * The manifest lists every row that moved, by table, column and id. A
 * split moves exactly those rows back and restores the address. Rows
 * written after the join belong to the surviving record and stay there:
 * nothing says which of two people a later timesheet was.
 *
 * ── Who may be joined on a company's word alone ───────────────────────
 *
 * Only two records nobody signs in to. A record somebody signs in to
 * shows that person everything on it: pay, papers, work authorization.
 * Joining it to a second record on a client's click would show one
 * person another person's record the moment the click was wrong, and a
 * split cannot un-show it. The standing rule (Pax, 2026-11-28,
 * lib/identity/linked-address) is that a sign-in address joins a record
 * only with the person's own yes, and that two records are joined "by a
 * person and a company". So such a pair stays two records, read as one
 * for tenure (lib/same-person), until the person says yes.
 *
 * ── What is never moved ───────────────────────────────────────────────
 *
 * The link rows themselves (IdentityMatch names both records on
 * purpose), and the two logs that say which record was read or who
 * acted at the time (AccessLog, Event): rewriting a log is not history.
 */

type Tx = Prisma.TransactionClient

/** The domain a joined record's own address is parked on. Reserved by RFC 2606, the erasure precedent. */
export const FUSED_DOMAIN = 'fused.invalid'
export const tombstoneFor = (personId: string) => `fused-${personId}@${FUSED_DOMAIN}`
export const isTombstone = (email: string) => email.endsWith(`@${FUSED_DOMAIN}`)

const NEVER_MOVED = new Set(['IdentityMatch', 'AccessLog', 'Event'])

type Anchor = 'Person' | 'ConsultantProfile'

export interface MovedRows { anchor: Anchor; model: string; column: string; ids: string[] }
export interface HeldRows extends MovedRows { why: string }

/** The hidden copy. Read only here. */
export interface FuseManifest {
  version: 1
  survivorId: string
  absorbedId: string
  /** The absorbed record's own address, put back on a split. */
  absorbedEmail: string
  /** Both had a profile: the absorbed one stayed on the hidden copy and its rows moved to the survivor's. */
  profiles: { from: string; to: string } | null
  moved: MovedRows[]
  held: HeldRows[]
}

/** Every column, in every table, that points at a row of `target`. Read from the data model, so a new table is covered the day it is added. */
export function linksTo(target: Anchor): { model: string; column: string }[] {
  return Prisma.dmmf.datamodel.models.flatMap((m) =>
    m.fields
      .filter((f) => f.kind === 'object' && f.type === target && (f.relationFromFields?.length ?? 0) === 1)
      .map((f) => ({ model: m.name, column: f.relationFromFields![0] }))
  )
}

const isUniqueClash = (e: unknown) => {
  const err = e as { code?: string; meta?: { code?: string }; message?: string }
  return err?.code === 'P2002' || err?.meta?.code === '23505' || /23505|unique constraint/i.test(String(err?.message ?? ''))
}

/**
 * One statement, tried. A row the other record already has one of is a
 * unique clash; inside a transaction that would end everything, so each
 * try stands on a savepoint and a clash is answered false.
 */
async function attempt(tx: Tx, act: () => Promise<unknown>): Promise<boolean> {
  await tx.$executeRawUnsafe('SAVEPOINT person_fuse_step')
  try {
    await act()
    await tx.$executeRawUnsafe('RELEASE SAVEPOINT person_fuse_step')
    return true
  } catch (e) {
    await tx.$executeRawUnsafe('ROLLBACK TO SAVEPOINT person_fuse_step')
    if (isUniqueClash(e)) return false
    throw e
  }
}

/**
 * Move named rows of one column from one id to another. Plain SQL, so
 * no row's "last changed" time moves and a split leaves the row as it
 * was. Tried together first; on a clash, one at a time.
 */
async function move(tx: Tx, model: string, column: string, ids: string[], from: string, to: string) {
  const sql = `UPDATE "${model}" SET "${column}" = $1 WHERE "${column}" = $2 AND "id" = ANY($3::text[])`
  const went: string[] = []
  const stayed: string[] = []
  if (await attempt(tx, () => tx.$executeRawUnsafe(sql, to, from, ids))) return { went: ids, stayed }
  for (const id of ids) (await attempt(tx, () => tx.$executeRawUnsafe(sql, to, from, [id])) ? went : stayed).push(id)
  return { went, stayed }
}

async function repoint(tx: Tx, anchor: Anchor, from: string, to: string, manifest: FuseManifest) {
  for (const { model, column } of linksTo(anchor)) {
    if (NEVER_MOVED.has(model)) continue
    const rows = await tx.$queryRawUnsafe<{ id: string }[]>(`SELECT "id" FROM "${model}" WHERE "${column}" = $1 ORDER BY "id"`, from)
    if (rows.length === 0) continue
    const { went, stayed } = await move(tx, model, column, rows.map((r) => r.id), from, to)
    if (went.length) manifest.moved.push({ anchor, model, column, ids: went })
    if (stayed.length) manifest.held.push({ anchor, model, column, ids: stayed, why: 'The surviving record already has one of its own.' })
  }
}

interface Record_ {
  id: string
  name: string
  primaryEmail: string
  createdAt: Date
  erasedAt: Date | null
  passwordHash: string | null
  credentials: number
  linked: number
  profileId: string | null
}

async function readRecord(tx: Tx, id: string): Promise<Record_ | null> {
  const p = await tx.person.findUnique({
    where: { id },
    select: {
      id: true, name: true, primaryEmail: true, createdAt: true, erasedAt: true, passwordHash: true,
      consultant: { select: { id: true } },
      _count: { select: { credentials: true, linkedSignInAddresses: true } },
    },
  })
  if (!p) return null
  return {
    id: p.id, name: p.name, primaryEmail: p.primaryEmail, createdAt: p.createdAt, erasedAt: p.erasedAt, passwordHash: p.passwordHash,
    credentials: p._count.credentials, linked: p._count.linkedSignInAddresses, profileId: p.consultant?.id ?? null,
  }
}

/** Somebody signs in to this record: a sign-in was made, a password was set, or a second address was linked. */
export const signsIn = (r: { passwordHash: string | null; credentials: number; linked: number }) =>
  r.credentials > 0 || r.linked > 0 || !!r.passwordHash

/** The older record survives; on a tie, the smaller id, so the answer is the same whichever way round they are named. */
export function survivorOf<T extends { id: string; createdAt: Date }>(a: T, b: T): [survivor: T, absorbed: T] {
  const aFirst = a.createdAt.getTime() !== b.createdAt.getTime() ? a.createdAt < b.createdAt : a.id < b.id
  return aFirst ? [a, b] : [b, a]
}

export const WAITS_FOR_THE_PERSON =
  'The two records stay apart for now, because somebody signs in to one of them, and joining a record somebody signs in to needs that person’s own yes. Tenure already counts them as one person here.'

export type FuseAnswer =
  | { fused: true; fusionId: string; survivorId: string; absorbedId: string; moved: number; held: number; says: string }
  | { fused: false; why: 'SIGNS_IN' | 'ERASED' | 'ALREADY_JOINED' | 'NOT_FOUND'; says: string }

const count = (rows: { ids: string[] }[]) => rows.reduce((n, r) => n + r.ids.length, 0)
const items = (n: number) => (n === 1 ? '1 item' : `${n} items`)

/**
 * Join two records a company confirmed as one person. Call inside a
 * transaction: the whole join lands or none of it does.
 */
export async function fuseRecords(
  tx: Tx,
  input: { companyId: string; identityMatchId: string; aId: string; bId: string; actorPersonId: string; now?: Date }
): Promise<FuseAnswer> {
  const now = input.now ?? new Date()
  // Both rows are held for the length of the join, in id order, so two
  // people confirming the same pair at once join it once.
  const [first, second] = [input.aId, input.bId].sort()
  await tx.$queryRawUnsafe(`SELECT "id" FROM "Person" WHERE "id" IN ($1, $2) ORDER BY "id" FOR UPDATE`, first, second)

  const [a, b] = [await readRecord(tx, input.aId), await readRecord(tx, input.bId)]
  if (!a || !b || a.id === b.id) return { fused: false, why: 'NOT_FOUND', says: 'Those are not two records.' }
  if (a.erasedAt || b.erasedAt) return { fused: false, why: 'ERASED', says: 'One of these records was erased, so there is nothing to join.' }
  if (isTombstone(a.primaryEmail) || isTombstone(b.primaryEmail)) {
    return { fused: false, why: 'ALREADY_JOINED', says: 'One of these records is already joined into another.' }
  }
  if (signsIn(a) || signsIn(b)) return { fused: false, why: 'SIGNS_IN', says: WAITS_FOR_THE_PERSON }

  const [survivor, absorbed] = survivorOf(a, b)
  const manifest: FuseManifest = {
    version: 1, survivorId: survivor.id, absorbedId: absorbed.id, absorbedEmail: absorbed.primaryEmail,
    profiles: null, moved: [], held: [],
  }

  await repoint(tx, 'Person', absorbed.id, survivor.id, manifest)

  // A profile is one to a person. Where only the absorbed record had
  // one it has just moved with everything else. Where both did, the
  // absorbed one stayed behind, and what hangs from it (bench listings,
  // matches, groups) moves to the survivor's so it is still found.
  if (absorbed.profileId && survivor.profileId) {
    manifest.profiles = { from: absorbed.profileId, to: survivor.profileId }
    await repoint(tx, 'ConsultantProfile', absorbed.profileId, survivor.profileId, manifest)
  }

  await tx.person.update({ where: { id: absorbed.id }, data: { primaryEmail: tombstoneFor(absorbed.id) } })

  const row = await tx.personFusion.create({
    data: {
      companyId: input.companyId, identityMatchId: input.identityMatchId,
      survivorId: survivor.id, absorbedId: absorbed.id,
      manifest: manifest as unknown as Prisma.InputJsonValue,
      fusedById: input.actorPersonId, fusedAt: now,
    },
    select: { id: true },
  })

  const moved = count(manifest.moved)
  const held = count(manifest.held)
  return {
    fused: true, fusionId: row.id, survivorId: survivor.id, absorbedId: absorbed.id, moved, held,
    says:
      `Joined into one record, ${survivor.name}. ${items(moved)} moved over from the other record` +
      (held ? `, and ${items(held)} stayed on the copy because ${survivor.name} already had one of its own` : '') +
      '. A copy of both records is kept, so this can be split again from this page.',
  }
}

export type SplitAnswer =
  | { split: true; returned: number; leftBehind: number; addressRestored: boolean; says: string }
  | { split: false; why: 'NOT_FOUND' | 'JOINED_AGAIN_SINCE'; says: string }

/**
 * Split a join: every row the manifest lists goes back to the record it
 * came from. Call inside a transaction.
 */
export async function splitRecords(
  tx: Tx,
  input: { fusionId: string; actorPersonId: string; note: string; now?: Date }
): Promise<SplitAnswer> {
  const now = input.now ?? new Date()
  const fusion = await tx.personFusion.findUnique({ where: { id: input.fusionId } })
  if (!fusion || fusion.splitAt) return { split: false, why: 'NOT_FOUND', says: 'There is no join here to split.' }
  const manifest = fusion.manifest as unknown as FuseManifest

  await tx.$queryRawUnsafe(
    `SELECT "id" FROM "Person" WHERE "id" IN ($1, $2) ORDER BY "id" FOR UPDATE`,
    ...[manifest.survivorId, manifest.absorbedId].sort()
  )

  // Last joined, first split. If the surviving record was itself joined
  // into a third since, the rows this manifest names are on that third
  // record now, and moving "back" from here would move nothing.
  const since = await tx.personFusion.findFirst({
    where: { absorbedId: manifest.survivorId, splitAt: null, fusedAt: { gte: fusion.fusedAt } },
    select: { id: true },
  })
  if (since) {
    return { split: false, why: 'JOINED_AGAIN_SINCE', says: 'The joined record was joined into another one after this. Split that later join first, then this one.' }
  }

  let returned = 0
  let leftBehind = 0
  for (const m of [...manifest.moved].reverse()) {
    const [here, home] = m.anchor === 'Person'
      ? [manifest.survivorId, manifest.absorbedId]
      : [manifest.profiles!.to, manifest.profiles!.from]
    // Only rows still where the join put them. One that was since
    // deleted, or re-pointed by somebody, is not dragged back.
    const still = await tx.$queryRawUnsafe<{ id: string }[]>(
      `SELECT "id" FROM "${m.model}" WHERE "${m.column}" = $1 AND "id" = ANY($2::text[])`, here, m.ids
    )
    const { went } = still.length ? await move(tx, m.model, m.column, still.map((r) => r.id), here, home) : { went: [] as string[] }
    returned += went.length
    leftBehind += m.ids.length - went.length
  }

  // The address goes back unless somebody has taken it since.
  const taken =
    (await tx.person.findUnique({ where: { primaryEmail: manifest.absorbedEmail }, select: { id: true } })) ??
    (await tx.linkedSignInAddress.findUnique({ where: { email: manifest.absorbedEmail }, select: { id: true } }))
  const addressRestored = !taken
  if (addressRestored) await tx.person.update({ where: { id: manifest.absorbedId }, data: { primaryEmail: manifest.absorbedEmail } })

  await tx.personFusion.update({
    where: { id: fusion.id },
    data: { splitAt: now, splitById: input.actorPersonId, splitNote: input.note },
  })

  const back = await tx.person.findUnique({ where: { id: manifest.absorbedId }, select: { name: true } })
  return {
    split: true, returned, leftBehind, addressRestored,
    says:
      `Split back into two records. ${items(returned)} went back to ${back?.name ?? 'the second record'}.` +
      (leftBehind ? ` ${items(leftBehind)} had been changed or removed since the join and stayed where they are.` : '') +
      ' Anything written after the join stays on the record it was written to.' +
      (addressRestored ? '' : ' The second record’s address is in use on another record now, so it was not put back.'),
  }
}

/** The live join for a pair this company confirmed, if there is one. */
export async function liveFusionFor(
  db: Pick<Tx, 'personFusion'>,
  companyId: string,
  identityMatchId: string
): Promise<{ id: string; survivorId: string; absorbedId: string } | null> {
  return db.personFusion.findFirst({
    where: { companyId, identityMatchId, splitAt: null },
    select: { id: true, survivorId: true, absorbedId: true },
    orderBy: { fusedAt: 'desc' },
  })
}
