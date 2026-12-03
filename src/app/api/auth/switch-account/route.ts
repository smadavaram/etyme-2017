import { NextRequest, NextResponse } from 'next/server'
import { cookiesToClear } from '@/lib/login-doors'
import { sessionCookieDomain } from '@/lib/plugin-host'

/**
 * POST /api/auth/switch-account
 *
 * "Use another account" (D-008): clears every spelling of the session
 * cookie, host-only and on the shared domain, and the app's remembered
 * seat, so the next page reads nobody. Reads no person and writes no row;
 * it only takes cookies away. Refused from another site, so a page
 * elsewhere cannot sign a person out.
 */
export async function POST(request: NextRequest) {
  const origin = request.headers.get('origin')
  if (origin && origin !== request.nextUrl.origin) {
    return NextResponse.json({ error: 'Sign out from Etyme itself.' }, { status: 403 })
  }
  const res = NextResponse.json({ data: { signedOut: true } }, { headers: { 'Cache-Control': 'no-store' } })
  const sent = request.cookies.getAll().map((c) => c.name)
  const domain = sessionCookieDomain(process.env.NEXTAUTH_URL ?? '', process.env.NEXT_PUBLIC_PLATFORM_HOST ?? 'etyme.com')
  const secure = request.nextUrl.protocol === 'https:' || (process.env.NEXTAUTH_URL ?? '').startsWith('https://')
  for (const name of cookiesToClear(sent)) {
    // A __Secure- cookie can only be set, or cleared, over a secure flag.
    const flags = `Path=/; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; SameSite=Lax${secure || name.startsWith('__Secure-') ? '; Secure' : ''}`
    res.headers.append('Set-Cookie', `${name}=; ${flags}`)
    if (domain) res.headers.append('Set-Cookie', `${name}=; ${flags}; Domain=${domain}`)
  }
  return res
}
