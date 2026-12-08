import { describe, it, expect, beforeAll } from 'vitest'
import { as, req, json, prisma, freshWorld } from './harness'
import { GET as readPage, PATCH as editPage } from '@/app/api/me/portfolio/route'

/**
 * Found by the learner-flow walk (2026-12-07, scripts/verify/learner-flow.mjs):
 * a learner turning on her own page (/c, decision 170) was offered her name as
 * the address, pressed Claim, and was refused because another person with the
 * same name held it. The screen offered an address it would not give.
 * The suggestion is now always one Claim accepts.
 */
const FIRST = 'lena.flow.first@learner-flow.test'
const SECOND = 'lena.flow.second@learner-flow.test'

async function newLearner(email: string) {
  const p = await prisma.person.create({ data: { name: 'Lena Flow', primaryEmail: email } })
  await prisma.context.create({ data: { personId: p.id, type: 'CONSULTANT' } })
  await prisma.consultantProfile.create({ data: { personId: p.id, skills: [], visibility: 'INTERNAL' } })
}

async function suggested(email: string) {
  as(email)
  return (await json(await readPage(req('GET', '/api/me/portfolio')))).body.data.suggestion as string
}

async function claim(email: string, address: string) {
  as(email)
  return json(await editPage(req('PATCH', '/api/me/portfolio', { address })))
}

describe('the address offered on her own page is one she can claim', () => {
  beforeAll(async () => {
    await freshWorld()
    await newLearner(FIRST)
    await newLearner(SECOND)
  }, 300_000)

  it('the first Lena Flow is offered her name, and Claim takes it', async () => {
    const s = await suggested(FIRST)
    expect(s).toBe('lena-flow')
    expect((await claim(FIRST, s)).status).toBe(200)
  })

  it('a second person with the same name is offered the next free address, and Claim takes it', async () => {
    const s = await suggested(SECOND)
    expect(s).toBe('lena-flow-2')
    expect((await claim(SECOND, s)).status).toBe(200)
  })
})
