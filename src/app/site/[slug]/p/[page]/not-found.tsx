import { NO_PAGE_HERE_SAYS } from '@/lib/public-site/not-set-up'

/**
 * A path on a live firm's address that names no page of the firm's
 * (Websites module, 2026-12-12). Neutral like the door's own "not set up yet"
 * (decision 174): no Etyme brand and no other firm's door, served with a 404.
 * The link goes to "/", which on the firm's address is its door.
 */

export default function NoPageHere() {
  return (
    <main data-no-page-here className="min-h-screen flex flex-col items-center justify-center gap-4 bg-white px-6 text-neutral-900">
      <h1 className="text-center text-[26px] font-semibold leading-tight sm:text-[32px]">{NO_PAGE_HERE_SAYS}</h1>
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- "/" is the firm's door on its own address */}
      <a href="/" className="text-[15px] underline underline-offset-4">Go to the home page</a>
    </main>
  )
}
