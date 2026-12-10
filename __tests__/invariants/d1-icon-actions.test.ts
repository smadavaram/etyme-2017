import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

/**
 * WBS D1 (record 159, 191 track 8): the row actions that were text-only
 * buttons are now the shared icon action, each saying its verb on hover,
 * and each still doing what the words did.
 */
const read = (f: string) => readFileSync(join(process.cwd(), 'src/app/dashboard', f), 'utf8')

describe('row actions are icons that say their verb on hover', () => {
  const compliance = read('compliance/page.tsx')
  const agents = read('decisions/agents/page.tsx')
  const team = read('program/team/page.tsx')

  it('Record the I-9 on Compliance is an icon action that opens the I-9 form, on every row that offered it', () => {
    expect(compliance.match(/<IconAction icon="id-card" label="Record the I-9" onClick=\{\(\) => setRecording(Start)?\(/g)).toHaveLength(4)
  })

  it('Record a screening company’s report is an icon action that opens the report form', () => {
    expect(compliance).toContain(`<IconAction icon="shield" label="Record a screening company’s report" onClick={() => setRecording({ kind: 'VERDICT', who })} />`)
  })

  it('the next step after a flagged report names the screening company on hover and opens the adverse-action step', () => {
    expect(compliance).toMatch(/label=\{`Next step after \$\{flagged\.provider \?\? 'the'\} report`\} onClick=\{\(\) => setRecording\(\{ kind: 'ADVERSE'/)
  })

  it('Set cap on an agent asks for the daily cap and saves it through the same switch change', () => {
    expect(agents).toMatch(/<IconAction icon="edit" label="Set cap" onClick=\{\(\) => \{\s*const v = window\.prompt\('Most acts a day/)
  })

  it('Set letters on a chase agent says the current letters and spacing on hover and saves through changeChase', () => {
    expect(agents).toContain('label={`Set letters${a.chaseNumbers ? ` (${a.chaseNumbers.retries} after the first, ${a.chaseNumbers.daysApart} days apart)` : \'\'}`}')
    expect(agents).toContain('changeChase(a.key, Number(r), Number(d))')
  })

  it('Name one on Program team is an icon action that opens the approver form for that unit', () => {
    expect(team).toMatch(/<IconAction\s+icon="plus"\s+label="Name one"\s+onClick=\{\(\) => \{\s*setAdding\(true\)/)
  })

  it('Remove on an approver rule is a danger icon action, disabled while a save runs', () => {
    expect(team).toMatch(/<IconAction\s+icon="trash"\s+label="Remove"\s+tone="danger"\s+onClick=\{\(\) => removeRule\(a\.id, a\.approver\.name\)\}\s+disabled=\{busy\}/)
  })

  it('no screen passes its own class to the icon action, which would wipe the icon styling', () => {
    for (const src of [compliance, agents, team]) expect(src).not.toMatch(/<IconAction[^>]*className=/)
  })
})
