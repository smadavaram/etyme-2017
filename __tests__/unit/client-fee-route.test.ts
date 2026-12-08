import { describe, it, expect, vi, beforeEach } from 'vitest'
import { readFileSync } from 'node:fs'

/** B4: the client fee setting's route, as the Owner and as everybody else (decision 189, rule 2). */

const order: string[] = []
const state = vi.hoisted(() => ({ role: 'Owner', readOnly: false, isService: false }))
vi.mock('@/lib/db', () => ({ prisma: { role: { findUnique: vi.fn(async () => ({ name: state.role })) } } }))
vi.mock('@/lib/access-log', () => ({
  accessActor: () => ({}),
  recordRefusal: vi.fn(async () => { order.push('logged') }),
}))
vi.mock('@/lib/api-context', () => ({
  getCallerContext: async () => ({ caller: { company: { id: 'co1' }, context: { roleId: 'r1' }, person: { id: 'p1' }, isService: state.isService, readOnly: state.readOnly } }),
  realPersonId: () => 'p1',
}))
const change = vi.fn()
vi.mock('@/lib/money/absorb-setting-db', () => ({
  absorbClients: vi.fn(async () => []),
  changeAbsorb: (a: unknown) => change(a),
}))

const post = (body: unknown) => new Request('http://x/api/settings/billing/absorb', { method: 'POST', body: JSON.stringify(body) }) as never

describe('who pays a client’s fee, through its route', () => {
  beforeEach(() => { order.length = 0; state.role = 'Owner'; state.readOnly = false; change.mockReset() })

  it('an Admin is refused in a sentence, and the refusal is logged before the answer is sent', async () => {
    state.role = 'Admin'
    const { POST } = await import('@/app/api/settings/billing/absorb/route')
    const res = (await POST(post({ clientCompanyId: 'c1', absorb: true, reason: 'renewal' })))!
    order.push('answered')
    expect(res.status).toBe(403)
    expect((await res.json()).error.message).toBe('Who pays a client’s fee is set by the firm’s Owner.')
    expect(order).toEqual(['logged', 'answered'])
    expect(change).not.toHaveBeenCalled()
  })

  it('an AP clerk cannot even read the setting', async () => {
    state.role = 'AP & Payroll'
    const { GET } = await import('@/app/api/settings/billing/absorb/route')
    expect((await GET(new Request('http://x') as never))!.status).toBe(403)
  })

  it('an Owner in a read-only view is refused and nothing is written', async () => {
    state.readOnly = true
    const { POST } = await import('@/app/api/settings/billing/absorb/route')
    const res = (await POST(post({ clientCompanyId: 'c1', absorb: true, reason: 'renewal' })))!
    expect(res.status).toBe(403)
    expect(change).not.toHaveBeenCalled()
  })

  it('a change with no client named is refused in a sentence', async () => {
    const { POST } = await import('@/app/api/settings/billing/absorb/route')
    const res = (await POST(post({ absorb: true, reason: 'renewal' })))!
    expect(res.status).toBe(422)
    expect((await res.json()).error.message).toBe('Choose the client.')
  })

  it('a change with no reason answers the rule’s own sentence, which the screen shows', async () => {
    change.mockResolvedValue({ ok: false, says: 'Give a reason for the change. It is kept on the record.' })
    const { POST } = await import('@/app/api/settings/billing/absorb/route')
    const res = (await POST(post({ clientCompanyId: 'c1', absorb: true, reason: '' })))!
    expect(res.status).toBe(422)
    expect((await res.json()).error.message).toMatch(/Give a reason/)
  })

  it('the Owner’s change is saved and says so without promising a month it starts from', async () => {
    change.mockResolvedValue({ ok: true, row: { seq: 2, fromAbsorb: false, toAbsorb: true, reason: 'renewal' } })
    const { POST } = await import('@/app/api/settings/billing/absorb/route')
    const res = (await POST(post({ clientCompanyId: 'c1', absorb: true, reason: 'renewal' })))!
    expect(res.status).toBe(201)
    expect((await res.json()).data.says).not.toMatch(/next statement/)
  })
})

describe('the client fee screen asks every question its route asks', () => {
  const page = readFileSync('src/app/dashboard/ar/client-fee/page.tsx', 'utf8')
  it('the screen sends the client, the choice and a reason, and the reason box says it is required', () => {
    expect(page).toMatch(/clientCompanyId: row.clientCompanyId, absorb: !row.absorb, reason/)
    expect(page).toContain('Reason (required)')
  })
  it('the confirm icon is never greyed out without words, so the route’s sentence can be reached', () => {
    expect(page).not.toMatch(/disabled=\{!reason/)
  })
  it('a refusal is shown apart from the saved message', () => {
    expect(page).toContain('data-refused')
  })
  it('one client reads "1 client", never "1 clients"', () => {
    expect(page).toContain("rows.length === 1 ? 'client' : 'clients'")
  })
})
