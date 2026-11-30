/**
 * The tenant's own door is a setting the Owner changes on Settings >
 * Sign-in (Pax, 2026-11-28; record 145). The screen and the route share one
 * shape, so every question the route asks has a field on the screen.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { STACK_FIELDS, readStackChange, stackChangeBody, SIGN_IN_STACKS } from '@/lib/identity/stack-change'

const page = readFileSync(join(process.cwd(), 'src/app/dashboard/settings/sign-in/page.tsx'), 'utf8')

describe('every question the sign-in door route asks, the Settings control has a field for', () => {
  it('a door and a reason typed on the screen are accepted by the route, for each door and for clearing it', () => {
    for (const stack of ['', ...SIGN_IN_STACKS] as const) {
      const r = readStackChange(stackChangeBody({ stack, reason: 'We moved to Microsoft 365.' }))
      expect(r.ok, stack || 'clear').toBe(true)
    }
  })

  it('every field the route refuses without is a field the screen draws', () => {
    expect(readStackChange({ stack: 'GOOGLE' })).toMatchObject({ ok: false, field: 'reason' })
    expect(readStackChange({ stack: 'YAHOO', reason: 'x' })).toMatchObject({ ok: false, field: 'stack' })
    for (const f of STACK_FIELDS) expect(page, f).toContain(`fieldError.${f}`)
    expect(page).toContain("'/api/settings/sign-in/stack', 'PUT', stackChangeBody(st)")
  })

  it('LinkedIn is never offered as a tenant\'s door', () => {
    expect(readStackChange({ stack: 'LINKEDIN', reason: 'x' })).toMatchObject({ ok: false, field: 'stack' })
    expect(SIGN_IN_STACKS).toEqual(['GOOGLE', 'MICROSOFT'])
  })
})
