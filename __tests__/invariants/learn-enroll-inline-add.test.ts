import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { mayInlineAdd, INLINE_ADD, INVITATION_GOES } from '@/components/inline-add/rules'

/**
 * D-007 row 38: + Add beside the enroll person pickers on Learn manage
 * (Courses and Cohorts). The pages are read as text; the rule they hand the
 * seat's permissions to is run.
 */

const root = join(__dirname, '..', '..')
const PAGES = [
  { file: 'src/app/learn/_components/manage/manage-page.tsx', chooses: /setEnroll\(\(e\) => \(\{ \.\.\.e, personId: m\.id \}\)\)/ },
  { file: 'src/app/learn/_components/manage/cohorts.tsx', chooses: /setEnroll\(\(e\) => \(\{ \.\.\.e, \[c\.id\]: m\.id \}\)\)/ },
]
const tagOf = (src: string) => {
  const at = src.indexOf('<InlineAdd field="CONSULTANT"')
  expect(at, 'no + Add beside the enroll picker').toBeGreaterThan(-1)
  return src.slice(at, src.indexOf('/>', src.indexOf('}}', at)) + 2)
}

describe('Learn manage offers + Add beside the enroll person picker', () => {
  it('+ Add beside the enroll picker is drawn only for a seat that holds consultants.write', () => {
    for (const p of PAGES) {
      const src = readFileSync(join(root, p.file), 'utf8')
      expect(src).toMatch(/setPerms\(me\?\.data\?\.activeContext\?\.permissions \?\? \[\]\)/)
      expect(tagOf(src)).toMatch(/permissions=\{perms\}/)
    }
    expect(INLINE_ADD.CONSULTANT.needs).toBe('consultants.write')
    expect(mayInlineAdd('CONSULTANT', ['consultants.write'])).toBe(true)
    expect(mayInlineAdd('CONSULTANT', ['training.manage'])).toBe(false)
    expect(mayInlineAdd('CONSULTANT', [])).toBe(false)
  })

  it('a consultant added inline is chosen in the enroll picker after the people are read again, and she is sent the bench invitation', () => {
    for (const p of PAGES) {
      const tag = tagOf(readFileSync(join(root, p.file), 'utf8'))
      // Read again through the page's own load(), so she is among the options, then chosen.
      expect(tag).toMatch(/await load\(\);/)
      expect(tag).toMatch(p.chooses)
    }
    // The dialog posts forPlacement, which sends the bench invitation, and says so.
    const dialog = readFileSync(join(root, 'src/components/inline-add/add-consultant.tsx'), 'utf8')
    expect(dialog).toContain('forPlacement')
    expect(INVITATION_GOES).toMatch(/They can be placed once they say yes\.$/)
  })
})
