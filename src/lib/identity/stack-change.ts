/**
 * The tenant's own door, as Settings > Sign-in asks for it and as
 * PUT /api/settings/sign-in/stack reads it (Pax, 2026-11-28; record 145).
 * Pure, so the screen and the route share one shape and the contract test
 * can prove every question the route asks has a field on the screen.
 *
 * LinkedIn is never a tenant's door: it is a candidate's own.
 */
import type { SignInStack } from './policy'

export const SIGN_IN_STACKS = ['GOOGLE', 'MICROSOFT'] as const satisfies readonly SignInStack[]

/** The fields the screen draws for this change. */
export const STACK_FIELDS = ['stack', 'reason'] as const

export type StackTyped = { stack: '' | SignInStack; reason: string }

/** What the screen posts: an empty choice clears the door. */
export function stackChangeBody(v: StackTyped): { stack: SignInStack | null; reason: string } {
  return { stack: v.stack === '' ? null : v.stack, reason: v.reason }
}

export function stackWord(s: SignInStack | null): string {
  return s === 'GOOGLE' ? 'Google' : s === 'MICROSOFT' ? 'Microsoft' : 'any door'
}

/** The route's reading of the body, or the field it refuses over, in a sentence. */
export function readStackChange(body: unknown):
  | { ok: true; stack: SignInStack | null; reason: string }
  | { ok: false; field: 'stack' | 'reason'; says: string } {
  const b = (body ?? {}) as { stack?: unknown; reason?: unknown }
  const raw = b.stack === undefined || b.stack === null || b.stack === '' ? null : String(b.stack)
  if (raw !== null && !(SIGN_IN_STACKS as readonly string[]).includes(raw)) {
    return { ok: false, field: 'stack', says: 'Choose Google, Microsoft, or no single door.' }
  }
  const reason = typeof b.reason === 'string' ? b.reason.trim().slice(0, 500) : ''
  if (!reason) return { ok: false, field: 'reason', says: 'Say why, in a sentence. It is kept beside the change.' }
  return { ok: true, stack: raw as SignInStack | null, reason }
}
