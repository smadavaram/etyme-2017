import { DoorFrame, doorHeading } from '../door-frame'
import { deploymentSecret, openBlob } from '@/lib/identity/oidc'
import { signInRefusal } from '@/lib/login-doors'
import { FinishDirectorySignIn } from './finish'

/**
 * Back from a company's own directory (founder, 2026-11-11).
 *
 * On a yes, the browser holds a two-minute ticket the server set; the
 * client half hands it to NextAuth's `directory-oidc` door, which spends
 * it once and mints the session like every other door. On a no, the
 * sentence is the directory door's own, sealed by the server so nobody
 * can put words on this page through its address.
 */
export const dynamic = 'force-dynamic'

export default function DirectoryReturn({ searchParams }: { searchParams?: { next?: string; error?: string; r?: string } }) {
  if (searchParams?.error) {
    const own = deploymentSecret()
    const sealed = own ? openBlob<{ says: string }>(searchParams.r, 'sso-refusal', own) : null
    const says = sealed?.says ?? signInRefusal(searchParams.error) ?? 'That sign-in did not go through.'
    return (
      <DoorFrame>
        <h1 className={`${doorHeading} mb-3`}>Your company&rsquo;s directory did not sign you in</h1>
        <p role="alert" className="text-sm text-etyme-attention"><svg aria-hidden="true" data-status-icon="attention" viewBox="0 0 12 12" className="mr-1 inline h-3 w-3 -translate-y-px" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M6 1.8 10.6 10H1.4z" /><path d="M6 5v2.2M6 8.6v.1" /></svg>{says}</p>
        <p className="text-sm mt-6"><a href="/login" className="text-etyme-action-press hover:underline">Back to sign in</a></p>
      </DoorFrame>
    )
  }
  return (
    <DoorFrame>
      <FinishDirectorySignIn next={searchParams?.next ?? '/setup'} />
    </DoorFrame>
  )
}

/** Decision 213: the tab and the search result name the page. */
export const metadata = { title: 'Sign in with your company' }
