import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { ADD_CONSULTANT_FOR, INVITATION_GOES, INVITATION_CANNOT_GO, invitationSays, type AddConsultantPurpose } from '@/components/inline-add/rules'

/**
 * The "+ Add" dialogs are drawn inside the form they sit beside, and React
 * carries a submit up its own tree (a portal would not change that). So
 * each dialog stops its own submit, or saving "+ Add" would also save, or
 * refuse, Record a placement or whatever form lies underneath.
 */

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')

/** The body of the function a dialog's <form onSubmit={…}> names. */
function submitHandler(file: string): string {
  const src = read(file)
  const name = src.match(/<form onSubmit=\{(\w+)\}/)?.[1]
  expect(name, `${file} draws a form with a named submit handler`).toBeTruthy()
  const start = src.indexOf(`function ${name}(`)
  expect(start).toBeGreaterThan(-1)
  return src.slice(start, src.indexOf('\n  }\n', start))
}

const DIALOGS = {
  'Add company': 'src/components/inline-add/add-company.tsx',
  'Add consultant': 'src/components/inline-add/add-consultant.tsx',
  'Add contact': 'src/components/inline-add/add-contact.tsx',
}

describe('saving a "+ Add" dialog never submits the form underneath it', () => {
  for (const [dialog, file] of Object.entries(DIALOGS)) {
    it(`saving ${dialog} stops its submit before it reaches the form it sits inside`, () => {
      const body = submitHandler(file)
      expect(body).toContain('e.stopPropagation()')
      // Stopped at once, before anything can await and let it through.
      expect(body.indexOf('e.stopPropagation()')).toBeLessThan(body.indexOf('await') === -1 ? Infinity : body.indexOf('await'))
    })
  }
})

describe('Add consultant says what happens next for the form that opened it', () => {
  it('opened from a placement, it says she can be placed once she says yes, and the button adds and chooses her', () => {
    expect(ADD_CONSULTANT_FOR.PLACE.button).toBe('Add and choose')
    expect(invitationSays(true, 'PLACE')).toBe(INVITATION_GOES)
  })

  const NEVER_CHOSEN: AddConsultantPurpose[] = ['LINK', 'PETITION', 'DOCUMENTS']
  for (const p of NEVER_CHOSEN) {
    it(`opened where nobody chooses her (${p}), the button reads "Add and invite" and nothing speaks of placing her`, () => {
      expect(ADD_CONSULTANT_FOR[p].button).toBe('Add and invite')
      const says = invitationSays(true, p)!
      expect(says).toContain('invitation')
      expect(says).not.toMatch(/placed/i)
    })
  }

  it('where no email can leave, every purpose says so and promises no letter', () => {
    for (const p of ['PLACE', 'LINK', 'PETITION', 'DOCUMENTS'] as const) expect(invitationSays(false, p)).toBe(INVITATION_CANNOT_GO)
  })

  it('while nobody knows whether email can leave, nothing is promised', () => {
    expect(invitationSays(null, 'PETITION')).toBeNull()
  })

  it('a dialog opened without a purpose keeps the placement wording, so no existing form changes', () => {
    expect(invitationSays(true)).toBe(INVITATION_GOES)
    const dialog = read('src/components/inline-add/add-consultant.tsx')
    expect(dialog).toContain("purpose = 'PLACE'")
    expect(dialog).toContain('ADD_CONSULTANT_FOR[purpose].button')
    expect(read('src/components/inline-add/index.tsx')).toContain('purpose={purpose}')
  })
})
