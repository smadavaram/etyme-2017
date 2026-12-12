import type { SessionState } from '@/components/session-provider'
import type { Hat } from '@/lib/nav-table'
import { kindLabel, kindWord } from '@/lib/parties'
import { holdsNoRole, roleWords } from '@/lib/access-grant'

/**
 * The sidebar's props, read off the session.
 *
 * Two surfaces render the same navigation — the rail on a desktop and
 * the sheet that slides in on a phone — and the moment each worked out
 * the company kind for itself they could disagree, and one of them would
 * show a client the vendor's menu. So the reading is done once, here,
 * and both surfaces take the result.
 */

export type SidebarIdentity = {
  companyKind: SessionState['company'] extends infer C
    ? C extends { kind: infer K } ? K | null : null
    : null
  isConsultant: boolean
  /** Also somebody the work is about — their firm's menu plus "You". */
  worker: boolean
  /** What the seat holds; undefined means the menu is not filtered yet. */
  permissions?: readonly string[] | null
  /** The client whose desk this firm is acting at, if any. */
  seatedAtClient?: string | null
  companyName?: string
  companyLabel?: string
  /**
   * Whose workspace this is when it is not a company's.
   *
   * A consultant with no firm — nobody employs them, nobody lists them
   * — has a company of null, and the rail used to fall back to a
   * hard-coded design placeholder, so Marisol Quintero's own page named
   * a bench vendor in the seeded world she has never met. A fabricated
   * firm printed under somebody's own name is worse than a blank.
   */
  personName?: string
  /** The company is a made-up one, decided on the server (lib/demo-company). */
  demo?: boolean
  /** Where this person's own terms wait on them — "Your terms" under "You". */
  termsHref?: string | null
  /** The region this seat reads, where it sits on a REGION unit. Its menu is that region alone. */
  region?: string | null
  /** The hat this person has on: the firm's, or their own (founder, 2026-11-03). */
  hat?: Hat | null
  /** This person earns commission at this firm: "Your commissions" under Accounting. */
  earnsCommission?: boolean
  /** The plugins this firm has on (record 120). */
  plugins?: string[]
  /** The seat's role, for links refused by role (decision 177). */
  roleName?: string | null
  /**
   * The firm's own home setting (→ 107). Read only at the firm's own book:
   * a seat in a client's program lands where that seat always did.
   */
  homePage?: 'DECISIONS' | null
  pending: boolean
}

export function sidebarPropsFrom(
  session: Pick<SessionState, 'company' | 'contextType' | 'loading' | 'isWorker' | 'permissions'> &
    Partial<Pick<SessionState, 'region'>> &
    // Optional, so a fixture that describes a seat without naming the
    // person still type-checks. Only ever read where there is no
    // company to name.
    // Optional too: a fixture describing a seat need not know about a
    // program office's desk, and almost nobody holds one.
    Partial<Pick<SessionState, 'person' | 'seat' | 'isDemo' | 'termsHref' | 'hat' | 'roleName' | 'earnsCommission' | 'superadmin'>>
): SidebarIdentity {
  // While the session loads, the frame without nav items — rather than
  // flashing the wrong company's navigation.
  if (session.loading) {
    return { companyKind: 'VENDOR', isConsultant: false, worker: false, seatedAtClient: null, pending: true }
  }

  // Null, not a default. A person with no company is a consultant, and
  // guessing "vendor" for them showed the third side of this marketplace
  // somebody else's navigation.
  const kind = session.company?.kind ?? null
  // Somebody on a bench belongs to a vendor without being of it.
  const isConsultant = session.contextType === 'CONSULTANT'

  return {
    companyKind: kind,
    isConsultant,
    // A seat's type says who employs them; it does not say whether the
    // work is about them. Karthik Menon's only context is EMPLOYEE at a
    // systems integrator and he is the person on the placement, so this
    // is read off the work (`ownPage`) and never off contextType.
    //
    // Never both at once: somebody whose seat already IS the consultant
    // seat reads CONSULTANT_NAV, which carries these pages already.
    worker: !isConsultant && session.isWorker,
    // The label stays the firm's. He is Tellisford staff with a real
    // seat, and calling him a consultant would be the mirror image of
    // the bug this fixes.
    companyName: session.company?.name,
    // "Demo" in front of a made-up company's name, never a person's.
    demo: Boolean(session.isDemo && session.company),
    // The client this firm is acting at, if a client granted it a desk.
    // The menu follows the book: a program office at somebody else's
    // desk reads that client's sections, under that client's own role.
    seatedAtClient: session.seat?.clientName ?? null,
    // Theirs, for the case where there is no firm to name.
    personName: session.person?.name,
    // Whose desk, said plainly, where it is not this firm's own. "MSP ·
    // Managed program" over a client's workforce named the reader and
    // not the book; a seated office reads the client's name and the
    // desk it was granted, which is what the money pages already say in
    // their banner.
    companyLabel: session.seat
      ? `At ${session.seat.clientName}${holdsNoRole(session.seat.roleName) ? '' : ` · ${roleWords(session.seat.roleName)}`}`
      // A staff address with no firm seat is Etyme's own staff, never a
      // consultant (decision 213: the footer read "Walk Staff · Consultant").
      : !session.company && session.superadmin ? 'Superadmin'
      : isConsultant ? 'Consultant' : footerRole(kind, session.roleName),
    // A seat is exactly the desk the client granted: the client's own
    // role's permissions, never the office's. Read through `deskOf`, so
    // the + button and ⌘K cannot read it another way.
    permissions: deskOf(session).permissions,
    // Their own terms, while a placement of theirs waits on them.
    termsHref: session.termsHref ?? null,
    region: session.region ?? null,
    hat: session.hat ?? null,
    earnsCommission: Boolean(session.earnsCommission),
    plugins: session.company?.pluginsOn ?? [],
    roleName: session.roleName ?? null,
    // A seat that reads one region keeps its own home: the queue reads every region.
    homePage: session.seat || session.region ? null : session.company?.homePage ?? null,
    pending: false,
  }
}

/**
 * The desk this person is acting at, as the three doors into a page see it.
 *
 * The sidebar, the + button and ⌘K are three doors into the same pages,
 * and CLAUDE.md is plain that they are filtered from one answer: a menu
 * entry the route will refuse is a menu entry that lies. The sidebar read
 * the seat; the header read the session's own company, so Kestrel MSP,
 * seated at Talvern Medical's compliance desk, was offered Kestrel's own
 * "Add consultant" and "New contract" over Talvern's book, and Talvern's
 * routes refused both. Found by an outside review of the live demo,
 * 2026-10-05.
 *
 * So the answer is here, once:
 *  - `menuKind` is the kind whose menu is drawn — a seated office reads
 *    the client's, because it is reading the client's book;
 *  - `permissions` are the seat's where there is a seat — the client's own
 *    role — and the person's own everywhere else.
 *
 * A page that gates a button on a permission reads it from here too, for
 * the same reason (`requisitions/page.tsx`'s "Raise one" is the first).
 */
export interface Desk {
  /** The firm's own kind, whatever desk it sits at. */
  companyKind: SidebarIdentity['companyKind']
  /** The kind whose menu this desk reads: the client's, at a client's desk. */
  menuKind: SidebarIdentity['companyKind']
  isConsultant: boolean
  /** Also somebody the work is about. */
  worker: boolean
  /** Somebody the work is about with a live line to file a week on. */
  filesAWeek: boolean
  permissions: readonly string[]
  seatedAtClient: string | null
  /** The region this seat reads, or null (lib/region-scope). */
  region: string | null
  /** The hat this person has on, or null where the default is read (`hatOf`). */
  hat: Hat | null
  /**
   * The role this desk is held under, as the header says it: the client's
   * own role where a client granted the office a seat — the role whose
   * permissions it acts with — and the person's own everywhere else. The
   * header read the office's own role name beside the client's name, so
   * a Program Manager at Maren MSP seated as Northbend's AP clerk read
   * "Program Manager at Northbend Athletic" over the AP desk's menu.
   */
  roleName: string | null
  /** The firm's own home setting (→ 107); null at a client's seat. */
  homePage: 'DECISIONS' | null
}

export function deskOf(
  session: Pick<SessionState, 'company' | 'contextType' | 'isWorker' | 'permissions'> &
    Partial<Pick<SessionState, 'seat' | 'filesAWeek' | 'roleName' | 'region' | 'hat'>>
): Desk {
  const companyKind = session.company?.kind ?? null
  const isConsultant = session.contextType === 'CONSULTANT'
  const seat = session.seat ?? null
  return {
    companyKind,
    menuKind: seat && !isConsultant && companyKind ? 'CLIENT' : companyKind,
    isConsultant,
    worker: !isConsultant && session.isWorker,
    filesAWeek: !isConsultant && session.isWorker && session.filesAWeek === true,
    permissions: seat ? seat.permissions : session.permissions,
    seatedAtClient: seat?.clientName ?? null,
    region: session.region ?? null,
    hat: session.hat ?? null,
    roleName: seat ? seat.roleName : (session.roleName ?? null),
    // A seat that reads one region keeps its own home: the queue reads every region.
    homePage: seat || session.region ? null : session.company?.homePage ?? null,
  }
}

/**
 * The line under the company's name at the foot of the menu: the kind of
 * firm, then the role this person actually holds there, or "No role yet"
 * where the seat holds none or holds only the Member role a sign-up is
 * seated in: the words Users & permissions says of the same person
 * (`NO_ROLE_LABEL`, fix list 2026-11-15, where one person read "Member"
 * here and "No role yet" there). Never the kind's own tagline, which read as
 * a role: "Integrator · Delivery" for Karthik Menon at Tellisford, who
 * holds no delivery role (walk 4, A3). A role the seat does not hold is
 * never named.
 */
export function footerRole(kind: SidebarIdentity['companyKind'] | undefined, roleName: string | null | undefined): string {
  if (!kind) return kindLabel(kind)
  return `${kindWord(kind)} · ${roleWords(roleName)}`
}

/**
 * The seat in the header's crumb ("Northwind Staffing / Recruiter") and
 * under the name in the phone's account footer: the role this person
 * holds, read by the rule the menu's foot reads, so a seat holding the
 * Member role, or none, at a firm reads "No role yet" in all three places
 * (batch four walk, 2026-11-15: the crumb read "Member" while the foot
 * read "No role yet"). A consultant reads "Consultant". At a client's
 * seat it is the client's role and the client's name, or "At" the client
 * where the seat holds no role there. Null where there is nothing to say:
 * no firm and no role. Pure.
 */
export function seatCrumb(d: { isConsultant: boolean; hasCompany: boolean; roleName: string | null | undefined; seatedAtClient: string | null | undefined }): string | null {
  if (d.isConsultant) return 'Consultant'
  if (d.seatedAtClient) return holdsNoRole(d.roleName) ? `At ${d.seatedAtClient}` : `${roleWords(d.roleName)} at ${d.seatedAtClient}`
  if (!d.hasCompany && holdsNoRole(d.roleName)) return null
  return roleWords(d.roleName)
}
