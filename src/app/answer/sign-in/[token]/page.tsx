import Link from 'next/link'
import type { Route } from 'next'
import { readSignInDoorPage } from '@/lib/notify/sign-in-link-door'
import { TokenPageFrame } from '@/lib/public-site/token-page-frame'
import { CTA_PRIMARY, TYPE } from '@/lib/public-site/grid'
import { signInDoorGone, signInDoorPage, signInDoorUsed } from '@/lib/notify/sign-in-link'

/**
 * The page a firm's sign-in link opens (2026-11-16).
 *
 * One page for every address. It never says whether the address already
 * signs in to Etyme: Continue decides that, at use (`enterSignInDoor`), and
 * sends her to sign in as usual or to choose a password. Opening the page
 * only reads, so a mail scanner that opens every link decides nothing.
 * The link works once: pressed already, the page says so and links to the
 * sign-in page, the same words whichever way the first press went.
 */
export const dynamic = 'force-dynamic'

export default async function SignInDoorPage({ params }: { params: { token: string } }) {
  const read = await readSignInDoorPage(params.token)
  const words = read.ok ? signInDoorPage(read.firmName) : null
  if (words) return (
    <TokenPageFrame heading={words.heading} lead={words.says}>
      <p className={`${TYPE.eyebrow} text-etyme-faint`}>{read.firmName}</p>
      <form method="post" action={`/api/answer/sign-in/${encodeURIComponent(params.token)}`}>
        <button type="submit" className={CTA_PRIMARY}>
          {words.button}
        </button>
      </form>
      <p className="mt-4 max-w-[46ch] text-[14px] text-etyme-muted">{words.after}</p>
    </TokenPageFrame>
  )
  if (!read.ok && read.used && read.firmName) return (
    <TokenPageFrame heading="This link was already used" lead={signInDoorUsed(read.firmName)}>
      <p className="text-[16px]">
        <Link href={'/login' as Route} className="text-etyme-action-press underline underline-offset-2">Go to sign in</Link>
      </p>
    </TokenPageFrame>
  )
  return <TokenPageFrame heading="This link no longer works" lead={signInDoorGone(read.firmName)} />
}
