import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { NextRequest } from 'next/server'

/**
 * S1, Dec 20 first release: a production error reaches staff.
 * The arithmetic of who hears is in alerts.test.ts; this is the wrapper a
 * route puts round its handler, and the one check a release reads first.
 */

const created: any[] = []
let dbDown = false
vi.mock('@/lib/db', () => ({
  prisma: {
    incident: {
      create: vi.fn(async ({ data }: any) => {
        if (dbDown) throw new Error('database unreachable')
        created.push(data)
        return { id: `inc${created.length}` }
      }),
      findFirst: vi.fn(async () => null),
      update: vi.fn(async () => ({})),
    },
  },
}))

import { reportingErrors, alertsReady, FAILED_SENTENCE } from '@/lib/alerts'

const saved = { ...process.env }
beforeEach(() => { created.length = 0; dbDown = false; vi.spyOn(console, 'error').mockImplementation(() => {}) })
afterEach(() => {
  for (const k of ['ETYME_STAFF_EMAILS', 'RESEND_API_KEY', 'SENDGRID_API_KEY', 'NOTIFY_FROM_EMAIL']) {
    if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]
  }
  vi.restoreAllMocks()
})

describe('a route that throws is written down before the answer leaves', () => {
  it('a route that answers normally is passed through untouched', async () => {
    const GET = reportingErrors('Bills list', async (_req: NextRequest) => Response.json({ data: 1 }, { status: 200 }))
    const r = await GET(new NextRequest('http://localhost/api/bills'))
    expect(r.status).toBe(200)
    expect(created).toHaveLength(0)
  })

  it('a route that throws writes one incident naming the place and the path, then answers 500 in a sentence', async () => {
    const GET = reportingErrors('Bills list', async (_req: NextRequest) => { throw new Error('column missing') })
    const r = await GET(new NextRequest('http://localhost/api/bills?x=1'))
    expect(r.status).toBe(500)
    expect((await r.json()).error.message).toBe(FAILED_SENTENCE)
    expect(created).toHaveLength(1)
    expect(created[0]).toMatchObject({ where: 'Bills list', message: 'column missing', path: '/api/bills', side: 'SERVER' })
  })

  it('the answer never claims staff were told, because the email may not leave', () => {
    expect(FAILED_SENTENCE).not.toMatch(/told|emailed|notified/i)
  })

  it('when the database itself is down the route still answers 500 and the failure stays on the log line', async () => {
    dbDown = true
    const GET = reportingErrors('Bills list', async (_req: NextRequest) => { throw new Error('boom') })
    const r = await GET(new NextRequest('http://localhost/api/bills'))
    expect(r.status).toBe(500)
    expect(console.error).toHaveBeenCalledWith('[Bills list]', 'boom')
  })
})

describe('a release reads whether failures can reach anybody', () => {
  it('with no staff address and no sender, both missing pieces are named', () => {
    delete process.env.ETYME_STAFF_EMAILS; delete process.env.RESEND_API_KEY; delete process.env.SENDGRID_API_KEY; delete process.env.NOTIFY_FROM_EMAIL
    const a = alertsReady()
    expect(a.ready).toBe(false)
    expect(a.missing).toHaveLength(2)
  })

  it('with a staff address but no sender, only the sender is named as missing', () => {
    process.env.ETYME_STAFF_EMAILS = 'ops@etyme.example'
    delete process.env.RESEND_API_KEY; delete process.env.SENDGRID_API_KEY; delete process.env.NOTIFY_FROM_EMAIL
    expect(alertsReady().missing).toEqual(['No email sender is configured (RESEND_API_KEY and NOTIFY_FROM_EMAIL).'])
  })
})

describe('the routes that can fail without telling staff may only get fewer', () => {
  it('no new route is added that neither reports its errors nor wraps its handler', async () => {
    const { readdirSync, statSync, readFileSync } = await import('node:fs')
    const { join } = await import('node:path')
    const out: string[] = []
    const walk = (d: string) => { for (const n of readdirSync(d)) { const p = join(d, n); if (statSync(p).isDirectory()) walk(p); else if (n === 'route.ts') out.push(p) } }
    walk(join(process.cwd(), 'src/app/api'))
    const silent = out.filter((p) => !/reportError|reportingErrors/.test(readFileSync(p, 'utf8')))
    // 452 on 2026-12-08, when the wrapper was added. Lower this number when
    // a route is wrapped; it may never go up.
    expect(silent.length).toBeLessThanOrEqual(452)
  })
})
