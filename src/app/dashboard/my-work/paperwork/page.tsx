'use client'

import { HelpTip } from '@/components/help-tip'
import { YourPapers } from '../papers'
import { OwnPapers } from '../../documents/own-papers'

/**
 * The page a chase letter names.
 *
 * Every letter the watch sends a worker ends "Upload it from your
 * Paperwork page." Until today there was no such page — her menu read
 * Your work · Your page · Who has you · Your data · Notifications — so
 * every chase in the system pointed at a door that was not there. The
 * section on her work page is still there, under `#paperwork`; this is
 * the same section with an address of its own, so a letter can name it
 * and one click lands her on the thing the letter described.
 *
 * It is a page and not a nav entry because the sidebar belongs to
 * `etyme-architect`: the link into "You" is theirs to add, and the
 * letter's wording is `etyme-conversation`'s. Both are asks, and until
 * either lands this URL works, the link from the work page works, and
 * nothing in between is broken.
 */
export default function PaperworkPage() {
  return (
    <div className="max-w-4xl">
      <div className="text-[10px] uppercase tracking-[0.12em] text-etyme-faint font-medium mb-1">You</div>
      <h1 className="font-serif text-[28px] text-etyme-ink tracking-[-0.02em] mb-1">Your paperwork</h1>
      {/* The sentence under the heading is the section's own, so the
          page and the work page cannot describe the same list two
          different ways. */}
      <div className="mb-5"><HelpTip label="About your paperwork">Nobody can start you on a site without the right papers. Renewing the ones that run out is yours, for every firm.</HelpTip></div>

      <YourPapers standalone />

      {/* Papers she keeps on her own file before anybody asks — a license,
          a certificate — with "Put on file" on each (onboarding walk,
          2026-10-27). Regulatory's section and route; drawn here so a
          worker or a candidate has the add button. */}
      <div className="mb-6">
        <OwnPapers about="ME" heading="Your own papers" />
      </div>

      <a href="/dashboard/my-work" className="text-sm text-etyme-action hover:underline">
        Back to your work
      </a>
    </div>
  )
}
