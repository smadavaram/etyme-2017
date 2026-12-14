import { NO_PAGE_HERE_SAYS } from '@/lib/public-site/not-set-up'

/**
 * A path on a firm's own address that names no page (Websites module,
 * 2026-12-12). Neutral like the door's own "not set up yet" (decision 174):
 * no Etyme brand, no other firm's door and no link into the app. The link
 * goes to "/", which on the firm's address is its door.
 *
 * Drawn by the door's own "no page here" and by the app's not-found page
 * whenever the address is a firm's (a subdomain or its own domain), so an
 * unknown path or a closed portal on a firm's address never shows Etyme.
 */
export function NoPageHere() {
  return (
    <main data-no-page-here className="min-h-screen flex flex-col items-center justify-center gap-4 bg-white px-6 text-neutral-900">
      <h1 className="text-center text-[26px] font-semibold leading-tight sm:text-[32px]">{NO_PAGE_HERE_SAYS}</h1>
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- "/" is the firm's door on its own address */}
      <a href="/" className="text-[15px] underline underline-offset-4">Go to the home page</a>
    </main>
  )
}

/** True where the middleware read the address as a firm's own (decision 174). */
export function isFirmAddress(hostKind: string | null | undefined): boolean {
  return hostKind === 'SUBDOMAIN' || hostKind === 'CUSTOM'
}
