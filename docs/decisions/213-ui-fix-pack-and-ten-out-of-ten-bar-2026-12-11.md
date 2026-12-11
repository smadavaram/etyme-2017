# 213. UI fix pack and the 10/10 bar (Sharath approved, via Pax, 2026-12-11 ~15:32 MT)

1. **Visual cues:** status shown with icons, badges and color; the home Ask and Proof sections lead with badges, not paragraphs; /pricing is tier cards with badges; one accent color, for the primary buy button only.
2. **One free story, word for word:** "Free for 60 days. No card, no contract." The hero pill replaces "Free for the first five firms"; Terms section 9 matches the $49 / $99 / $199 tiers and the 60 free days; the stale "launch by March 31, 2026" box goes. /pricing reads as one offer: a per-customer line buried in a paragraph is stated cleanly or removed. Locked prices do not change.
3. **Sign-in:** /login never paints an empty card; it offers what Terms section 3 promises (Microsoft, Google, email link) or the Terms are corrected to match; a way back to the public site; the sign-in button renders cleanly.
4. **Polish:** no surviving "Enterprise" (hero eyebrow, pricing intro); no phone-width truncation of demo supplier names; no on-page nav overflow; no glued middle dots; "Demo — not a customer" once per section, not four times.
5. **Every link resolves:** header is wordmark, Pricing, About, Learn AI, Sign in, and a Start free button on every page; footer one flat list, each link real ("Clients" gets a page or leaves); a way back to the public site from /login and the app shell; a public profile reachable from the bench where she made it public; refund and cancellation terms linked from pricing and the footer; tenant doors carry "Powered by Etyme" with a link to etyme.com.
6. **Conversion path:** one ask, the same words at the hero, mid-page and bottom; landing, proof, one short form, a confirmed next step, no dead ends; trust beside the ask (demo figures labeled Demo, security facts, FAQ); the hire-to-pay proof video at the top of the Proof section and a "Watch the 3-minute walk" intro on /demo, lazy-loaded, never in the hero; pricing cards carry the same ask.
7. **The bar:** the re-audit scores 10/10 on UI, UX, conversion, visual cues, contrast and trust; anything below comes back with a named defect and a fix, until it passes or needs Sharath (money, signing, people).

Validation: a desktop 1440 and phone 390 pair per changed screen, walks by doing, Pax's live re-audit. No deploy before that. The builder never marks UI done.

## Addition: the header (owner-reported live, via Pax, 2026-12-11)
1. One public header (wordmark, Learn AI, Pricing, About, Sign in, Start free) on every public page: /, /pricing, /about, /terms, /privacy, /login, /demo and the rest.
2. Exactly one header on the home page (it renders twice today).
3. Sticky: it stays at the top while the reader scrolls, site-wide; a page it breaks is reported.
Proof: desktop 1440 and phone 390 pairs of the home page and two inner pages, one header each, still visible after a scroll.

## Refinement of the header addition (Pax's live check, 2026-12-11; replaces items 1 and 2 above)
1. The defect is that the public header scrolls away; make it stay at the top on every public page. The in-app top bar already stays; leave it.
2. No page was missing its header and none had two. The "On this page" strip under the hero reads as a second bar: restyle it so it reads as section navigation. Headers that are present and single are not rebuilt.
3. Signed in, the public header shows the account menu (initials) linking to the dashboard instead of "Sign in" and "Start free".
Proof: pairs of the public header after a scroll, and of the signed-in home page header.

## Second refinement (owner's photo of etyme.com/learnai, via Pax, 2026-12-11)
Inner pages carry a stripped header (wordmark, Learn AI, Sign in); the home page carries the full one (Who it is for, Ask Etyme, Price, Learn AI, Sign in, Start free). That split is the "missing header". One header, the full nav, identical on every public page (/learnai, /about, /pricing, /terms, /privacy, /demo and the rest); no stripped variant. Lead's reading: the home page's section links open the same sections from any page (for example /#price), and the header also carries Pricing and About per item 5. Proof: pairs of /learnai and /about beside the home page.

## Addition: the workspace switcher (owner-reported live, via Pax, 2026-12-11)
Decision 161's switcher is in production (commits dc236b836 and 3586c2c26, live before today and in 1ca3896): it is the list of seats inside the account menu (src/components/shell/hat-list.tsx), so it is buried, not missing. The sidebar footer ("Tapin · Supplier · Owner") is static text. Fix: the sidebar footer becomes the switcher (current workspace with its logo, a chevron, the other workspaces one click away, Superadmin listed for a staff address), the account menu keeps the same list, and a switch never asks for sign-in again. Proof: pairs switching Tapin, to the second tenant, and back, and the Superadmin entry visible.

## Correction to the switcher addition (Pax's live test as the owner, 2026-12-11)
The switcher does not render anywhere: the account menu holds only Set a password, Second check, Settings, Users & permissions, Sign out; the footer label does nothing; search finds no switch page; /choose redirects through /setup into Tapin. So the code from 161 exists but never draws for him. This is a build item, not a surfacing fix:
- Find why: which seats the session carries for his sign-in, whether his second-tenant seat and the staff list (ETYME_STAFF_EMAILS) are tied to the address he signs in with, and why /choose skips the chooser.
- Build: the switcher in the sidebar footer and the account menu, listing every seat his identity holds and Superadmin for a staff address, switching without a new sign-in; /choose shows the chooser when there is more than one place to go.
- A test that a person with two seats and a staff address sees three entries, and a walk that switches and does one real act in each.
The Superadmin surface being unreachable also blocks the platform-keys step of the deploy chain.

## Addition: the bench page (owner-reported live, via Pax, 2026-12-11)
On /dashboard/bench the "Invited, not answered" list (47 people, each with Resend and Copy link) and the letter block sit above the bench table, so the table starts below the fold. Owner: give it a tab or an icon instead.
1. The invited list leaves the page flow.
2. It is reached by a tab on the page ("Invited · waiting (47)") and by a bell with a count in the top bar that opens the one Activity surface (decision 159; the Notifications page stays deleted).
3. The bench table sits directly under the heading, stats and filter row.
Proof: pairs of the bench page with the table above the fold, and the tab and bell with their counts.

## Pack-wide: the clarity pass (owner via Pax, 2026-12-11: "Same problem across app — clarity not given importance.")
On every main surface (Today, Candidates, Companies, Jobs, Submissions, Contracts, Timesheets, Expenses, Receivables, Payables, Bench):
1. A one-line heading, the count and the primary action at the top.
2. The page's main table or list is the main content, above the fold.
3. No prose above a table; status as badges and icons, never sentences.
4. Notices never sit inline above content; they live behind the bell or a tab, on the one Activity surface.
5. Secondary blocks (letters, composers, explanations) go below the main content or behind their own tab.
Clarity over transparency: an internal state is never user copy. Proof: a pair per surface with the main content above the fold. A surface that needs an exception is reported, never silently kept.

## Addition: the contracts structure (owner's question, Pax's ruling, 2026-12-11)
Purchase and sales orders no longer sit as peers of contracts on one "Your orders" list. The MSA/SO/PO model of decisions 188 and 210:
1. A sell contract is the parent; it opens to its sales orders (bill rates and bill plan live on the SO).
2. A buy contract is the parent; it opens to its purchase orders (pay rates and terms live on the PO).
3. Every order shows its parent contract. A rate or terms change makes the new order under the same contract and shows the old one closed: the lineage is on the contract page.
4. One "All orders" list across contracts stays, as a secondary filtered view for billing and payment runs.
5. The orders pages follow the clarity pass: the "Two kinds on one list" paragraph goes; a one-line heading, count and action.
Proof: pairs of a sell contract with its SOs, a buy contract with its POs, and All orders.

## Pack-wide: remove the explainer prose (owner via Pax, 2026-12-11: "The whole app is with text and paragraph junk — remove ai slop and provide data or analysis.")
Part of the clarity pass, on every page of the app and the public site. Example: Timesheets opens with two near-identical paragraphs on how timesheets work, above the data.
1. Delete paragraphs that explain how a feature works: that is documentation (docs/guides), not product.
2. At most one one-line subheading per page.
3. The space becomes data or analysis from the tenant's own record (counts, amounts, who is waiting and on what, what is flagged and why, gaps, trends), or nothing, so the table starts.
4. Every figure is computed from the real record; never an invented number or filler.
5. An empty state is one line.
The clarity package reports the full list of pages cleaned, with before and after pairs where practical.

## Correction to the prose removal (owner via Pax, 2026-12-11)
Explanations are moved, not deleted: each heading or section that had explainer text carries one small "?" icon, and clicking it opens that explanation in a popover or panel. The page surface shows data only. One shared component for the icon and popover (keyboard reachable, labeled for screen readers); every other line of the prose-removal section stands.

## Addition: Ask Etyme's voice (owner via Pax, 2026-12-11: "be short crisp and direct yet kind. Less text, less ai slop.")
1. The Ask Etyme page: the truncated header blurb goes behind the "?" or to one short line; the stray fragment "this deployment." goes; empty states are one kind line ("Nothing needs you today." is the standard).
2. The agent's replies, everywhere: the answer or the data first; no preamble, no explaining how it works, no filler; a list when it is a list; short, crisp, direct, kind. Set once in the agent's system copy, never edited answer by answer.
Proof: a pair of the cleaned page and one sample answer thread in the new style.

## Governing principle for Ask Etyme (owner via Pax, 2026-12-11: "Agent should solve the user's problem — not what you and I think are their problems.")
In the agent's system copy: it works on the problem the person states, their question and their job, and never substitutes Etyme's model of what their problem should be. Pinned and suggested questions and the decision queue serve the person's asks and never reframe them. When an ask is genuinely unclear, it asks one short question; it never guesses a different problem and solves that. A test reads the system copy for this rule beside the voice rule.
