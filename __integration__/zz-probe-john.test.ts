import { it } from 'vitest'
import { as, req, json } from './harness'
import { GET } from '@/app/api/me/route'
it('probe', async () => {
  as('john@tecwyn.localhost')
  const r = await json(await GET(req('GET', '/api/me')))
  console.log(r.status, JSON.stringify(r.body?.data?.activeContext ?? r.body).slice(0, 600))
})
