/**
 * Candidate groups (legacy parity B14).
 *
 * A firm keeps its own named lists of candidates, and adds many
 * candidates to a list at once. These are the rules: what a group may be
 * called, how many may be added in one go, what the answer says, and how
 * the list on the screen is narrowed to one group.
 *
 * A group grants nothing. Who a firm may read is decided where it always
 * was; the routes ask that question again for every candidate named, so a
 * list can never be the way a firm reaches somebody it may not read.
 *
 * Pure. No database, no clock.
 */

/** The longest name a group may have. */
export const GROUP_NAME_MAX = 60
/** The most candidates one request may add or remove. */
export const GROUP_BATCH_MAX = 500
/** The most groups one firm may keep. */
export const GROUPS_MAX = 200

export const GROUP_COPY = {
  all: 'All candidates',
  chipsLabel: 'Group',
  manage: 'Groups',
  add: 'Add to a group',
  addTitle: 'Add to a group',
  pick: 'Group',
  pickPrompt: 'Choose a group',
  newOption: 'A new group',
  newName: 'Name of the new group',
  newNameHelp: `Up to ${GROUP_NAME_MAX} characters. Only your firm sees your groups; a candidate never does.`,
  confirmAdd: 'Add',
  remove: 'Remove from this group',
  manageTitle: 'Your groups',
  manageEmpty: 'No groups yet. Select candidates in the table, then choose Add to a group.',
  rename: 'Rename',
  save: 'Save',
  cancel: 'Cancel',
  delete: 'Delete',
  deleteHelp: 'Deleting a group removes the list only. The candidates stay as they are.',
  create: 'Create group',
  nameMissing: 'Give the group a name.',
  nameTooLong: `Keep the name to ${GROUP_NAME_MAX} characters or fewer.`,
  nameNotText: 'The name must be text.',
  nameTaken: 'Your firm already has a group with that name.',
  tooManyGroups: `Your firm has ${GROUPS_MAX} groups, which is the most it can keep. Delete one to add another.`,
  noneChosen: 'Choose at least one candidate.',
  idsNotList: 'Send the candidates as a list.',
  tooMany: `Add or remove up to ${GROUP_BATCH_MAX} candidates at a time.`,
  notFound: 'That group is not here.',
  tableOnly: 'Selecting many candidates works in the table view.',
} as const

export type NameRead = { ok: true; name: string } | { ok: false; error: string }

/** A group's name, tidied, or the sentence that says why it was refused. */
export function readGroupName(raw: unknown): NameRead {
  if (raw === undefined || raw === null) return { ok: false, error: GROUP_COPY.nameMissing }
  if (typeof raw !== 'string') return { ok: false, error: GROUP_COPY.nameNotText }
  const name = raw
    .split('')
    .map((c) => (c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127 ? ' ' : c))
    .join('')
    .replace(/\s+/g, ' ')
    .trim()
  if (!name) return { ok: false, error: GROUP_COPY.nameMissing }
  if (name.length > GROUP_NAME_MAX) return { ok: false, error: GROUP_COPY.nameTooLong }
  return { ok: true, name }
}

/** Two names are the same group name when they differ only by case. */
export function nameKey(name: string): string {
  return name.trim().toLowerCase()
}

/** Whether a firm already keeps a group of this name, leaving one group out (a rename of itself). */
export function nameTaken(name: string, existing: { id: string; name: string }[], exceptId?: string): boolean {
  const key = nameKey(name)
  return existing.some((g) => g.id !== exceptId && nameKey(g.name) === key)
}

export type IdsRead = { ok: true; ids: string[] } | { ok: false; error: string }

/**
 * The candidates one request names: a list of ids, each once, in the
 * order first given. Anything that is not a plain id is refused whole,
 * so a request is never half read.
 */
export function readCandidateIds(raw: unknown): IdsRead {
  if (!Array.isArray(raw)) return { ok: false, error: GROUP_COPY.idsNotList }
  const ids: string[] = []
  const seen = new Set<string>()
  for (const v of raw) {
    if (typeof v !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(v)) return { ok: false, error: GROUP_COPY.idsNotList }
    if (!seen.has(v)) { seen.add(v); ids.push(v) }
  }
  if (ids.length === 0) return { ok: false, error: GROUP_COPY.noneChosen }
  if (ids.length > GROUP_BATCH_MAX) return { ok: false, error: GROUP_COPY.tooMany }
  return { ok: true, ids }
}

export interface AddOutcome {
  /** Newly put on the list by this request. */
  added: number
  /** Named, but already on the list. */
  already: number
  /** Named, but not a candidate this firm may read; left out, and not said which. */
  leftOut: number
}

/**
 * What one bulk add came to. `asked` are the ids named, `readable` the
 * ones this firm may read, `members` the ones already on the list.
 */
export function addOutcome(asked: string[], readable: Iterable<string>, members: Iterable<string>): AddOutcome & { toAdd: string[] } {
  const may = new Set(readable)
  const has = new Set(members)
  const toAdd: string[] = []
  let already = 0
  let leftOut = 0
  for (const id of new Set(asked)) {
    if (!may.has(id)) leftOut++
    else if (has.has(id)) already++
    else toAdd.push(id)
  }
  return { added: toAdd.length, already, leftOut, toAdd }
}

const people = (n: number) => (n === 1 ? '1 candidate' : `${n} candidates`)

/** The sentence a bulk add answers with. It never names who was left out. */
export function addedSays(group: string, o: AddOutcome): string {
  const parts: string[] = []
  parts.push(o.added > 0 ? `Added ${people(o.added)} to ${group}.` : `Nobody new was added to ${group}.`)
  if (o.already > 0) parts.push(o.already === 1 ? '1 was already in it.' : `${o.already} were already in it.`)
  if (o.leftOut > 0) parts.push(o.leftOut === 1 ? '1 is not on your candidates list and was left out.' : `${o.leftOut} are not on your candidates list and were left out.`)
  return parts.join(' ')
}

/** The sentence a bulk remove answers with. */
export function removedSays(group: string, removed: number): string {
  return removed > 0 ? `Removed ${people(removed)} from ${group}.` : `Nobody named was in ${group}.`
}

/** One group as the screen is given it. */
export interface GroupShown {
  id: string
  name: string
  /** Ids of the candidates on it that this firm may read today. */
  members: string[]
}

/** Groups in the order a person looks for them: by name, without regard to case. */
export function sortGroups<T extends { name: string }>(groups: T[]): T[] {
  return [...groups].sort((a, b) => nameKey(a.name).localeCompare(nameKey(b.name)) || a.name.localeCompare(b.name))
}

export const ALL_GROUPS = 'ALL'

/** The filter chips: everybody first, then each group with how many of the listed rows are on it. */
export function groupChips(groups: GroupShown[], rowIds: string[], total: number): { key: string; label: string; count: number }[] {
  const listed = new Set(rowIds)
  return [
    { key: ALL_GROUPS, label: GROUP_COPY.all, count: total },
    ...sortGroups(groups).map((g) => ({ key: g.id, label: g.name, count: g.members.filter((id) => listed.has(id)).length })),
  ]
}

/** The rows of one group, in the list's own order. Everybody, where no group or an unknown one is chosen. */
export function rowsOfGroup<T extends { id: string }>(rows: T[], groups: GroupShown[], chosen: string): T[] {
  if (chosen === ALL_GROUPS) return rows
  const g = groups.find((x) => x.id === chosen)
  if (!g) return rows
  const on = new Set(g.members)
  return rows.filter((r) => on.has(r.id))
}

/** The chosen group, or everybody where the chosen one is gone (deleted in another tab). */
export function chosenOrAll(groups: GroupShown[], chosen: string): string {
  return chosen !== ALL_GROUPS && groups.some((g) => g.id === chosen) ? chosen : ALL_GROUPS
}

/** The words on the bulk button, with the count selected. */
export function addButtonSays(selected: number): string {
  return `${GROUP_COPY.add} (${selected})`
}
