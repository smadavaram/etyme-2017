import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  ALL_GROUPS, GROUP_BATCH_MAX, GROUP_COPY, GROUP_NAME_MAX, GROUPS_MAX,
  addButtonSays, addOutcome, addedSays, chosenOrAll, groupChips, nameKey, nameTaken,
  readCandidateIds, readGroupName, removedSays, rowsOfGroup, sortGroups, type GroupShown,
} from '@/lib/candidate-groups'

/**
 * Legacy parity B14: candidate groups, and adding many candidates at
 * once. The rules a name and a list of candidates are read by, what a
 * bulk add comes to, and that the screen and its routes agree on every
 * field.
 */
const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')
const PARTS = read('src/app/dashboard/consultants/groups.tsx')
const PAGE = read('src/app/dashboard/consultants/page.tsx')
const LIST = read('src/app/api/candidate-groups/route.ts')
const ONE = read('src/app/api/candidate-groups/[id]/route.ts')
const MEMBERS = read('src/app/api/candidate-groups/[id]/members/route.ts')
const SHARED = read('src/app/api/candidate-groups/shared.ts')
const SCHEMA = read('prisma/schema.prisma')
const model = (name: string) => SCHEMA.slice(SCHEMA.indexOf(`model ${name} {`), SCHEMA.indexOf('}', SCHEMA.indexOf(`model ${name} {`)))

const g = (id: string, name: string, members: string[] = []): GroupShown => ({ id, name, members })

describe('what a group name may be', () => {
  it('nothing, null and blank are a missing name', () => {
    for (const raw of [undefined, null, '', '   ', '\n\t']) expect(readGroupName(raw)).toEqual({ ok: false, error: GROUP_COPY.nameMissing })
  })

  it('anything that is not text is refused as not text', () => {
    for (const raw of [7, true, ['Java'], { name: 'Java' }]) expect(readGroupName(raw)).toEqual({ ok: false, error: GROUP_COPY.nameNotText })
  })

  it('a name is trimmed and its inner spaces collapsed', () => {
    expect(readGroupName('  Java   bench \n March ')).toEqual({ ok: true, name: 'Java bench March' })
  })

  it('a control character becomes a space, never part of the name', () => {
    expect(readGroupName(`Java${String.fromCharCode(0)}bench${String.fromCharCode(127)}`)).toEqual({ ok: true, name: 'Java bench' })
  })

  it('a name of exactly the limit is taken and one longer is refused, never cut', () => {
    expect(readGroupName('a'.repeat(GROUP_NAME_MAX))).toEqual({ ok: true, name: 'a'.repeat(GROUP_NAME_MAX) })
    expect(readGroupName('a'.repeat(GROUP_NAME_MAX + 1))).toEqual({ ok: false, error: GROUP_COPY.nameTooLong })
  })

  it('the limit is measured after tidying, so padding does not refuse a good name', () => {
    expect(readGroupName(`   ${'a'.repeat(GROUP_NAME_MAX)}   `).ok).toBe(true)
  })

  it('two names that differ only by case are the same name', () => {
    expect(nameKey(' Java Bench ')).toBe(nameKey('java bench'))
    expect(nameTaken('JAVA BENCH', [{ id: 'g1', name: 'Java bench' }])).toBe(true)
    expect(nameTaken('Java bench 2', [{ id: 'g1', name: 'Java bench' }])).toBe(false)
  })

  it('a group may be renamed to its own name in another case', () => {
    expect(nameTaken('JAVA BENCH', [{ id: 'g1', name: 'Java bench' }], 'g1')).toBe(false)
    expect(nameTaken('JAVA BENCH', [{ id: 'g1', name: 'Java bench' }, { id: 'g2', name: 'java bench' }], 'g1')).toBe(true)
  })
})

describe('what a list of candidates may be', () => {
  it('anything that is not a list is refused', () => {
    for (const raw of [undefined, null, 'c1', 3, { 0: 'c1' }]) expect(readCandidateIds(raw)).toEqual({ ok: false, error: GROUP_COPY.idsNotList })
  })

  it('an empty list is refused with the sentence that says to choose somebody', () => {
    expect(readCandidateIds([])).toEqual({ ok: false, error: GROUP_COPY.noneChosen })
  })

  it('a list holding anything but plain ids is refused whole, never half read', () => {
    for (const bad of [7, null, '', 'has space', 'a/b', "x' OR 1=1", 'a'.repeat(65), { id: 'c1' }]) {
      expect(readCandidateIds(['c1', bad, 'c2'])).toEqual({ ok: false, error: GROUP_COPY.idsNotList })
    }
  })

  it('a candidate named twice is read once, in the order first given', () => {
    expect(readCandidateIds(['c2', 'c1', 'c2', 'c3', 'c1'])).toEqual({ ok: true, ids: ['c2', 'c1', 'c3'] })
  })

  it('the most at once is taken and one more is refused', () => {
    const many = Array.from({ length: GROUP_BATCH_MAX }, (_, i) => `c${i}`)
    expect(readCandidateIds(many)).toEqual({ ok: true, ids: many })
    expect(readCandidateIds([...many, 'one-more'])).toEqual({ ok: false, error: GROUP_COPY.tooMany })
  })

  it('the limit counts people, so repeats of one person do not refuse a list', () => {
    expect(readCandidateIds(Array.from({ length: GROUP_BATCH_MAX + 50 }, () => 'c1'))).toEqual({ ok: true, ids: ['c1'] })
  })
})

describe('what one bulk add comes to', () => {
  it('everybody readable and new is added', () => {
    expect(addOutcome(['a', 'b', 'c'], ['a', 'b', 'c'], [])).toEqual({ added: 3, already: 0, leftOut: 0, toAdd: ['a', 'b', 'c'] })
  })

  it('somebody already on the list is counted and not added again', () => {
    expect(addOutcome(['a', 'b'], ['a', 'b'], ['b'])).toEqual({ added: 1, already: 1, leftOut: 0, toAdd: ['a'] })
  })

  it('somebody the firm may not read is left out, even where an old membership names them', () => {
    expect(addOutcome(['a', 'x'], ['a'], ['x'])).toEqual({ added: 1, already: 0, leftOut: 1, toAdd: ['a'] })
  })

  it('a name given twice is counted once', () => {
    expect(addOutcome(['a', 'a', 'a'], ['a'], [])).toEqual({ added: 1, already: 0, leftOut: 0, toAdd: ['a'] })
  })

  it('the three counts always add up to the people named', () => {
    const o = addOutcome(['a', 'b', 'c', 'd', 'e'], ['a', 'b', 'c'], ['c', 'zz'])
    expect(o.added + o.already + o.leftOut).toBe(5)
  })

  it('the answer says how many were added, in the singular for one', () => {
    expect(addedSays('Java bench', { added: 1, already: 0, leftOut: 0 })).toBe('Added 1 candidate to Java bench.')
    expect(addedSays('Java bench', { added: 12, already: 0, leftOut: 0 })).toBe('Added 12 candidates to Java bench.')
  })

  it('the answer says who was already in it and how many were left out, and never names anybody left out', () => {
    expect(addedSays('Java bench', { added: 2, already: 1, leftOut: 3 }))
      .toBe('Added 2 candidates to Java bench. 1 was already in it. 3 are not on your candidates list and were left out.')
    expect(addedSays('Java bench', { added: 0, already: 2, leftOut: 1 }))
      .toBe('Nobody new was added to Java bench. 2 were already in it. 1 is not on your candidates list and was left out.')
  })

  it('a bulk remove says how many left, or that nobody named was in it', () => {
    expect(removedSays('Java bench', 1)).toBe('Removed 1 candidate from Java bench.')
    expect(removedSays('Java bench', 4)).toBe('Removed 4 candidates from Java bench.')
    expect(removedSays('Java bench', 0)).toBe('Nobody named was in Java bench.')
  })
})

describe('the chips and the rows they filter', () => {
  const rows = [{ id: 'c1' }, { id: 'c2' }, { id: 'c3' }]
  const groups = [g('g2', 'python'), g('g1', 'Java', ['c3', 'c1', 'gone']), g('g3', 'Analysts', ['c2'])]

  it('groups are listed by name without regard to case', () => {
    expect(sortGroups(groups).map((x) => x.name)).toEqual(['Analysts', 'Java', 'python'])
  })

  it('the first chip is everybody with the number of rows listed', () => {
    expect(groupChips(groups, ['c1', 'c2', 'c3'], 3)[0]).toEqual({ key: ALL_GROUPS, label: GROUP_COPY.all, count: 3 })
  })

  it('each group chip counts only its members that are on the list being shown', () => {
    expect(groupChips(groups, ['c1', 'c2', 'c3'], 3).slice(1)).toEqual([
      { key: 'g3', label: 'Analysts', count: 1 },
      { key: 'g1', label: 'Java', count: 2 },
      { key: 'g2', label: 'python', count: 0 },
    ])
  })

  it('choosing a group shows its rows in the list’s own order', () => {
    expect(rowsOfGroup(rows, groups, 'g1')).toEqual([{ id: 'c1' }, { id: 'c3' }])
  })

  it('everybody is shown for the first chip, and for a group that is no longer there', () => {
    expect(rowsOfGroup(rows, groups, ALL_GROUPS)).toEqual(rows)
    expect(rowsOfGroup(rows, groups, 'deleted')).toEqual(rows)
  })

  it('an empty group shows no rows rather than everybody', () => {
    expect(rowsOfGroup(rows, groups, 'g2')).toEqual([])
  })

  it('a chosen group deleted elsewhere falls back to everybody', () => {
    expect(chosenOrAll(groups, 'g1')).toBe('g1')
    expect(chosenOrAll(groups, 'deleted')).toBe(ALL_GROUPS)
    expect(chosenOrAll([], ALL_GROUPS)).toBe(ALL_GROUPS)
  })

  it('the bulk button says what it does and how many are selected', () => {
    expect(addButtonSays(12)).toBe('Add to a group (12)')
  })
})

describe('the words a person reads', () => {
  const words = Object.values(GROUP_COPY).join(' ')

  it('say who sees a group and that deleting one leaves the candidates alone', () => {
    expect(GROUP_COPY.newNameHelp).toContain('Only your firm sees your groups')
    expect(GROUP_COPY.deleteHelp).toContain('The candidates stay as they are')
  })

  it('state each limit from the number the rules use', () => {
    expect(GROUP_COPY.nameTooLong).toContain(String(GROUP_NAME_MAX))
    expect(GROUP_COPY.tooMany).toContain(String(GROUP_BATCH_MAX))
    expect(GROUP_COPY.tooManyGroups).toContain(String(GROUPS_MAX))
  })

  it('use no dash as punctuation and none of the words the product does not say', () => {
    expect(words).not.toMatch(/[–—]| - /)
    expect(words.toLowerCase()).not.toMatch(/\bdesk\b|program office/)
  })
})

describe('the candidates screen: every field has its rule', () => {
  it('the table lets a seat select rows only where it may change groups', () => {
    expect(PAGE).toContain('selectable={cg.mayChange}')
  })

  it('the table shows the rows of the chosen group through the one rule', () => {
    expect(PAGE).toContain('data={rowsOfGroup(consultants, cg.groups, cg.chosen)}')
  })

  it('the chips are built by the one rule and labeled from the one place the words live', () => {
    expect(PARTS).toContain('options={groupChips(groups, rowIds, rowIds.length)}')
    expect(PARTS).toContain('label={GROUP_COPY.chipsLabel}')
  })

  it('a seat that may not change groups and has none sees no group controls at all', () => {
    expect(PARTS).toContain('if (groups.length === 0 && !mayChange) return null')
    expect(PARTS).toMatch(/\{mayChange && \(\s*<button type="button" onClick=\{onManage\}/)
  })

  it('the bulk button carries the count, and the remove button shows only inside a group', () => {
    expect(PARTS).toContain('{addButtonSays(selected)}')
    expect(PARTS).toMatch(/\{inGroup && \(\s*<button[^>]*onClick=\{onRemove\}/)
  })

  it('the add dialog says how many candidates are selected', () => {
    expect(PARTS).toContain("candidateIds.length === 1 ? '1 candidate selected.' : `${candidateIds.length} candidates selected.`")
  })

  it('the group picker is a labeled select of the firm’s groups, with a new group as the last choice', () => {
    expect(PARTS).toMatch(/<Field label=\{GROUP_COPY\.pick\}>\s*<Select name="group"/)
    expect(PARTS).toContain('{sorted.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}')
    expect(PARTS).toContain('<option value={NEW}>{GROUP_COPY.newOption}</option>')
  })

  it('a firm with no group yet starts on a new group, so the first add is one dialog', () => {
    expect(PARTS).toContain('useState<string>(sorted[0]?.id ?? NEW)')
  })

  it('the new name box shows only for a new group, is labeled, helped, and capped at the limit', () => {
    expect(PARTS).toMatch(/\{target === NEW && \([\s\S]*?<Field label=\{GROUP_COPY\.newName\} help=\{GROUP_COPY\.newNameHelp\} error=\{nameError\}>\s*<Input name="name"[^>]*maxLength=\{GROUP_NAME_MAX\}/)
  })

  it('a bad new name is said beside the box by the rule the route uses, before anything is sent', () => {
    const add = PARTS.slice(PARTS.indexOf('async function add()'), PARTS.indexOf('return (', PARTS.indexOf('async function add()')))
    expect(add.indexOf('readGroupName(name)')).toBeGreaterThan(-1)
    expect(add.indexOf('readGroupName(name)')).toBeLessThan(add.indexOf('fetch('))
    expect(add).toContain('setNameError(read.error); return')
  })

  it('a refusal about the name from the route lands beside the name box, any other beside the buttons', () => {
    expect(PARTS).toContain("if (e?.field === 'name') setNameError(e.message)")
    expect(PARTS).toContain("if (e?.field === 'name') onRefused(e.message)")
  })

  it('the manage dialog lists each group with its count, a rename and a delete named for the group', () => {
    expect(PARTS).toContain("{g.members.length === 1 ? '1 candidate' : `${g.members.length} candidates`}")
    expect(PARTS).toContain('aria-label={`${GROUP_COPY.rename} ${g.name}`}')
    expect(PARTS).toContain('aria-label={`${GROUP_COPY.delete} ${g.name}`}')
  })

  it('the rename box is labeled, capped at the limit and checked by the same rule before it is sent', () => {
    expect(PARTS).toMatch(/<Field label=\{GROUP_COPY\.rename\} error=\{editing\.error\}>\s*<Input name="rename"[^>]*maxLength=\{GROUP_NAME_MAX\}/)
    const rename = PARTS.slice(PARTS.indexOf('async function rename()'), PARTS.indexOf('return (', PARTS.indexOf('async function rename()')))
    expect(rename.indexOf('readGroupName(editing.name)')).toBeLessThan(rename.indexOf('send('))
  })

  it('the manage dialog says what deleting does, and says so only where there is a group to delete', () => {
    expect(PARTS).toContain('{groups.length > 0 && <p className="text-xs text-etyme-faint mb-4">{GROUP_COPY.deleteHelp}</p>}')
    expect(PARTS).toContain('{GROUP_COPY.manageEmpty}')
  })

  it('a group name is printed as text, never as markup', () => {
    expect(PARTS).not.toContain('dangerouslySetInnerHTML')
    expect(PAGE.slice(PAGE.indexOf('const cg = useCandidateGroups()'))).not.toContain('dangerouslySetInnerHTML')
  })

  it('what the routes answer is shown as they said it, announced', () => {
    expect(PARTS).toContain("setSaid({ text: body.data.says, tone: 'ok' })")
    expect(PAGE).toMatch(/\{groupSaid && <p role="status" data-group-said/)
  })
})

describe('the screen and its routes agree', () => {
  it('the list is read from the route under the names the screen uses', () => {
    expect(PARTS).toContain("readJson<{ data: { groups: GroupShown[]; mayChange: boolean } }>(await fetch('/api/candidate-groups'))")
    expect(LIST).toMatch(/data: \{\s*groups: sortGroups\(groups\)\.map/)
    expect(LIST).toContain("mayChange: hasPermission(caller.permissions, 'consultants.write')")
  })

  it('a new group with its first candidates is one call, under the names the route reads', () => {
    expect(PARTS).toContain("fetch('/api/candidate-groups', { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ name, candidateIds }) })")
    expect(LIST).toContain('readGroupName(body?.name)')
    expect(LIST).toContain('readCandidateIds(body.candidateIds)')
  })

  it('adding to and removing from a group send the candidates under the name the route reads', () => {
    expect(PARTS).toContain("fetch(`/api/candidate-groups/${target}/members`, { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ candidateIds }) })")
    expect(PARTS).toMatch(/fetch\(`\/api\/candidate-groups\/\$\{groupId\}\/members`, \{\s*method: 'DELETE', headers: JSON_HEADERS, body: JSON\.stringify\(\{ candidateIds \}\)/)
    expect(MEMBERS.match(/readCandidateIds\(body\?\.candidateIds\)/g)).toHaveLength(2)
  })

  it('a rename and a delete go to the group’s own address with the verbs the route exports', () => {
    expect(PARTS).toContain("`/api/candidate-groups/${at.id}`, 'PATCH', { name: at.name }")
    expect(PARTS).toContain("`/api/candidate-groups/${g.id}`, 'DELETE'")
    expect(ONE).toMatch(/export const PATCH = reportingErrors/)
    expect(ONE).toMatch(/export const DELETE = reportingErrors/)
  })

  it('every refusal about a name carries the field the screen looks for', () => {
    for (const src of [LIST, ONE]) {
      expect(src).toContain("refused(named.error, 'name')")
      expect(src).toContain("refused(GROUP_COPY.nameTaken, 'name', 409, 'NAME_TAKEN')")
    }
  })

  it('every answer the screen prints carries the sentence under the name the screen reads', () => {
    for (const src of [LIST, ONE, MEMBERS]) expect(src).toMatch(/says:/)
  })
})

describe('the routes keep one firm’s groups to that firm', () => {
  const handlers = [LIST, ONE, MEMBERS]

  it('every handler goes through the door and is reported when it throws', () => {
    for (const src of handlers) {
      const verbs = src.match(/export const (GET|POST|PATCH|DELETE) = reportingErrors\(/g) ?? []
      expect(verbs.length).toBe(2)
      expect(src.match(/await getCallerContext\(request\)/g)).toHaveLength(2)
    }
  })

  it('reading needs the candidates read and every change needs the candidates write', () => {
    expect(SHARED).toContain("need === 'write' ? 'consultants.write' : 'consultants.read'")
    expect(LIST).toContain("refusedAtGroups(caller, 'read')")
    expect(LIST).toContain("refusedAtGroups(caller, 'write')")
    for (const src of [ONE, MEMBERS]) {
      expect(src.match(/refusedAtGroups\(caller, 'write'\)/g)).toHaveLength(2)
      expect(src).not.toContain("refusedAtGroups(caller, 'read')")
    }
  })

  it('the firm is the caller’s own in every handler, never a value from the request', () => {
    for (const src of handlers) {
      expect(src.match(/const companyId = caller\.company!\.id/g)).toHaveLength(2)
      expect(src).not.toMatch(/body\??\.companyId|searchParams/)
    }
  })

  it('one group is only ever looked up by its id and the caller’s firm together', () => {
    expect(SHARED).toContain('prisma.candidateGroup.findFirst({\n    where: { id, companyId },')
    for (const src of [ONE, MEMBERS]) {
      expect(src).not.toMatch(/candidateGroup\.find(Unique|First)\(/)
      expect(src.match(/await groupOfFirm\(id, companyId\)/g)!.length).toBeGreaterThanOrEqual(2)
    }
  })

  it('a delete and a remove are narrowed by the firm in the write itself', () => {
    expect(ONE).toContain('prisma.candidateGroup.deleteMany({ where: { id, companyId } })')
    expect(MEMBERS).toContain('where: { groupId: id, consultantId: { in: ids.ids }, group: { companyId } }')
  })

  it('who may be put on a list is asked of the same two ways the candidates list reads a record', () => {
    expect(SHARED).toContain('{ listings: { some: { companyId, revokedAt: null } } }')
    expect(SHARED).toContain('{ person: { contexts: { some: { companyId, revokedAt: null } } } }')
    expect(MEMBERS).toContain('await readableAmong(companyId, ids.ids)')
    expect(LIST).toContain('await readableAmong(companyId, asked)')
  })

  it('members are sent as ids only, and only the ones the firm may read today', () => {
    expect(SHARED).toContain('members: g.members.map((m) => m.consultantId).filter((id) => may.has(id))')
    expect(LIST).toContain('members: g.members.map((m) => m.consultantId).filter((id) => may.has(id))')
    for (const src of [LIST, ONE, MEMBERS, SHARED]) expect(src).not.toMatch(/firstName|lastName|email|phone/)
  })

  it('a bad name or list is refused before anything is looked up or written', () => {
    for (const src of [ONE, MEMBERS]) {
      for (const h of src.split('export const ').slice(1)) {
        const readAt = Math.max(h.indexOf('readGroupName('), h.indexOf('readCandidateIds('))
        if (readAt === -1) continue
        expect(readAt).toBeLessThan(h.indexOf('groupOfFirm('))
      }
    }
  })

  it('two seats adding the same people at once both succeed', () => {
    expect(MEMBERS).toContain('skipDuplicates: true')
  })
})

describe('the two tables', () => {
  it('a group belongs to one firm, goes when the firm goes, and its name is unique within the firm', () => {
    const m = model('CandidateGroup')
    expect(m).toMatch(/company\s+Company\s+@relation\(fields: \[companyId\], references: \[id\], onDelete: Cascade\)/)
    expect(m).toContain('@@unique([companyId, name])')
  })

  it('a membership goes with its group or with the candidate’s record, and nobody is on one list twice', () => {
    const m = model('CandidateGroupMember')
    expect(m).toMatch(/group\s+CandidateGroup\s+@relation\(fields: \[groupId\], references: \[id\], onDelete: Cascade\)/)
    expect(m).toMatch(/consultant\s+ConsultantProfile\s+@relation\(fields: \[consultantId\], references: \[id\], onDelete: Cascade\)/)
    expect(m).toContain('@@unique([groupId, consultantId])')
  })

  it('both tables carry an id', () => {
    for (const name of ['CandidateGroup', 'CandidateGroupMember']) expect(model(name)).toMatch(/\bid\s+String\s+@id/)
  })
})
