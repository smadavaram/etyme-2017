import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { readdirSync, statSync, readFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { as, req, prisma, resetDatabase } from './harness'

/**
 * S2, Dec 20 first release: one tenant never reads another, on every
 * read route.
 *
 * Two firms that do not trade. The second holds a person, a client
 * company it recorded, and a note, each carrying a word nobody else
 * uses. The first firm's Owner, holding every permission, calls every
 * GET route that takes no id in its path. No answer may carry the second
 * firm's ids or any of its words, whatever its status.
 *
 * Routes with an id in the path are not swept here: asking for another
 * firm's record by id is the refusal path, proved route by route in the
 * files that own those routes. Routes skipped below say why.
 */

const API = join(process.cwd(), 'src/app/api')
const A_OWNER = 'iso-owner@alderbrook.example'
const B_OWNER = 'iso-owner@quarrystone.example'
const WORD = 'Zyxquarrel'

const SKIP: Readonly<Record<string, string>> = {
  'notifications/stream': 'A stream that never ends; it reads the same notices as notifications, which is swept.',
}

function routes(): string[] {
  const out: string[] = []
  const walk = (d: string) => {
    for (const n of readdirSync(d)) {
      const p = join(d, n)
      if (statSync(p).isDirectory()) walk(p)
      else if (n === 'route.ts') out.push(p)
    }
  }
  walk(API)
  return out
    .map((p) => relative(API, p).split(sep).slice(0, -1).join('/'))
    .filter((r) => !r.includes('['))
    .filter((r) => /export\s+(async\s+function|const)\s+GET\b/.test(readFileSync(join(API, r, 'route.ts'), 'utf8')))
    .filter((r) => !(r in SKIP))
    .sort()
}

const secrets: string[] = []

async function firm(name: string, slug: string, owner: string) {
  const c = await prisma.company.create({ data: { name, slug, kind: 'VENDOR', currency: 'USD' } })
  const role = await prisma.role.create({ data: { companyId: c.id, name: 'Owner', permissions: ['*'], isDefault: true } })
  const p = await prisma.person.create({ data: { name: owner.split('@')[0], primaryEmail: owner } })
  await prisma.context.create({ data: { personId: p.id, type: 'EMPLOYEE', companyId: c.id, roleId: role.id } })
  return { company: c, owner: p }
}

describe('one tenant never reads another', () => {
  const savedCron = process.env.CRON_SECRET
  beforeAll(async () => {
    // As in production: the nightly routes take a secret no seat holds,
    // so a seat calling one is refused and reads nothing.
    process.env.CRON_SECRET = 'iso-test-secret-not-sent'
    await resetDatabase()
    await firm('Alderbrook Staffing', 'alderbrook-iso', A_OWNER)
    const b = await firm(`${WORD} Partners`, 'quarrystone-iso', B_OWNER)
    const worker = await prisma.person.create({ data: { name: `Ines ${WORD}`, primaryEmail: `ines.${WORD.toLowerCase()}@mail.example` } })
    await prisma.context.create({ data: { personId: worker.id, type: 'EMPLOYEE', companyId: b.company.id } })
    const client = await prisma.company.create({ data: { name: `${WORD} Foods`, slug: 'zyx-foods-iso', kind: 'CLIENT', currency: 'USD' } })
    secrets.push(WORD, WORD.toLowerCase(), b.company.id, b.owner.id, worker.id, client.id, B_OWNER)
  }, 240_000)

  afterAll(() => {
    if (savedCron === undefined) delete process.env.CRON_SECRET; else process.env.CRON_SECRET = savedCron
  })

  const list = routes()

  it('there are read routes to sweep', () => {
    expect(list.length).toBeGreaterThan(100)
  })

  it.each(list)('the first firm’s Owner reading /api/%s sees nothing of the second firm', async (route) => {
    as(A_OWNER)
    const mod = await import(/* @vite-ignore */ join(API, route, 'route.ts'))
    let text = ''
    try {
      const res: Response = await mod.GET(req('GET', `/api/${route}`), { params: {} })
      text = await Promise.race([
        res.text(),
        new Promise<string>((r) => setTimeout(() => r(''), 5_000)),
      ])
    } catch (err) {
      // A route that throws leaks nothing through its body; S1 is the
      // check that it is reported. Its message is still read for a leak.
      text = String((err as Error)?.message ?? err)
    }
    const leaked = secrets.filter((s) => text.includes(s))
    expect(leaked, `/api/${route} answered with the other firm’s ${leaked.join(', ')}`).toEqual([])
  }, 30_000)
})
