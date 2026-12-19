import { mailLeaves } from '@/lib/password-door'
import { RESET_SHUT } from '@/lib/password'
import { DoorFrame, doorHeading } from '../door-frame'
import { ResetForm } from './form'

/**
 * Forgot your password. Without an email sender no link can go, so the
 * page says so before any form (round one of the sign-up walk, item 2).
 * Reset stays shut there even though sign-up opens (2026-10-27): a reset
 * link kept for staff would be a way into an existing account.
 */
export const dynamic = 'force-dynamic'

export default function ResetPage() {
  if (!mailLeaves()) {
    return (
      <DoorFrame>
        <h1 className={`${doorHeading} mb-3`}>Set a new password</h1>
        <p className="text-sm text-etyme-ink">{RESET_SHUT}</p>
        <p className="text-sm mt-6"><a href="/login" className="text-etyme-action-press hover:underline">Back to sign in</a></p>
      </DoorFrame>
    )
  }
  return <ResetForm />
}

/** Decision 213: the tab and the search result name the page. */
export const metadata = { title: 'Reset your password' }
