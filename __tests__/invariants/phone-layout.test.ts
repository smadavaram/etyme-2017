/**
 * Nothing puts columns side by side on a phone unless it means to.
 *
 * ── The bug this is built from ───────────────────────────────────────
 *
 * The founder opened the Add consultant form on a phone. "Full name" and
 * "Email" sat side by side in a two-column grid with no mobile
 * breakpoint, so they read as first name and last name — and a surname
 * went into the email field. The form then refused silently, because the
 * browser's own validation has nowhere to draw a bubble inside a modal.
 *
 * The layout invited the mistake and the validation hid it.
 *
 * Tailwind is mobile-first: an unprefixed `grid-cols-2` is two columns at
 * 375px, not two columns on a desktop. That is easy to write by accident
 * and impossible to see unless somebody opens the thing on a phone —
 * which is exactly why it survived in 28 files.
 */

import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { execSync } from 'node:child_process'
import { gridsWithoutBreakpoint } from '@/lib/positioning'

const FILES = execSync('find src/app -name "*.tsx"', { encoding: 'utf8' })
  .split('\n')
  .filter(Boolean)

/**
 * Places that genuinely mean several columns on a phone.
 *
 * A list rather than a softer rule, because "how many columns is too
 * many" depends on what is in them — two form fields is wrong at 375px
 * and four day-boxes is fine — and a rule that tries to know the
 * difference would be wrong more often than a list somebody has to
 * justify a line in.
 */
const DELIBERATE: Record<string, string> = {
  'src/app/dashboard/settings/setup/checklist.tsx':
    'The setup checklist\'s list: a 22px done, skipped or to-do mark beside ' +
    'the item\'s name. A mark that small sits beside its label on a phone ' +
    'too; stacking it would put a lone circle above every line.',
  'src/app/dashboard/timesheets/page.tsx':
    'A week is seven days. Seven inputs at fifty pixels is not a week ' +
    'anybody can type into, so it is four across on a phone — two rows ' +
    'of a week, which is still a week — and seven where there is room.',
  'src/app/embed/demo/screens.tsx':
    'The home page\'s live frame, read-only. Its four figures sit two ' +
    'across on a phone, as the program page does, and each card on a phone ' +
    'reads label beside value (Supplier / Brightmoor), which is one short ' +
    'line, not two columns of text. Measured at 375: no sideways scroll.',
  'src/app/dashboard/conversations/ask-etyme.tsx':
    'The bill card in Ask Etyme reads label beside value (Hours / 80, ' +
    'Amount / $8,960.00): a short label column sized to its words and the ' +
    'value beside it, one line per fact, the same reading as the demo ' +
    'frame above. Stacking them would double the card on a phone.',
  'src/app/dashboard/access/page.tsx':
    'Users & permissions\' four figures (waiting, with access, needs a ' +
    'decision, never used), one number each, two across at 390, as the ' +
    'program page does (founder, 2026-11-12: one per row pushed the list ' +
    'below the fold). The invitation form above them stacks on a phone.',
  'src/app/dashboard/companies/page.tsx':
    'Companies\' four counts by position (total, customers, suppliers, not ' +
    'classified), one number each, two across at 390 as Users & ' +
    'permissions does; every form and the drawer on the page stack on a phone.',
  'src/app/dashboard/program/page.tsx':
    'Six numbers with one figure each. Two across at 390 is still ' +
    'readable; one across is a page of scrolling before the first list.',
  'src/app/dashboard/program/agreements/page.tsx':
    'Six counts with one figure each, and the term read as label over ' +
    'short value — Payment days / Net 30, Runs to / December 31, 2026. ' +
    'Two across at 390 keeps the whole term in one glance, which is how ' +
    'it is read; one across is eight full-width rows before the ' +
    'signatures, and the counter-signature is the thing somebody came ' +
    'for.',
  'src/app/dashboard/program/budget/page.tsx':
    'Budget, committed, spent, left — four figures that are read as a ' +
    'set, because the fourth is the first three subtracted. Two across ' +
    'keeps all four in one glance on a phone; one across puts the ' +
    'answer below the fold, under the numbers it comes from.',
}

const STAT_ROW = /\bgrid grid-cols-2(?=[^"`]*\b(?:sm|md|lg):grid-cols-\d[^>]*>[^<]{0,200}<Stat\b)/g

describe('The app is opened on a phone, and the layout knows it', () => {

  it('finds real screens to check rather than passing on an empty list', () => {
    expect(FILES.length).toBeGreaterThan(40)
  })

  it('no screen puts columns side by side on a phone by accident', () => {
    const offenders = FILES.flatMap((f) => {
      if (DELIBERATE[f]) return []
      // A row of stat tiles, one figure each, reads two across on a phone
      // (decision 213 round 4: the stats and the main content above the
      // fold). Only a breakpointed grid whose first child is a <Stat> is let through; any other grid
      // without a breakpoint in the same file still fails.
      const hits = gridsWithoutBreakpoint(readFileSync(f, 'utf8').replace(STAT_ROW, 'grid'))
      return hits.length ? [`${f} — ${[...new Set(hits)].join(', ')}`] : []
    })

    expect(
      offenders,
      'These declare columns with no breakpoint, so they are that many ' +
        'columns at 375px. Either stack them by default and split at sm:, ' +
        'or add the file to DELIBERATE with a reason:\n  ' +
        offenders.join('\n  ')
    ).toEqual([])
  })

  it('every deliberate exception carries a reason somebody wrote', () => {
    // An allowlist with no reasons becomes a place to hide a bug.
    for (const [file, why] of Object.entries(DELIBERATE)) {
      expect(why.length, file).toBeGreaterThan(60)
      expect(FILES, `${file} is allowed and does not exist`).toContain(file)
    }
  })

  it('an exception that no longer needs one is caught, so the list cannot rot', () => {
    const pointless = Object.keys(DELIBERATE).filter(
      (f) => gridsWithoutBreakpoint(readFileSync(f, 'utf8')).length === 0
    )
    expect(
      pointless,
      `These are on the allowlist and no longer break the rule — remove them:\n  ${pointless.join('\n  ')}`
    ).toEqual([])
  })

  it('the screen an outsider opens from a phone is covered too', () => {
    // answer/[token] is the one a hiring manager with no account opens
    // from a link in an email, which is the most likely phone of all.
    const outside = 'src/app/answer/[token]/page.tsx'
    expect(FILES).toContain(outside)
    expect(gridsWithoutBreakpoint(readFileSync(outside, 'utf8'))).toEqual([])
  })
})
