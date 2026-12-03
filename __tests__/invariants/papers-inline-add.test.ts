import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { addedForPapersSays, mayAddForPapers, PAPERS_INLINE_ADD } from '@/lib/document-stages/papers-inline-add'

/**
 * D-007 rows 25 and 26 (decision 151): + Add beside the petition person
 * picker and the document request person picker. Both are consent-bearing,
 * so the person added is asked onto the bench and never chosen.
 */

const root = join(__dirname, '..', '..')
const read = (f: string) => readFileSync(join(root, f), 'utf8')
const PAGES = [
  { file: 'src/app/dashboard/compliance/page.tsx', tag: '<AddForPapers picker="PETITION" permissions={permissions ?? []} onSays={setSaid} />' },
  { file: 'src/app/dashboard/documents/page.tsx', tag: '<AddForPapers picker="DOCUMENT_REQUEST" permissions={permissions ?? []} onSays={setSaid} />' },
]

describe('+ Add beside the petition picker (row 25)', () => {
  it('+ Add beside the petition picker is drawn only for a seat that holds both governance.read and consultants.write', () => {
    expect(mayAddForPapers('PETITION', ['governance.read', 'consultants.write'])).toBe(true)
    expect(mayAddForPapers('PETITION', ['*'])).toBe(true)
    expect(mayAddForPapers('PETITION', ['consultants.write'])).toBe(false)
    expect(mayAddForPapers('PETITION', ['governance.read'])).toBe(false)
    expect(mayAddForPapers('PETITION', [])).toBe(false)
    expect(mayAddForPapers('PETITION', null)).toBe(false)
  })

  it('the sentence after a person is added for a petition names her yes and says a letter went only where email can leave', () => {
    expect(addedForPapersSays('PETITION', 'Isolde Farrowmere', true)).toBe('We sent Isolde Farrowmere an invitation to your bench. A petition can be started once they say yes.')
    const noMail = addedForPapersSays('PETITION', 'Isolde Farrowmere', false)
    expect(noMail).toContain('send the invitation from Bench')
    expect(noMail).not.toContain('We sent')
    expect(noMail).toContain('A petition can be started once they say yes.')
  })
})

describe('+ Add beside the document request picker (row 26)', () => {
  it('+ Add beside the document request picker is drawn only for a seat that may request documents and holds consultants.write', () => {
    expect(mayAddForPapers('DOCUMENT_REQUEST', ['consultants.read', 'consultants.write'])).toBe(true)
    expect(mayAddForPapers('DOCUMENT_REQUEST', ['consultants.read'])).toBe(false)
    expect(mayAddForPapers('DOCUMENT_REQUEST', ['consultants.write'])).toBe(false)
    expect(mayAddForPapers('DOCUMENT_REQUEST', ['governance.read'])).toBe(false)
  })

  it('the sentence after a person is added for a document request names her yes', () => {
    expect(addedForPapersSays('DOCUMENT_REQUEST', 'Isolde Farrowmere', true)).toBe('We sent Isolde Farrowmere an invitation to your bench. A document request can be started once they say yes.')
  })
})

describe('the person added is never chosen on a consent-bearing picker', () => {
  it('both pickers draw + Add from the seat’s own permissions and hand back only a sentence, never a person to choose', () => {
    for (const p of PAGES) {
      const src = read(p.file)
      expect(src, p.file).toContain(p.tag)
      expect(src, p.file).toMatch(/const \{ permissions \} = useSession\(\)/)
    }
    const add = read('src/app/dashboard/documents/add-for-papers.tsx')
    // The only thing handed back is the sentence; no person id leaves the component.
    expect(add).toMatch(/onSays\(addedForPapersSays\(picker, made\.name, mail\)\)/)
    expect(add).not.toMatch(/made\.id/)
    expect(add).not.toMatch(/personId/)
    // Gated on both permissions before InlineAdd is drawn.
    expect(add).toMatch(/if \(!mayAddForPapers\(picker, permissions\)\) return null/)
  })

  it('saving the Add consultant dialog never submits the petition or request form it sits inside', () => {
    expect(read('src/app/dashboard/documents/add-for-papers.tsx')).toMatch(/onSubmit=\{\(e\) => e\.stopPropagation\(\)\}/)
  })

  it('every permission + Add asks for is one the picker’s own route or Add consultant’s route asks', () => {
    expect(read('src/app/api/compliance/petitions/route.ts')).toMatch(/hasPermission\(caller\.permissions, 'governance\.read'\)/)
    expect(read('src/app/api/consultants/route.ts')).toMatch(/consultants\.write/)
    expect(PAPERS_INLINE_ADD.PETITION.needs).toEqual(['governance.read', 'consultants.write'])
    expect(PAPERS_INLINE_ADD.DOCUMENT_REQUEST.needs).toEqual(['consultants.read', 'consultants.write'])
  })
})
