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
 * ── The person's own yes (owner, 2026-12-16: "Build it") ──────────────
 *
 * When a company confirms such a pair, each record somebody signs in to
 * is asked (PersonJoinAsk), on that person's own account page. They are
 * shown the company that asked and the other record's name, and nothing
 * else of it: no address, no pay, no papers before the yes. The join
 * runs when every record somebody signs in to has said yes. One no
 * keeps the two apart, and the no stands: the company cannot ask the
 * same question again by confirming again.
 *
 * Where one record is signed in to and the other is not, the one the
 * person signs in to stands, so their sign-in, their address and their
 * password are untouched. Where both are, the older stands and the
 * other's address is linked to it as a second sign-in address, the way
 * lib/identity/linked-address does on a person's own confirmation: both
 * said yes, which is that confirmation.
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
  /** Somebody signed in to the absorbed record and said yes: its address was linked to the survivor. Taken off on a split. */
  linkedAddressId?: string | null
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

/**
 * Which record stands. Where exactly one of the two is signed in to, it
 * is that one: the person keeps the address and password they use.
 * Otherwise the older.
 */
export function standingOf<T extends { id: string; createdAt: Date; passwordHash: string | null; credentials: number; linked: number }>(
  a: T, b: T
): [survivor: T, absorbed: T] {
  const [sa, sb] = [signsIn(a), signsIn(b)]
  if (sa !== sb) return sa ? [a, b] : [b, a]
  return survivorOf(a, b)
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
  // A record somebody signs in to is joined only on that person's own
  // yes to this very question. Read here, at the join, and not handed in
  // by the caller: no door can join such a pair by saying it asked.
  const signing = [a, b].filter(signsIn)
  if (signing.length) {
    const yes = await tx.personJoinAsk.count({
      where: { identityMatchId: input.identityMatchId, personId: { in: signing.map((r) => r.id) }, answer: 'YES' },
    })
    if (yes < signing.length) return { fused: false, why: 'SIGNS_IN', says: WAITS_FOR_THE_PERSON }
  }

  const [survivor, absorbed] = standingOf(a, b)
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

  // Somebody signed in to the absorbed record, and said yes. Their
  // address becomes a second sign-in address of the record that stands,
  // so the sign-in they already use opens it.
  if (signsIn(absorbed)) {
    const linkId = `fuse_${absorbed.id}`
    const linked = await attempt(tx, () =>
      tx.linkedSignInAddress.create({
        data: { id: linkId, personId: survivor.id, email: absorbed.primaryEmail, verifiedAt: now },
      })
    )
    manifest.linkedAddressId = linked ? linkId : null
  }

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

  // The second sign-in address the join made comes off first, so the
  // address is free to go back where it was.
  if (manifest.linkedAddressId) {
    await tx.linkedSignInAddress.deleteMany({
      where: { id: manifest.linkedAddressId, personId: manifest.survivorId, email: manifest.absorbedEmail },
    })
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


// ── The person's own yes ──────────────────────────────────────────────

/** What the company is shown about a pair that waits on a person. */
export interface AskState {
  /** Everybody asked about this pair, with what they said. */
  asked: { personId: string; name: string; answer: 'YES' | 'NO' | null }[]
  /** Asked just now, for the caller to tell (a notice is not written inside a transaction). */
  newlyAsked: string[]
  says: string
}

const list = (names: string[]) =>
  names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`

function saysFor(asked: AskState['asked']): string {
  const no = asked.filter((a) => a.answer === 'NO').map((a) => a.name)
  if (no.length) return `${list(no)} said no to the join, so the two records stay apart.`
  const open = asked.filter((a) => a.answer === null).map((a) => a.name)
  if (open.length) return `Waiting for ${list(open)} to say yes. The question is on their account page.`
  return ''
}

/**
 * Put the question to every record of the pair somebody signs in to.
 * A question already put is left as it is, answered or not: a no stands.
 * Call inside a transaction.
 */
export async function askThePeople(
  tx: Tx,
  input: { companyId: string; identityMatchId: string; aId: string; bId: string; actorPersonId: string; now?: Date }
): Promise<AskState> {
  const now = input.now ?? new Date()
  const [a, b] = [await readRecord(tx, input.aId), await readRecord(tx, input.bId)]
  if (!a || !b) return { asked: [], newlyAsked: [], says: '' }

  const newlyAsked: string[] = []
  for (const [me, other] of [[a, b], [b, a]] as const) {
    if (!signsIn(me)) continue
    const already = await tx.personJoinAsk.findUnique({
      where: { identityMatchId_personId: { identityMatchId: input.identityMatchId, personId: me.id } },
      select: { id: true },
    })
    if (already) continue
    // Tried, because two people can confirm the same pair at once.
    const made = await attempt(tx, () =>
      tx.personJoinAsk.create({
        data: {
          companyId: input.companyId, identityMatchId: input.identityMatchId,
          personId: me.id, otherId: other.id, askedById: input.actorPersonId, askedAt: now,
        },
      })
    )
    if (made) newlyAsked.push(me.id)
  }

  const rows = await tx.personJoinAsk.findMany({
    where: { identityMatchId: input.identityMatchId },
    select: { personId: true, answer: true },
    orderBy: { askedAt: 'asc' },
  })
  const nameOf = new Map([[a.id, a.name], [b.id, b.name]])
  const asked = rows.map((r) => ({
    personId: r.personId, name: nameOf.get(r.personId) ?? '', answer: (r.answer as 'YES' | 'NO' | null) ?? null,
  }))
  return { asked, newlyAsked, says: saysFor(asked) }
}

/**
 * The company took its confirmation back. Questions nobody answered and
 * yeses to a join that is no longer asked for go; a no is kept, so
 * confirming the pair again does not put the same question a second time.
 */
export async function withdrawAsks(db: Pick<Tx, 'personJoinAsk'>, identityMatchId: string) {
  await db.personJoinAsk.deleteMany({ where: { identityMatchId, OR: [{ answer: null }, { answer: 'YES' }] } })
}

export interface OpenAsk { id: string; company: string; otherName: string; askedAt: Date }

/**
 * The questions waiting for this person. Each names the company that
 * asked and the other record's name. Nothing else of the other record
 * is read here.
 */
export async function openAsksFor(
  db: Pick<Tx, 'personJoinAsk' | 'identityMatch' | 'person' | 'company'>,
  personId: string
): Promise<OpenAsk[]> {
  const asks = await db.personJoinAsk.findMany({
    where: { personId, answer: null },
    select: { id: true, companyId: true, identityMatchId: true, otherId: true, askedAt: true },
    orderBy: { askedAt: 'asc' },
    take: 50,
  })
  if (asks.length === 0) return []
  const [stillAsked, others, companies] = await Promise.all([
    db.identityMatch.findMany({
      where: { id: { in: asks.map((a) => a.identityMatchId) }, state: 'CONFIRMED' },
      select: { id: true },
    }),
    db.person.findMany({
      where: { id: { in: asks.map((a) => a.otherId) }, erasedAt: null },
      select: { id: true, name: true, primaryEmail: true },
    }),
    db.company.findMany({ where: { id: { in: asks.map((a) => a.companyId) } }, select: { id: true, name: true } }),
  ])
  const live = new Set(stillAsked.map((m) => m.id))
  const other = new Map(others.filter((p) => !isTombstone(p.primaryEmail)).map((p) => [p.id, p.name]))
  const company = new Map(companies.map((c) => [c.id, c.name]))
  return asks
    .filter((a) => live.has(a.identityMatchId) && other.has(a.otherId))
    .map((a) => ({ id: a.id, company: company.get(a.companyId) ?? 'A company', otherName: other.get(a.otherId)!, askedAt: a.askedAt }))
}

export type AskAnswer =
  | {
      answered: true
      joined: boolean
      /** The record the person was signed in to is now part of the other one: this session no longer opens anything. */
      signInAgain: boolean
      says: string
      /** For the caller to tell, after the transaction. */
      tell: { companyId: string; askedById: string; personName: string; newlyAsked: string[] }
    }
  | { answered: false; why: 'NOT_FOUND' | 'ALREADY_ANSWERED' | 'WITHDRAWN'; says: string }

/**
 * The person answers. `personId` is the signed-in person, read from the
 * session by the caller: a question is answered only by the record it
 * was put to. Call inside a transaction.
 */
export async function answerAsk(
  tx: Tx,
  input: { askId: string; personId: string; yes: boolean; now?: Date }
): Promise<AskAnswer> {
  const now = input.now ?? new Date()
  const ask = await tx.personJoinAsk.findUnique({ where: { id: input.askId } })
  // Somebody else's question reads exactly as no question.
  if (!ask || ask.personId !== input.personId) {
    return { answered: false, why: 'NOT_FOUND', says: 'There is no question here to answer.' }
  }
  if (ask.answer) return { answered: false, why: 'ALREADY_ANSWERED', says: 'You already answered this.' }

  const match = await tx.identityMatch.findUnique({
    where: { id: ask.identityMatchId },
    select: { id: true, state: true, personAId: true, personBId: true },
  })
  if (!match || match.state !== 'CONFIRMED') {
    return { answered: false, why: 'WITHDRAWN', says: 'The company took this question back, so there is nothing to answer.' }
  }

  await tx.personJoinAsk.update({ where: { id: ask.id }, data: { answer: input.yes ? 'YES' : 'NO', answeredAt: now } })
  const me = await tx.person.findUnique({ where: { id: ask.personId }, select: { name: true } })
  const tell = { companyId: ask.companyId, askedById: ask.askedById, personName: me?.name ?? '', newlyAsked: [] as string[] }

  if (!input.yes) {
    return { answered: true, joined: false, signInAgain: false, tell, says: 'Recorded. The two records stay apart.' }
  }

  const pair = { companyId: ask.companyId, identityMatchId: match.id, aId: match.personAId, bId: match.personBId, now }
  const answer = await fuseRecords(tx, { ...pair, actorPersonId: ask.personId })
  if (answer.fused) {
    const absorbedMe = answer.absorbedId === ask.personId
    return {
      answered: true, joined: true, signInAgain: absorbedMe, tell,
      says: absorbedMe
        ? 'Joined. This record is now part of your other record. Sign in again to open it. With a password, use your other record’s address.'
        : 'Joined. Everything from the other record is now on this one.',
    }
  }
  if (answer.why === 'SIGNS_IN') {
    // The other record is signed in to as well. If that began after the
    // company confirmed, nobody has put the question to it yet.
    const state = await askThePeople(tx, { ...pair, actorPersonId: ask.askedById })
    tell.newlyAsked = state.newlyAsked
    return {
      answered: true, joined: false, signInAgain: false, tell,
      says: 'Recorded. The other record is signed in to as well, so the join happens when its yes comes in too.',
    }
  }
  return { answered: true, joined: false, signInAgain: false, tell, says: `Recorded. ${answer.says}` }
}

/** Every pair this company confirmed that waits on a person, or that a person said no to. */
export async function waitingFor(
  db: Pick<Tx, 'personJoinAsk' | 'identityMatch' | 'person' | 'personFusion'>,
  companyId: string
): Promise<{ aId: string; bId: string; name: string; otherName: string; says: string; refused: boolean }[]> {
  const asks = await db.personJoinAsk.findMany({
    where: { companyId },
    select: { identityMatchId: true, personId: true, otherId: true, answer: true },
    orderBy: { askedAt: 'desc' },
    take: 400,
  })
  if (asks.length === 0) return []
  const matchIds = [...new Set(asks.map((a) => a.identityMatchId))]
  const [confirmed, joined, people] = await Promise.all([
    db.identityMatch.findMany({ where: { id: { in: matchIds }, companyId, state: 'CONFIRMED' }, select: { id: true, personAId: true, personBId: true } }),
    db.personFusion.findMany({ where: { identityMatchId: { in: matchIds }, splitAt: null }, select: { identityMatchId: true } }),
    db.person.findMany({ where: { id: { in: asks.flatMap((a) => [a.personId, a.otherId]) } }, select: { id: true, name: true } }),
  ])
  const done = new Set(joined.map((j) => j.identityMatchId))
  const nameOf = new Map(people.map((p) => [p.id, p.name]))
  return confirmed
    .filter((m) => !done.has(m.id))
    .map((m) => {
      const asked = asks
        .filter((a) => a.identityMatchId === m.id)
        .map((a) => ({ personId: a.personId, name: nameOf.get(a.personId) ?? '', answer: (a.answer as 'YES' | 'NO' | null) ?? null }))
      return {
        aId: m.personAId, bId: m.personBId,
        name: nameOf.get(m.personAId) ?? '', otherName: nameOf.get(m.personBId) ?? '',
        says: saysFor(asked), refused: asked.some((a) => a.answer === 'NO'),
      }
    })
    .filter((w) => w.says)
}
