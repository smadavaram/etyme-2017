import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { mayInlineAdd, withAdded } from '@/components/inline-add/rules'

/**
 * D-007 rows 2–4: "+ Add" beside Client (bill to), End client and Bought
 * from on Record a placement. The page is read as text; the rule it hands
 * the seat's permissions to is run.
 */

const root = join(__dirname, '..', '..')
const page = readFileSync(join(root, 'src/app/dashboard/contracts/page.tsx'), 'utf8')
const route = readFileSync(join(root, 'src/app/api/contracts/route.ts'), 'utf8')

const FIELDS = [
  { field: 'BILL_TO', list: 'setClientCompanies', key: 'clientCompanyId' },
  { field: 'END_CLIENT', list: 'setClientCompanies', key: 'endClientCompanyId' },
  { field: 'SUPPLIER', list: 'setSuppliers', key: 'boughtFromId' },
] as const

const tagOf = (field: string) => {
  const at = page.indexOf(`<InlineAdd field="${field}"`)
  expect(at, `no + Add on ${field}`).toBeGreaterThan(-1)
  return page.slice(at, page.indexOf('/>', page.indexOf('}}', at)) + 2)
}

describe('Record a placement offers + Add beside Client (bill to), End client and Bought from', () => {
  it('the form reads the seat’s permissions from /api/me and hands them to every + Add', () => {
    expect(page).toMatch(/setPerms\(meBody\?\.data\?\.activeContext\?\.permissions \?\? \[\]\)/)
    for (const f of FIELDS) expect(tagOf(f.field)).toMatch(/permissions=\{perms\}/)
  })

  it('each of the three fields offers + Add only where the seat may add', () => {
    // An account manager who records placements may add a client and an end client, not a supplier.
    expect(mayInlineAdd('BILL_TO', ['assignments.write'])).toBe(true)
    expect(mayInlineAdd('END_CLIENT', ['assignments.write'])).toBe(true)
    expect(mayInlineAdd('SUPPLIER', ['assignments.write'])).toBe(false)
    // A seat that manages suppliers may add one from Bought from.
    expect(mayInlineAdd('SUPPLIER', ['assignments.write', 'vendors.manage'])).toBe(true)
    // A seat with no permissions is offered none, and an Owner all three.
    for (const f of FIELDS) {
      expect(mayInlineAdd(f.field, [])).toBe(false)
      expect(mayInlineAdd(f.field, ['*'])).toBe(true)
    }
  })

  it('a company added from each field comes back chosen on that field, and nothing typed is lost', () => {
    for (const f of FIELDS) {
      const tag = tagOf(f.field)
      // The new company joins the field's own options…
      expect(tag).toContain(`${f.list}((opts) => withAdded(opts, m,`)
      // …and is chosen, by an update that keeps every other answer on the form.
      expect(tag).toMatch(new RegExp(`setForm\\(\\(f\\) => \\(\\{ \\.\\.\\.f, ${f.key}: m\\.id`))
    }
    // The option is added once, and kept where it is already on the list.
    const opts = [{ id: 'a', name: 'Ashgrove Mills' }]
    expect(withAdded(opts, { id: 'b', name: 'Tallowfen Programs' }, (x) => x)).toEqual([...opts, { id: 'b', name: 'Tallowfen Programs' }])
    expect(withAdded(opts, { id: 'a', name: '' }, (x) => x)).toEqual(opts)
  })

  it('the Consultant field offers no + Add yet, while its route would send her the bench ask', () => {
    expect(page).not.toMatch(/<InlineAdd field="CONSULTANT"/)
  })
})

describe('what Record a placement sends is what POST /api/contracts asks for', () => {
  it('every field the route refuses without, and every company a + Add can choose, is in the form’s payload under the route’s own name', () => {
    for (const name of ['personId', 'companyId', 'clientCompanyId']) {
      expect(route).toMatch(new RegExp(`if \\(!${name}\\) return errResponse`))
      expect(page).toMatch(new RegExp(`\\b${name}[:,]`))
    }
    for (const name of ['billRate', 'billCurrency', 'startDate']) {
      expect(route).toMatch(new RegExp(`^\\s+${name},`, 'm'))
      expect(page).toMatch(new RegExp(`^\\s+${name}: `, 'm'))
    }
    for (const name of ['clientCompanyId', 'endClientCompanyId', 'boughtFromId']) {
      expect(route).toMatch(new RegExp(`^\\s+${name},`, 'm'))
      expect(page).toMatch(new RegExp(`payload\\.${name} = form\\.${name}|${name}: form\\.${name}`))
    }
  })
})
