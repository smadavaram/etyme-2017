import { NOT_SET_UP_SAYS } from '@/lib/public-site/not-set-up'

/**
 * A firm's address with no door to show (decision 174). Neutral: no Etyme
 * brand, no home page, no other firm's door. Served with a 404.
 */
export default function SiteNotSetUp() {
  return (
    <main data-site-not-set-up className="min-h-screen flex items-center justify-center bg-white px-6 text-neutral-900">
      <h1 className="text-center text-[26px] font-semibold leading-tight sm:text-[32px]">{NOT_SET_UP_SAYS}</h1>
    </main>
  )
}
