import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { chooseAdded, mayAddUnder, noPrimeSays, underAddField } from '@/app/dashboard/requirements/[id]/matches-add'
import { mayAddPersonToDecision, personAddedSays, PERSON_INVITED_SAYS } from '@/app/dashboard/decisions/person-add'
import { INLINE_ADD, addCompanyRequest } from '@/components/inline-add/rules'

/** D-007 rows 12 and 20 (decision 151). */

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')
const matches = read('src/app/dashboard/requirements/[id]/matches.tsx')
const queue = read('src/app/dashboard/decisions/queue.tsx')
const addFirmRoute = read('src/app/api/requirements/[id]/matches/add-firm/route.ts')
const MSP_LIVE = 'RUNS_OUR_PROGRAM' in INLINE_ADD

describe('Row 12: + Add beside Which prime vendor and Which MSP on Ask to add this firm', () => {
  it('Which prime vendor offers + Add as a Supplier, the row the add-firm route reads as a prime', () => {
    expect(underAddField('SUB_UNDER_PRIME')).toBe('SUPPLIER')
    expect(INLINE_ADD.SUPPLIER.choices).toEqual(['SUPPLIER'])
    expect(addCompanyRequest('SUPPLIER', { name: 'X', entityType: '', domain: '', slug: '', contactName: '', email: '', invite: false })?.body.relationship).toBe('SUPPLIER')
  })

  it('As a prime vendor offers no + Add, because nothing is chosen under it', () => {
    expect(underAddField('PRIME_VENDOR')).toBeNull()
    expect(mayAddUnder('PRIME_VENDOR', ['*'])).toBe(false)
  })

  it('Which MSP offers + Add only once the shared rules carry the MSP field', () => {
    expect(underAddField('SUB_UNDER_MSP')).toBe(MSP_LIVE ? 'RUNS_OUR_PROGRAM' : null)
  })

  it('an MSP added from Which MSP is recorded as an MSP on the register, which the add-firm route reads', () => {
    expect(addCompanyRequest('MSP', { name: 'X', entityType: '', domain: '', slug: '', contactName: '', email: '', invite: false })).toMatchObject({ url: '/api/companies', body: { kind: 'MSP', relationship: 'MSP' } })
    expect(addFirmRoute).toContain("relationship: 'MSP', status: 'ACTIVE'")
  })

  it('+ Add is not drawn for a seat that cannot record a supplier', () => {
    expect(mayAddUnder('SUB_UNDER_PRIME', [])).toBe(false)
    expect(mayAddUnder('SUB_UNDER_PRIME', ['vendors.manage'])).toBe(true)
  })

  it('with no prime vendor yet, the dialog never sends the user to another page to add one', () => {
    expect(noPrimeSays(true)).toContain('Add one here')
    expect(noPrimeSays(false)).not.toMatch(/Add them|elsewhere|Companies/)
    expect(matches).not.toContain('Add them as a prime vendor, or under an MSP.')
  })

  it('the firm just added is chosen only when the re-read route offers it under that way', () => {
    const ways = [{ comesInAs: 'SUB_UNDER_PRIME' as const, under: [{ id: 'p1', name: 'Prime One' }] }]
    expect(chooseAdded(ways, 'SUB_UNDER_PRIME', { id: 'p1', name: 'Prime One' })).toEqual({ id: 'p1' })
    const out = chooseAdded(ways, 'SUB_UNDER_PRIME', { id: 'p2', name: 'Prime Two' })
    expect('says' in out && out.says).toContain('Prime Two was added, but cannot be chosen here yet')
  })

  it('the dialog re-reads GET add-firm after an add, then chooses the firm', () => {
    expect(matches).toContain('const b = await read()')
    expect(matches).toContain('chooseAdded(b.data.ways, way, made)')
    expect(matches).toContain('setUnder(out.id)')
  })
})

describe('Row 20: + Add beside link a record, when the record is a person', () => {
  it('+ Add shows only when the kind of record chosen is a person', () => {
    expect(mayAddPersonToDecision({ linkType: 'Person', mayOpen: true, permissions: ['consultants.write'] })).toBe(true)
    for (const t of ['', 'Company', 'Invoice']) expect(mayAddPersonToDecision({ linkType: t, mayOpen: true, permissions: ['*'] })).toBe(false)
  })

  it('+ Add is not shown to a seat that may not open a decision, or that cannot add a consultant', () => {
    expect(mayAddPersonToDecision({ linkType: 'Person', mayOpen: false, permissions: ['*'] })).toBe(false)
    expect(mayAddPersonToDecision({ linkType: 'Person', mayOpen: true, permissions: ['consultants.read'] })).toBe(false)
  })

  it('the person added is invited and never chosen, and the queue says she can be linked once she says yes', () => {
    expect(personAddedSays(true)).toBe('We sent them an invitation to your bench. They can be linked once they say yes.')
    expect(queue).toContain('field="CONSULTANT"')
    expect(queue).toContain('onAdded={() => setPersonSays(personAddedSays(mailLeaves))}')
  })

  it('where no email can leave, the queue never says an invitation was sent', () => {
    expect(personAddedSays(false)).not.toBe(PERSON_INVITED_SAYS)
    expect(personAddedSays(null)).not.toMatch(/We sent/)
  })

  it('the Add consultant it opens posts forPlacement, which asks her onto the bench', () => {
    expect(INLINE_ADD.CONSULTANT.route).toBe('/api/consultants')
    expect(INLINE_ADD.CONSULTANT.needs).toBe('consultants.write')
  })
})
