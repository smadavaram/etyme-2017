import { describe, it, expect, beforeAll } from 'vitest'
import { as, req, json, prisma, freshWorld } from './harness'
import { INLINE_ADD, addCompanyRequest } from '@/components/inline-add/rules'

/**
 * D-007: "+ Add" on a field posts the existing Add company form's body to
 * its existing route, on the seeded world, and the record comes back with
 * the classification the field implies. Made-up firms only.
 */

const clients = await import('@/app/api/clients/route')
const companies = await import('@/app/api/companies/route')

const OWNER = 'world-brightmoor@demo.etyme.local'
let brightmoor = ''
const typed = (name: string, domain: string) => ({ name, entityType: '', domain, slug: '', contactName: '', email: '', invite: false })
const post = async (url: string, body: unknown) =>
  json(await (url === '/api/clients' ? clients.POST : companies.POST)(req('POST', url, body) as any))

beforeAll(async () => {
  await freshWorld()
  brightmoor = (await prisma.company.findUniqueOrThrow({ where: { slug: 'world-brightmoor' }, select: { id: true } })).id
  as(OWNER)
}, 600_000)

describe('a company added from a field on Record a placement', () => {
  it('a bill-to added as an MSP comes back with its id and is a customer of type MSP, in the one save', async () => {
    const r = addCompanyRequest('MSP', typed('Quillfield Programs', 'quillfield.example'), INLINE_ADD.BILL_TO.customerRow)!
    const res = await post(r.url, r.body)
    expect(res.status).toBe(201)
    const id = res.body.data.client.id
    const row = await prisma.counterparty.findFirstOrThrow({ where: { companyId: brightmoor, otherCompanyId: id, relationship: 'CLIENT' } })
    expect(row.customerType).toBe('MSP')
  })

  it('an end client added from End client is a customer of type End Client', async () => {
    const r = addCompanyRequest('END_CLIENT', typed('Harrowgate Mills', 'harrowgate-mills.example'), true)!
    const res = await post(r.url, r.body)
    const row = await prisma.counterparty.findFirstOrThrow({ where: { companyId: brightmoor, otherCompanyId: res.body.data.client.id, relationship: 'CLIENT' } })
    expect(row.customerType).toBe('END_CLIENT')
  })

  it('a customer type that is not one of the four is refused in a sentence and nothing is written', async () => {
    const res = await post('/api/clients', { name: 'Ostrander Works', customerType: 'VENDOR' })
    expect(res.status).toBe(422)
    expect(res.body.error.message).toBe('Choose End Client, MSP, Prime Vendor or SI.')
    expect(await prisma.company.count({ where: { name: 'Ostrander Works' } })).toBe(0)
  })

  it('a supplier added from Bought from comes back with its id and is on the register as a Supplier, and nobody is emailed', async () => {
    const r = addCompanyRequest('SUPPLIER', typed('Pellworth Staffing', 'pellworth.example'), false)!
    const res = await post(r.url, r.body)
    expect(res.status).toBe(200)
    const id = res.body.data.company.id
    expect(await prisma.counterparty.count({ where: { companyId: brightmoor, otherCompanyId: id, relationship: 'SUPPLIER' } })).toBe(1)
    expect(await prisma.supplierInvite.count({ where: { companyId: id } })).toBe(0)
  })
})
