import { describe, it, expect } from 'vitest'
import { START_FREE } from '@/lib/public-site/home-page-words'
import { CLIENT_SIGN_UP } from '@/lib/public-site/skeleton-words'

// Decision 213, round-4 audit item 3: the company kind is filled from the
// door the visitor came through, so step 2 never opens on an empty choice.
describe('sign-up opens on the kind of company the door was for', () => {
  it('the home page Start free opens sign-up with the client kind already chosen', () => {
    expect(START_FREE.href).toBe('/signup?type=client')
  })
  it('the client sign-up band opens sign-up with the client kind already chosen', () => {
    expect(CLIENT_SIGN_UP.href).toBe('/signup?type=client')
  })
})
