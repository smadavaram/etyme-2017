import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { INLINE_ADD, ADD_AS, addCompanyRequest, mayInlineAdd, inlineContactBody, inlineContactAnswer, CONTACT_NOBODY_EMAILED } from '@/components/inline-add/rules'

/**
 * D-007: two more kinds of field offer "+ Add". Any company, for a
 * picker that reads the register (the decision queue), and a contact at
 * a company the field already names (the week approval's approver).
 */

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')
const component = read('src/components/inline-add/index.tsx')
const contactDialog = read('src/components/inline-add/add-contact.tsx')
const contactsRoute = read('src/app/api/contacts/route.ts')
const weekPage = read('src/app/dashboard/weeks/[id]/page.tsx')
const weekReader = read('src/lib/week-approval.ts')
const TYPED = { name: 'Brindlemoor Freight', entityType: '', domain: 'brindlemoor.example', slug: '', contactName: '', email: '', invite: false }

describe('any company, added from a field that reads the register', () => {
  it('opens the existing Add company form', () => {
    expect(INLINE_ADD.ANY_COMPANY.form).toBe('Add company')
    expect(component).toContain('<AddCompanyModal')
  })

  it('offers every classified answer and never "Not classified yet", because such a company writes no register row', () => {
    expect(INLINE_ADD.ANY_COMPANY.choices).not.toContain('NOT_CLASSIFIED')
    expect(INLINE_ADD.ANY_COMPANY.choices.length).toBe(Object.keys(ADD_AS).length - 1)
  })

  it('makes the person choose an answer before saving, and every answer posts a position', () => {
    expect(INLINE_ADD.ANY_COMPANY.preset).toBeNull()
    for (const p of INLINE_ADD.ANY_COMPANY.choices) {
      const r = addCompanyRequest(p, TYPED, INLINE_ADD.ANY_COMPANY.customerRow)!
      expect(['/api/clients', '/api/companies']).toContain(r.url)
      if (r.url === '/api/companies') expect(r.body.relationship).toBeTruthy()
    }
  })

  it('a use may require its own gate instead of the route permission, as the decision queue requires Owner or Admin', () => {
    expect(mayInlineAdd('ANY_COMPANY', ['vendors.manage'])).toBe(true)
    expect(mayInlineAdd('ANY_COMPANY', ['vendors.manage'], false)).toBe(false)
    expect(mayInlineAdd('ANY_COMPANY', [], true)).toBe(true)
    expect(component).toContain('mayInlineAdd(field, permissions, allowed)')
  })
})

describe('a contact, added at the company the field names', () => {
  it('opens Add contact with the company fixed and posts to the Contacts page’s own route', () => {
    expect(INLINE_ADD.CONTACT.form).toBe('Add contact')
    expect(INLINE_ADD.CONTACT.route).toBe('/api/contacts')
    expect(contactDialog).toContain("fetch('/api/contacts'")
    expect(inlineContactBody({ name: 'Imogen Calder', email: 'imogen@northbend.example' }, 'co-1')).toEqual({ body: { name: 'Imogen Calder', email: 'imogen@northbend.example', atCompanyId: 'co-1' } })
    // Never drawn without the company to fix.
    expect(component).toContain("if (field === 'CONTACT' && !atCompanyId) return null")
  })

  it('every question the contacts route asks, the dialog has a field for: a name, an email and the company', () => {
    expect(contactsRoute).toContain("field: 'atCompanyId'")
    expect(contactDialog).toContain("field('name', 'Name *')")
    expect(contactDialog).toContain("field('email', 'Email *', 'email')")
  })

  it('a name and an email are both required, each refused in a sentence before anything is posted', () => {
    expect(inlineContactBody({ name: '', email: 'a@b.example' }, 'co-1')).toEqual({ says: 'A name, so somebody can be told who this is.' })
    expect(inlineContactBody({ name: 'Imogen', email: 'not-an-address' }, 'co-1')).toEqual({ says: 'An email address, so they can be chosen here and reached later.' })
  })

  it('says before Save that nobody is emailed', () => {
    expect(CONTACT_NOBODY_EMAILED).toMatch(/^Nobody is emailed/)
    expect(contactDialog).toContain('{CONTACT_NOBODY_EMAILED}')
  })

  it('shows the route’s own refusal sentence, such as a company not on the firm’s list, and chooses nobody', () => {
    const says = 'That company is not on your Companies list.'
    expect(inlineContactAnswer(403, { error: { code: 'NOT_ON_YOUR_BOOK', message: says } })).toEqual({ says })
    expect(inlineContactAnswer(201, { data: { contact: { id: 'c1', name: 'Imogen', email: 'i@n.example' }, says: 'Saved.' } }))
      .toEqual({ chosen: { id: 'c1', name: 'Imogen', email: 'i@n.example', says: 'Saved.' } })
  })
})

describe('the week approval’s approver may be added as a contact at the client', () => {
  it('draws + Add a contact, fixed to the client, beside the approver', () => {
    expect(weekPage).toContain('field="CONTACT"')
    expect(weekPage).toContain('atCompanyId={seen.act.contactsAt}')
  })

  it('the new contact joins the contacts offered and is chosen as the approver', () => {
    expect(weekPage).toContain('setForm({ ...form, approverName: c.name, approverEmail: c.email })')
    expect(weekPage).toContain('setSeen({ ...seen, act: { ...seen.act, contacts } })')
  })

  it('typing the approver by hand still works', () => {
    expect(weekPage).toContain('placeholder="Their email address"')
  })

  it('is never offered to the worker on her own week', () => {
    expect(weekReader).toContain("contactsAt: who.as !== 'WORKER' && r.companyId && r.worksAt && mayWorkAt(await r.worksAt(), c.clientId) ? c.clientId : null")
  })

  it('is drawn only where the contacts route would take the client, by the route\'s own check and book', () => {
    expect(weekReader).toContain("import { mayWorkAt, type WorksAtBook } from '@/lib/contacts'")
    expect(weekReader).toContain("import { worksAtBook } from '@/app/api/contacts/works-at'")
    expect(weekReader).toContain('worksAt: () => worksAtBook(caller)')
  })
})
