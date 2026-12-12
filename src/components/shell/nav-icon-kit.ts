import type { KitIcon } from '@/components/ui/kit-icons'

/**
 * The brand-kit icon a menu link draws (decision 213: the sidebar uses the
 * kit's icon set, never Unicode glyphs). Read from the link's address, so a
 * new link draws a kit icon without a second table; null falls back to the
 * link's own mark.
 */
const BY_ADDRESS: [RegExp, KitIcon][] = [
  [/\/dashboard\/conversations/, 'chat'],
  [/\/dashboard\/(program|my-work)$|^\/dashboard$/, 'home'],
  [/\/dashboard\/(consultants|bench|my-page|people)/, 'user'],
  [/\/dashboard\/(companies|suppliers|vendors|clients)/, 'building'],
  [/\/dashboard\/(jobs|requirements|requisitions)/, 'briefcase'],
  [/\/dashboard\/submissions/, 'requisition'],
  [/\/dashboard\/(contracts|placements|purchase-orders)/, 'contract'],
  [/\/dashboard\/timesheets/, 'timesheet'],
  [/\/dashboard\/expenses/, 'expense'],
  [/\/dashboard\/(ar|invoices|bills)/, 'invoice'],
  [/\/dashboard\/(ap|payables)/, 'payment'],
  [/\/dashboard\/payroll/, 'payment'],
  [/\/dashboard\/(reports|profitability)/, 'report'],
  [/\/dashboard\/(documents|paperwork|compliance)|\/paperwork/, 'compliance'],
  // The worker's own links (r3 defect 15): kit icons, never text glyphs.
  [/\/dashboard\/my-benches/, 'network'],
  [/\/dashboard\/my-data/, 'database'],
  [/\/dashboard\/settings|\/dashboard\/automation/, 'settings'],
  [/\/dashboard\/staff|\/dashboard\/admin/, 'shield'],
]

export function kitIconFor(href: string): KitIcon | null {
  for (const [re, icon] of BY_ADDRESS) if (re.test(href)) return icon
  return null
}
