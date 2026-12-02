import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it, expect, vi, afterEach } from 'vitest'
import { setInternalStaff, INTERNAL_STAFF_ROUTE } from '@/components/bench/internal-staff-switch'

/**
 * Every question a route asks, its screen has a field for (2026-11-02):
 * the internal staff route refuses without a person and a choice, and the
 * switch sends both.
 */

const route = readFileSync(join(process.cwd(), 'src/app/api/settings/bench/internal-staff/route.ts'), 'utf8')

afterEach(() => vi.unstubAllGlobals())

describe('The internal staff switch and its route (D-004)', () => {
  it('the switch calls the route that sets internal staff', () => {
    expect(INTERNAL_STAFF_ROUTE).toBe('/api/settings/bench/internal-staff')
  })

  it('every field the route refuses without, the switch sends', async () => {
    const asked = [...route.matchAll(/field: '(\w+)'|'VALIDATION', '[^']*', '(\w+)'/g)].map((m) => m[1] ?? m[2])
    expect(asked.sort()).toEqual(['internal', 'personId'])
    const fetch = vi.fn(async () => new Response(JSON.stringify({ data: { message: 'ok' } }), { status: 200 }))
    vi.stubGlobal('fetch', fetch)
    await setInternalStaff('p1', true)
    const sent = JSON.parse((fetch.mock.calls[0] as unknown as [string, RequestInit])[1].body as string)
    for (const f of asked) expect(sent).toHaveProperty(f)
  })

  it('an admin the Owner chose is not let through yet: the route passes delegated as false', () => {
    expect(route).toMatch(/delegated: false/)
  })
})
