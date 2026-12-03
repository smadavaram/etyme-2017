import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { INLINE_ADD, ADD_AS, CHOOSE_CUSTOMER_TYPE, addCompanyRequest, mayInlineAdd, withAdded, inlineConsultantBody, inlineConsultantAnswer, alreadyOnYourList, INVITATION_GOES, INVITATION_CANNOT_GO, INLINE_COMPANY_FIELDS, invitationSays, type AddCompanyTyped, type InlineField } from '@/components/inline-add/rules'
import { mayAddCompany, readTypedDomain } from '@/lib/counterparty'
import { mayList } from '@/lib/off-system'
import { readCustomerType, supplierDirectionRefused } from '@/lib/counterparty/chain'

/**
 * D-007 (Sharath, 2026-12-01): every entity field offers "+ Add", which
 * opens the existing create form over the form, posts to that form's own
 * route, and comes back with the new record chosen.
 */

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')
const component = read('src/components/inline-add/index.tsx')
const form = read('src/components/inline-add/add-company.tsx')
const clientsRoute = read('src/app/api/clients/route.ts')

/** Every box the dialog draws, filled in the way a person would. */
const FILLED: AddCompanyTyped = {
  name: 'Brindlemoor Freight',
  entityType: 'LLC',
  domain: 'brindlemoor.example',
  slug: '',
  contactName: 'Ana Duarte',
  email: 'ana@brindlemoor.example',
  invite: false,
}

const COMPANY_FIELDS: InlineField[] = ['END_CLIENT', 'BILL_TO', 'SUPPLIER']

describe('a company added from a field is added through the existing form and route', () => {
  it('every company field opens the existing Add company form, never a new one', () => {
    for (const f of COMPANY_FIELDS) expect(INLINE_ADD[f].form).toBe('Add company')
    expect(component).toContain('<AddCompanyModal')
    // The Companies page draws the same form from the same file.
    expect(read('src/app/dashboard/companies/page.tsx')).toContain("import { AddCompanyModal } from '@/components/inline-add/add-company'")
  })

  it('every field posts to the route its form already posts to, never a new create route', () => {
    for (const f of COMPANY_FIELDS) {
      for (const p of INLINE_ADD[f].choices) {
        const r = addCompanyRequest(p, FILLED, INLINE_ADD[f].customerRow)!
        expect(['/api/clients', '/api/companies']).toContain(r.url)
        expect(r.url).toBe(INLINE_ADD[f].route)
      }
    }
  })

  it('on save the new record comes back to the field, chosen', () => {
    expect(component).toContain('onCreated={(says, made) => { if (made) onAdded({ ...made, says }) }}')
    expect(form).toContain('body.data?.client?.id')
    expect(form).toContain('body.data?.company?.id')
    const before = [{ id: 'a', name: 'Corvane Packaging' }]
    const after = withAdded(before, { id: 'b', name: 'Brindlemoor Freight' }, (m) => m)
    expect(after.map((o) => o.id)).toEqual(['a', 'b'])
  })

  it('a company already on the list is chosen once, never listed twice', () => {
    const before = [{ id: 'a', name: 'Corvane Packaging' }]
    expect(withAdded(before, { id: 'a', name: 'Corvane Packaging' }, (m) => m)).toHaveLength(1)
  })

  it('cancelling the dialog keeps everything typed on the form underneath', () => {
    // The dialog holds none of the form's state: Cancel closes the dialog only.
    expect(component).toContain('onClose={() => setOpen(false)}')
    expect(component).not.toMatch(/setForm|reset\(/)
    // A click on the dialog's backdrop is not a click on the form's backdrop.
    expect(form).toContain('onClick={(e) => { e.stopPropagation(); onClose() }}')
  })
})

describe('the classification the field implies is carried into the dialog', () => {
  it('a company added from End client is an End Client', () => {
    const r = addCompanyRequest(INLINE_ADD.END_CLIENT.preset!, FILLED, true)!
    expect(INLINE_ADD.END_CLIENT.choices).toEqual(['END_CLIENT'])
    expect(r.url).toBe('/api/clients')
    expect(r.body.customerType).toBe('END_CLIENT')
  })

  it('a company added from Client (bill to) is a customer of the type chosen: End Client, MSP, Prime Vendor or SI', () => {
    for (const p of INLINE_ADD.BILL_TO.choices) {
      const r = addCompanyRequest(p, FILLED, true)!
      expect(r.url).toBe('/api/clients')
      expect(readCustomerType(r.body.customerType)).toBe(p)
    }
    expect(INLINE_ADD.BILL_TO.choices).not.toContain('CUSTOMER_TYPE_NOT_SET')
  })

  it('a bill-to customer cannot be saved until its type is chosen', () => {
    expect(INLINE_ADD.BILL_TO.preset).toBeNull()
    expect(addCompanyRequest('', FILLED, true)).toBeNull()
    expect(form).toContain('setError(CHOOSE_CUSTOMER_TYPE)')
    expect(CHOOSE_CUSTOMER_TYPE).toBe('Choose what kind of customer they are: End Client, MSP, Prime Vendor or SI.')
  })

  it('the clients route writes the chosen type on the new customer in the same save, and refuses a type that is not one of the four', () => {
    expect(clientsRoute).toContain('await typeCustomer(companyId, client.id, customerType)')
    expect(clientsRoute).toContain("'Choose End Client, MSP, Prime Vendor or SI.'")
    expect(readCustomerType('VENDOR')).toBeNull()
  })

  it('a company added from Bought from is a Supplier', () => {
    const r = addCompanyRequest(INLINE_ADD.SUPPLIER.preset!, FILLED, false)!
    expect(r.url).toBe('/api/companies')
    expect(r.body).toMatchObject({ kind: 'VENDOR', relationship: 'SUPPLIER' })
  })

  it('a firm its Owner marked End client only is refused as a supplier, in the route’s own sentence', () => {
    expect(supplierDirectionRefused('END_CLIENT_ONLY', 'Corvane Packaging')).toBeTruthy()
    expect(read('src/app/api/companies/route.ts')).toContain("as === 'SUPPLIER' ? supplierDirectionRefused(")
    // The dialog shows what the route says, never a sentence of its own.
    expect(form).toContain("refusalSentence(body.error?.message, { what: 'Adding a company' })")
  })

  it('saving a company from a field never emails them', () => {
    for (const f of COMPANY_FIELDS) for (const p of INLINE_ADD[f].choices) {
      const r = addCompanyRequest(p, FILLED, INLINE_ADD[f].customerRow)!
      expect(r.body.invite ?? false).toBe(false)
    }
    expect(form).toContain('{NEVER_EMAILS}')
  })
})

describe('a consultant added from a placement', () => {
  const consultantDialog = read('src/components/inline-add/add-consultant.tsx')

  it('a consultant added inline is sent the bench invitation and can be placed once she says yes', () => {
    expect(INLINE_ADD.CONSULTANT.waitsOn).toBeNull()
    const built = inlineConsultantBody({ name: ' Priya Raman ', email: 'priya@mail.example', skills: 'Spark, dbt' })
    expect('body' in built && built.body).toEqual({ name: 'Priya Raman', email: 'priya@mail.example', skills: ['Spark', 'dbt'], forPlacement: true })
    expect(consultantDialog).toContain("fetch('/api/consultants'")
    expect(consultantDialog).toContain('invitationSays(mail, purpose)')
    expect(INVITATION_GOES).toBe('We send them an invitation to your bench. They can be placed once they say yes.')
    const out = inlineConsultantAnswer(201, { data: { consultant: { id: 'prof-1', personId: 'per-1', person: { id: 'per-1', name: 'Priya Raman' } }, message: 'Priya Raman is on your Candidates.' } })
    expect(out).toEqual({ chosen: { id: 'per-1', profileId: 'prof-1', name: 'Priya Raman', says: 'Priya Raman is on your Candidates.' } })
  })

  it('the Add consultant dialog promises an invitation only where email can leave this deployment', () => {
    expect(invitationSays(true)).toBe(INVITATION_GOES)
    expect(invitationSays(false)).toBe('No email can be sent from here yet. Add them, then send the invitation from Bench.')
    expect(INVITATION_CANNOT_GO).toMatch(/^No email can be sent from here yet\./)
    expect(invitationSays(null)).toBeNull()
    expect(invitationSays(undefined)).toBeNull()
    expect(consultantDialog).toContain("fetch('/api/consultants?limit=1')")
    expect(consultantDialog).toContain('mailLeaves === true')
    expect(consultantDialog).not.toContain('{INVITATION_GOES}')
    expect(read('src/app/api/consultants/route.ts')).toContain('mailLeaves: mailLeaves()')
  })

  it('a placement or teammate field never opens Add company', () => {
    expect(INLINE_COMPANY_FIELDS.has('PLACEMENT')).toBe(false)
    expect(INLINE_COMPANY_FIELDS.has('TEAMMATE')).toBe(false)
    const index = read('src/components/inline-add/index.tsx')
    expect(index).toContain('{open && INLINE_COMPANY_FIELDS.has(field) && (')
    expect(index).toContain("if (!INLINE_COMPANY_FIELDS.has(field) && field !== 'CONSULTANT' && field !== 'CONTACT') return null")
  })

  it('a consultant cannot be added inline without a name and an email, said in a sentence before anything is sent', () => {
    expect(inlineConsultantBody({ name: '', email: 'a@b.example' })).toHaveProperty('says')
    expect(inlineConsultantBody({ name: 'Priya', email: '' })).toHaveProperty('says')
  })

  it('a person already on the firm’s list is chosen, never added twice', () => {
    const out = inlineConsultantAnswer(200, { data: { found: true, forPlacement: true, consultant: { id: 'prof-9', personId: 'per-9', person: { id: 'per-9', name: 'Maya Brooks' } }, message: 'Maya Brooks is already on your list.' } })
    expect('chosen' in out && out.chosen.id).toBe('per-9')
  })

  it('a no she gave shows the route’s own sentence and chooses nobody', () => {
    const says = 'Maya Brooks said no to your bench. Her answer stands.'
    expect(inlineConsultantAnswer(409, { error: { code: 'SAID_NO', message: says } })).toEqual({ says })
  })

  it('+ Add on Consultant needs what the consultants route asks: consultants.write', () => {
    expect(mayInlineAdd('CONSULTANT', ['consultants.write'])).toBe(true)
    expect(mayInlineAdd('CONSULTANT', ['assignments.write'])).toBe(false)
  })
})

describe('a company already on your list comes back with its name', () => {
  it('an "already on your list" company comes back with the name the route gave, never an empty one', () => {
    expect(alreadyOnYourList({ code: 'SAME_NAME_ON_YOUR_LIST', companyId: 'c1', company: 'Ashgrove Mills', message: 'On your list.', field: 'name' }, ''))
      .toEqual({ id: 'c1', name: 'Ashgrove Mills', says: 'On your list.', field: 'name' })
    expect(alreadyOnYourList({ code: 'SAME_DOMAIN_ON_YOUR_LIST', companyId: 'c1', company: 'Ashgrove Mills', field: 'domain' }, 'ashgrove')?.name).toBe('Ashgrove Mills')
    expect(alreadyOnYourList({ code: 'VALIDATION' }, 'x')).toBeNull()
    expect(form).toContain('onOpenExisting(twin.id, twin.name)')
  })
})

describe('+ Add is drawn only where its route would take it', () => {
  it('+ Add on End client and Client (bill to) needs what the clients route asks: assignments.write', () => {
    expect(mayInlineAdd('END_CLIENT', ['assignments.write'])).toBe(true)
    expect(mayInlineAdd('BILL_TO', ['assignments.read'])).toBe(false)
  })

  it('+ Add on Bought from needs what Add company asks of a seated firm: vendors.manage', () => {
    expect(mayInlineAdd('SUPPLIER', ['vendors.manage'])).toBe(true)
    expect(mayInlineAdd('SUPPLIER', ['assignments.write'])).toBe(false)
    expect(mayAddCompany({ seatedAt: { id: 'c', name: 'Tapin' }, permissions: ['assignments.write'], relationship: 'SUPPLIER', kind: 'VENDOR' }).ok).toBe(false)
  })

  it('an Owner holding everything sees + Add on every company field', () => {
    for (const f of COMPANY_FIELDS) expect(mayInlineAdd(f, ['*'])).toBe(true)
  })

  it('the button is not drawn at all where the seat may not add', () => {
    expect(component).toContain('if (!mayInlineAdd(field, permissions, allowed)) return null')
  })
})

describe('every question a create route asks, the inline dialog has a field for', () => {
  it('the companies route takes every body the Bought from dialog posts', () => {
    for (const p of INLINE_ADD.SUPPLIER.choices) {
      const { body } = addCompanyRequest(p, FILLED, false)!
      expect(String(body.name).trim().length).toBeGreaterThanOrEqual(2)
      expect(mayAddCompany({ seatedAt: { id: 'c', name: 'Tapin' }, permissions: ['vendors.manage'], relationship: body.relationship as string, kind: body.kind as string }).ok).toBe(true)
      expect(readTypedDomain(body.domain).ok).toBe(true)
    }
  })

  it('the clients route takes every body the End client and bill-to dialogs post', () => {
    for (const f of ['END_CLIENT', 'BILL_TO'] as const) {
      for (const p of INLINE_ADD[f].choices) {
        const { body } = addCompanyRequest(p, FILLED, true)!
        expect(mayList({ callerCompanyId: 'c', claimedAtDomain: null, alreadyListed: null, name: String(body.name) }).ok).toBe(true)
        expect(readTypedDomain(body.domain).ok).toBe(true)
        expect(readCustomerType(body.customerType)).not.toBeNull()
      }
    }
  })

  it('the dialog draws a box for every field those routes refuse without: the name, the domain and the type', () => {
    expect(form).toContain('htmlFor="add-company-name"')
    expect(form).toContain('htmlFor="add-company-domain"')
    expect(form).toContain('htmlFor="add-company-position"')
    for (const f of COMPANY_FIELDS) for (const p of INLINE_ADD[f].choices) expect(ADD_AS[p].word).toBeTruthy()
  })
})
