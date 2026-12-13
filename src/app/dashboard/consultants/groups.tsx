'use client'

import { useCallback, useEffect, useState } from 'react'
import { readJson } from '@/lib/read-response'
import { Field, Input, Select, SubmitButton, FormMessage, FilterChips } from '@/components/ui'
import {
  ALL_GROUPS, GROUP_COPY, GROUP_NAME_MAX, addButtonSays, chosenOrAll, groupChips, readGroupName, sortGroups,
  type GroupShown,
} from '@/lib/candidate-groups'

/**
 * Candidate groups on the candidates list (legacy parity B14): a firm's
 * own named lists, a filter chip for each, and "add many at once" from
 * the table's selection. The routes under /api/candidate-groups decide
 * every rule; these parts only draw what they said.
 */

type Said = { text: string; tone: 'ok' | 'error' }
const NEW = '__new__'
const JSON_HEADERS = { 'Content-Type': 'application/json' }

/** The firm's groups, and whether this seat may change them. A seat that may not read them gets none, quietly. */
export function useCandidateGroups() {
  const [groups, setGroups] = useState<GroupShown[]>([])
  const [mayChange, setMayChange] = useState(false)
  const [chosen, setChosen] = useState<string>(ALL_GROUPS)

  const load = useCallback(async () => {
    try {
      const body = await readJson<{ data: { groups: GroupShown[]; mayChange: boolean } }>(await fetch('/api/candidate-groups'))
      setGroups(body.data.groups)
      setMayChange(body.data.mayChange)
      setChosen((c) => chosenOrAll(body.data.groups, c))
    } catch {
      setGroups([]); setMayChange(false); setChosen(ALL_GROUPS)
    }
  }, [])
  useEffect(() => { void load() }, [load])

  return { groups, mayChange, chosen, setChosen, reload: load }
}

/** The chips above the table: everybody, then each group. Nothing is drawn where the firm has no group and the seat cannot make one. */
export function GroupFilter({ groups, rowIds, chosen, onChoose, mayChange, onManage }: {
  groups: GroupShown[]; rowIds: string[]; chosen: string; onChoose: (key: string) => void; mayChange: boolean; onManage: () => void
}) {
  if (groups.length === 0 && !mayChange) return null
  return (
    <div className="flex flex-wrap items-center gap-2" data-candidate-groups>
      {groups.length > 0 && (
        <FilterChips options={groupChips(groups, rowIds, rowIds.length)} value={chosen} onChange={onChoose} label={GROUP_COPY.chipsLabel} />
      )}
      {mayChange && (
        <button type="button" onClick={onManage} className="btn-quiet !py-1 !text-[12.5px]">{GROUP_COPY.manage}</button>
      )}
    </div>
  )
}

/** The buttons the table shows while rows are selected. */
export function GroupBulkButtons({ selected, inGroup, onAdd, onRemove }: {
  selected: number; inGroup: GroupShown | null; onAdd: () => void; onRemove: () => void
}) {
  return (
    <>
      <button type="button" onClick={onAdd} className="btn-secondary !py-1 !text-[12.5px]">{addButtonSays(selected)}</button>
      {inGroup && (
        <button type="button" onClick={onRemove} className="btn-quiet !py-1 !text-[12.5px]">{GROUP_COPY.remove}</button>
      )}
    </>
  )
}

function Shell({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30" onClick={onClose}>
      <div className="card w-full max-w-lg mx-4 max-h-[90vh] overflow-y-auto animate-slide-up" onClick={(e) => e.stopPropagation()}
        role="dialog" aria-label={title}>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="text-etyme-muted hover:text-etyme-ink p-1">×</button>
        </div>
        {children}
      </div>
    </div>
  )
}

/** Add the selected candidates to one of the firm's groups, or to a new one, in one press. */
export function AddToGroupDialog({ groups, candidateIds, onClose, onDone }: {
  groups: GroupShown[]; candidateIds: string[]; onClose: () => void; onDone: (groupId: string) => void
}) {
  const sorted = sortGroups(groups)
  const [target, setTarget] = useState<string>(sorted[0]?.id ?? NEW)
  const [name, setName] = useState('')
  const [nameError, setNameError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [said, setSaid] = useState<Said | null>(null)

  async function add() {
    setSaid(null); setNameError(null)
    if (target === NEW) {
      const read = readGroupName(name)
      if (!read.ok) { setNameError(read.error); return }
    }
    setPending(true)
    try {
      const res = target === NEW
        ? await fetch('/api/candidate-groups', { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ name, candidateIds }) })
        : await fetch(`/api/candidate-groups/${target}/members`, { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ candidateIds }) })
      const body = await readJson<{ data: { group: GroupShown; says: string } }>(res)
      setSaid({ text: body.data.says, tone: 'ok' })
      onDone(body.data.group.id)
    } catch (e: any) {
      if (e?.field === 'name') setNameError(e.message)
      else setSaid({ text: e?.message ?? 'Nobody was added. Try again.', tone: 'error' })
    } finally {
      setPending(false)
    }
  }

  return (
    <Shell title={GROUP_COPY.addTitle} onClose={onClose}>
      <p className="text-sm text-etyme-muted mb-4" data-group-count>
        {candidateIds.length === 1 ? '1 candidate selected.' : `${candidateIds.length} candidates selected.`}
      </p>
      <Field label={GROUP_COPY.pick}>
        <Select name="group" aria-label={GROUP_COPY.pick} value={target} onChange={(e) => { setTarget(e.target.value); setSaid(null) }}>
          {sorted.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          <option value={NEW}>{GROUP_COPY.newOption}</option>
        </Select>
      </Field>
      {target === NEW && (
        <div className="mt-3">
          <Field label={GROUP_COPY.newName} help={GROUP_COPY.newNameHelp} error={nameError}>
            <Input name="name" aria-label={GROUP_COPY.newName} value={name} maxLength={GROUP_NAME_MAX}
              onChange={(e) => { setName(e.target.value); if (nameError) setNameError(null) }} />
          </Field>
        </div>
      )}
      <div className="mt-4 flex gap-3 items-center">
        <SubmitButton type="button" onClick={add} pending={pending} pendingLabel="Adding…">{GROUP_COPY.confirmAdd}</SubmitButton>
        <button type="button" onClick={onClose} className="btn-secondary">Done</button>
      </div>
      {said && <div className="mt-3"><FormMessage tone={said.tone}>{said.text}</FormMessage></div>}
    </Shell>
  )
}

/** Create, rename and delete the firm's groups. */
export function ManageGroupsDialog({ groups, onClose, onChanged }: {
  groups: GroupShown[]; onClose: () => void; onChanged: () => void
}) {
  const [name, setName] = useState('')
  const [nameError, setNameError] = useState<string | null>(null)
  const [editing, setEditing] = useState<{ id: string; name: string; error: string | null } | null>(null)
  const [pending, setPending] = useState<string | null>(null)
  const [said, setSaid] = useState<Said | null>(null)

  async function send(key: string, url: string, method: string, body: unknown, onRefused: (message: string) => void) {
    setSaid(null); setPending(key)
    try {
      const answer = await readJson<{ data: { says: string } }>(await fetch(url, {
        method, headers: JSON_HEADERS, body: body === undefined ? undefined : JSON.stringify(body),
      }))
      setSaid({ text: answer.data.says, tone: 'ok' })
      onChanged()
      return true
    } catch (e: any) {
      if (e?.field === 'name') onRefused(e.message)
      else setSaid({ text: e?.message ?? 'That did not save. Try again.', tone: 'error' })
      return false
    } finally {
      setPending(null)
    }
  }

  async function create() {
    const read = readGroupName(name)
    if (!read.ok) { setNameError(read.error); return }
    setNameError(null)
    if (await send('create', '/api/candidate-groups', 'POST', { name }, setNameError)) setName('')
  }

  async function rename() {
    if (!editing) return
    const read = readGroupName(editing.name)
    if (!read.ok) { setEditing({ ...editing, error: read.error }); return }
    const at = editing
    if (await send(`rename-${at.id}`, `/api/candidate-groups/${at.id}`, 'PATCH', { name: at.name }, (m) => setEditing({ ...at, error: m }))) setEditing(null)
  }

  return (
    <Shell title={GROUP_COPY.manageTitle} onClose={onClose}>
      {groups.length === 0
        ? <p className="text-sm text-etyme-muted mb-4" data-groups-empty>{GROUP_COPY.manageEmpty}</p>
        : (
          <ul className="mb-4 border border-etyme-rule rounded divide-y divide-etyme-rule">
            {sortGroups(groups).map((g) => (
              <li key={g.id} className="p-3 min-w-0" data-group-row={g.id}>
                {editing?.id === g.id ? (
                  <div>
                    <Field label={GROUP_COPY.rename} error={editing.error}>
                      <Input name="rename" aria-label={`${GROUP_COPY.rename} ${g.name}`} value={editing.name} maxLength={GROUP_NAME_MAX}
                        onChange={(e) => setEditing({ id: g.id, name: e.target.value, error: null })} />
                    </Field>
                    <div className="mt-2 flex gap-2">
                      <SubmitButton type="button" onClick={rename} pending={pending === `rename-${g.id}`} pendingLabel="Saving…">{GROUP_COPY.save}</SubmitButton>
                      <button type="button" onClick={() => setEditing(null)} className="btn-secondary">{GROUP_COPY.cancel}</button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm text-etyme-ink break-words min-w-0 flex-1">{g.name}</span>
                    <span className="text-xs text-etyme-faint tabular-nums">{g.members.length === 1 ? '1 candidate' : `${g.members.length} candidates`}</span>
                    <button type="button" className="btn-quiet !py-1 !text-[12.5px]"
                      onClick={() => setEditing({ id: g.id, name: g.name, error: null })}>{GROUP_COPY.rename}</button>
                    <button type="button" className="btn-quiet !py-1 !text-[12.5px]" disabled={pending === `delete-${g.id}`}
                      aria-label={`${GROUP_COPY.delete} ${g.name}`}
                      onClick={() => { void send(`delete-${g.id}`, `/api/candidate-groups/${g.id}`, 'DELETE', undefined, () => {}) }}>{GROUP_COPY.delete}</button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      {groups.length > 0 && <p className="text-xs text-etyme-faint mb-4">{GROUP_COPY.deleteHelp}</p>}
      <Field label={GROUP_COPY.newName} help={GROUP_COPY.newNameHelp} error={nameError}>
        <Input name="name" aria-label={GROUP_COPY.newName} value={name} maxLength={GROUP_NAME_MAX}
          onChange={(e) => { setName(e.target.value); if (nameError) setNameError(null) }} />
      </Field>
      <div className="mt-4 flex gap-3 items-center">
        <SubmitButton type="button" onClick={create} pending={pending === 'create'} pendingLabel="Creating…">{GROUP_COPY.create}</SubmitButton>
        <button type="button" onClick={onClose} className="btn-secondary">Done</button>
      </div>
      {said && <div className="mt-3"><FormMessage tone={said.tone}>{said.text}</FormMessage></div>}
    </Shell>
  )
}

/** Take the selected candidates off one group. Answers what the route said. */
export async function removeFromGroup(groupId: string, candidateIds: string[]): Promise<Said> {
  try {
    const body = await readJson<{ data: { says: string } }>(await fetch(`/api/candidate-groups/${groupId}/members`, {
      method: 'DELETE', headers: JSON_HEADERS, body: JSON.stringify({ candidateIds }),
    }))
    return { text: body.data.says, tone: 'ok' }
  } catch (e: any) {
    return { text: e?.message ?? 'Nobody was removed. Try again.', tone: 'error' }
  }
}
