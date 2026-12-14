import { prisma } from '@/lib/db'
import type { CallerContext } from '@/lib/api-context'
import type { RowResult } from '@/lib/importable'
import { readTypedDomain, identityDomain, notedDomain, consumerDomainSays, namesakeSays, type OwnRecord } from '@/lib/counterparty'
import { onEtymeAskToLinkSays } from '@/lib/supplier-list'
import {
  lookBeforeRecordingAmong,
  writeRecord,
  refusedFound,
  uniqueSlug,
  slugify,
  RESERVED_SLUGS,
  reservedNameSays,
  ownCompanySays,
  onYourListAlreadySays,
  EITHER_SIDE,
} from '@/app/api/companies/record'
import { keepNote } from '@/app/api/companies/twins'

/**
 * One row of a Companies sheet (Pax's ruling of 2026-12-14: the same
 * pattern as the candidate import, the same field set as the company
 * record on screen, the same validation, the same duplicate check by
 * name).
 *
 * The three boxes are the ones Edit shows on Companies: name, domain,
 * entity type. A row is read by the screen's own readers and written by
 * the screen's own door (`lookBeforeRecordingAmong`, the same look as
 * `lookBeforeRecording` over a list read once, then `writeRecord`), never
 * a second rule: a sheet can do nothing Add a company cannot. So a row
 * lands as "not classified yet", with no position, no agreement, nobody
 * seated and nothing emailed, and a firm already on Etyme is never copied.
 *
 * Where the screen refuses a company already on the list, the sheet does
 * the candidate import's thing instead: it makes no second record, fills
 * a box that was empty, and overwrites nothing anybody typed.
 */

// ── Reading a row: the screen's validation ────────────────────────────

/** The name box, as Edit on Companies reads it. */
export const NAME_TOO_SHORT = 'Give the company’s name, at least two letters.'
export const NAME_TOO_LONG = 'Keep the name under 120 letters.'

export interface CompanyRowRead {
  values: { name: string; domain?: string; entityType?: string }
  problems: string[]
}

/**
 * One row's three boxes, read as the screen reads them: the name trimmed,
 * two to 120 letters and never a reserved one; the domain by
 * `readTypedDomain`, so an email address gives its domain and anything
 * unreadable is refused in a sentence; the entity type trimmed to 60.
 * Pure.
 */
export function readCompanyRow(raw: Record<string, unknown>): CompanyRowRead {
  const problems: string[] = []
  const name = String(raw.name ?? '').trim()
  if (name.length < 2) problems.push(NAME_TOO_SHORT)
  else if (name.length > 120) problems.push(NAME_TOO_LONG)
  else if (RESERVED_SLUGS.has(slugify(name))) problems.push(reservedNameSays(name))

  const values: CompanyRowRead['values'] = { name }
  const box = readTypedDomain(typeof raw.domain === 'string' ? raw.domain : null)
  if (!box.ok) problems.push(box.says)
  else if (box.domain) values.domain = box.domain

  const entityType = typeof raw.entityType === 'string' ? raw.entityType.trim().slice(0, 60) : ''
  if (entityType) values.entityType = entityType
  return { values, problems }
}

/**
 * Every row of the sheet, read the screen's way, before the preview and
 * before anything is written. A row the sheet reader already refused (no
 * name) keeps its own sentence and gains none.
 */
export function readCompanyRows(parsed: readonly RowResult[]): RowResult[] {
  return parsed.map((r) => {
    if (typeof r.values.name !== 'string' || !r.values.name.trim()) return r
    const read = readCompanyRow(r.values)
    const problems = [...r.problems, ...read.problems]
    return { ...r, values: read.values, problems, ok: problems.length === 0 }
  })
}

// ── Writing a row: the screen's door ──────────────────────────────────

/** A firm on Etyme this firm does not work with: no copy, and where to ask. */
export const onEtymeRowSays = () => `${onEtymeAskToLinkSays(EITHER_SIDE)} Ask from the Companies page.`

/** Only a name was typed and a firm on Etyme holds it: the typed name and nothing more. */
export const sameNameOnEtymeRowSays = (name: string) =>
  `A company called ${name} is on Etyme already. If that is them, ask them to link from the Companies page. ` +
  `If it is a different company, add its web domain to this row so the two are told apart, then load the sheet again.`

/** The row was already on the list and a box that was empty is filled. */
export const filledOnListSays = (name: string, boxes: readonly string[]) =>
  `${name} was on your Companies list already, so no second record was made. Its ${boxes.join(' and ')} ${boxes.length > 1 ? 'were' : 'was'} empty and ${boxes.length > 1 ? 'are' : 'is'} filled in from this row.`

/** The row was already on the list and nothing on it changed. */
export const alreadyOnListSays = (name: string) =>
  `${name} is on your Companies list already, so no second record was made and nothing on it was changed.`

/** Another save took the same address between the look and the write. */
export const ROW_SLUG_RACE_SAYS = 'Another company took that name a moment ago. Load the sheet again and this row is read afresh.'

export interface CompanyRowOutcome {
  wrote: 'CREATED' | 'UPDATED' | 'NOTHING'
  /** Why the row was not written, where it was refused. */
  failure: string | null
  /** What the person is told about a row that was not refused. */
  says: string[]
}

/**
 * Write one row. `own` is the caller's own unclaimed records, read once
 * for the sheet and kept current here, so a name twice in one file is
 * recorded once.
 */
export async function writeCompanyRow(
  caller: CallerContext,
  values: { name: string; domain?: string; entityType?: string },
  own: OwnRecord[],
): Promise<CompanyRowOutcome> {
  const mine = caller.company!
  const name = values.name
  const typed = values.domain ?? null
  const look = await lookBeforeRecordingAmong(caller, { name, domain: typed, address: null }, own)

  if (look.found === 'TWIN') {
    // No second record. A box nobody filled is filled; nothing typed
    // before is overwritten (`keepNote` writes only into an empty box).
    const kept = await keepNote(prisma, { me: mine.id, companyId: look.twin.id, domain: typed, entityType: values.entityType })
    if (kept.domain) {
      const held = own.find((c) => c.id === look.twin.id)
      if (held && held.domain == null) held.domain = kept.domain
    }
    const boxes = [kept.domain ? 'domain' : null, kept.entityType ? 'entity type' : null].filter((b): b is string => b != null)
    return boxes.length > 0
      ? { wrote: 'UPDATED', failure: null, says: [filledOnListSays(look.twin.name, boxes)] }
      : { wrote: 'NOTHING', failure: null, says: [alreadyOnListSays(look.twin.name)] }
  }

  if (look.found === 'OWN_FIRM') return { wrote: 'NOTHING', failure: ownCompanySays(look.firm.name, ''), says: [] }

  if (look.found === 'ON_ETYME') {
    if (look.together) return { wrote: 'NOTHING', failure: null, says: [onYourListAlreadySays(look.firm.name)] }
    const says = onEtymeRowSays()
    await refusedFound(caller, look.firm.id, says)
    return { wrote: 'NOTHING', failure: says, says: [] }
  }

  if (look.found === 'SAME_NAME_ON_ETYME') {
    const says = sameNameOnEtymeRowSays(look.namesake.name)
    await refusedFound(caller, look.namesake.id, says)
    return { wrote: 'NOTHING', failure: says, says: [] }
  }

  try {
    const slug = await uniqueSlug(slugify(name) || 'company')
    const made = await prisma.$transaction(
      (tx) => writeRecord(tx, caller, { name, slug, domain: typed, entityType: values.entityType, country: null, currency: null }),
      { timeout: 20_000 }
    )
    own.push({ id: made.company.id, name: made.company.name, domain: made.noted })
    const personal = typed && !identityDomain(typed) && notedDomain(typed) ? consumerDomainSays(notedDomain(typed)!) : null
    return {
      wrote: 'CREATED',
      failure: null,
      says: [look.namesake ? namesakeSays(look.namesake) : null, personal].filter((s): s is string => s != null),
    }
  } catch (err: any) {
    if (err?.code === 'P2002') return { wrote: 'NOTHING', failure: ROW_SLUG_RACE_SAYS, says: [] }
    throw err
  }
}
