import { it, beforeAll } from 'vitest'
import { as, req, json, prisma, freshWorld } from './harness'
import { GET } from '@/app/api/timesheets/route'
it('probe', async () => {
  const p = await prisma.person.findFirst({ where: { name: 'John Martinez' }, select: { primaryEmail: true, id: true, contexts: { select: { type: true, company: { select: { name: true, kind: true } }, role: { select: { name: true } } } } } })
  console.log(JSON.stringify(p))
  as(p!.primaryEmail)
  const r = await json(await GET(req('GET', '/api/timesheets')))
  console.log(r.status, JSON.stringify(r.body?.data?.filing ?? r.body).slice(0, 800), JSON.stringify(r.body?.data?.desk))
})
