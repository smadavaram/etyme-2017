# 157 — Tenant pages become job board, bench and feed (Sharath, Dec 4; relayed by Pax, Dec 5)

## Ruled

Every tenant page (Tapin and the second live tenant first) becomes three living surfaces,
generated from the tenant's record only. Nothing is hand-typed or invented.
It is built once, as the tenant-door capability, and generated for any
tenant from its record.

1. **Job board.** The firm's open jobs: title, skills, location, type. A job
   appears only when the firm has marked it public on the record; no public
   flag, no listing, and no invented jobs. Apply or Submit writes straight to
   the record as an application or a submission.
2. **Bench.** Available consultants as skills-first cards: role, skills,
   location, availability. A name or photo appears only with that person's
   consent on the record. "Ask about this consultant" writes an enquiry on
   that bench record.
3. **Feed.** A stream from ledger events, newest first: job posted, bench
   added, placement made, course completed. Real events only; every item
   traces to a ledger entry; counts come from the record and say what they
   count.

## Standing rules

- Consent first for bench identity, the firm's public flag for jobs, and
  every default private.
- No internal-state copy anywhere ("not live yet", "coming soon"). An empty
  board says plainly what it is and what the visitor can do: Ask the firm,
  Join the bench.
- The conversion actions stay: Ask the firm, Join the bench, Apply. One
  filled primary per section, phone first.
- It builds on the storefront templates of record 79 (Ask, Feed, Board) and
  record 94; it replaces none of their consent rules.

## Acceptance

Pax's Reliability Test against rendered pages, before any deploy:
- a public-flagged job appears and an unflagged one does not;
- a bench card without consent shows no name or photo;
- every feed item traces to a real ledger event;
- Apply and Join-the-bench submissions land on the record;
- empty states carry no internal-state language (banned-string scan clean).

## Sequence

Queued after the decision 137 correction (training in the tenant's own
space). The build starts only once the outstanding claimed builds are
verifiably on GitHub and Reliability Test items 2 to 5 are answered. Branch
work only; no deploy without Pax's word.

## Amendment (Sharath, 2026-12-05, relayed by Pax): the board is an inventory engine first

- **Its job is candidate intake.** Postings attract candidates; Apply or
  Submit writes the candidate to the firm's record; the bench that results
  is the sellable inventory, marketed into real client jobs.
- **Pipeline roles.** A firm may post evergreen roles by skill family (for
  example an SAP FICO consultant), framed honestly on the page as
  talent-pool roles: the firm is building a pool for future work, not
  filling a named opening. The board is stocked from day one this way.
- **A job that names a specific client posts only when that client's
  requirement is real on the record.** No client name is ever invented or
  implied by a pipeline role.
- **Consent, unchanged (record 151):** a candidate joins the record by their
  own apply or opt-in; no placement without the person's own yes; an
  unanswered invitation never counts as a placement.
- **The bench is the catalogue** the sales side sells from: skills-first
  cards, a name or photo only with consent on the record.
- **The feed keeps the board visibly active** with real events: new
  postings, new bench arrivals, assignments.

**Acceptance, added:** live, a posting can be created, a candidate applies
and lands on the record, and the bench count on the board equals the
record.

**Who writes pipeline roles (Pax, 2026-12-05):** each firm's owner writes
them in the dashboard. Etyme may draft a role from a skill family, and
nothing shows publicly until the owner says yes. Nothing on a tenant page is
hand-typed by Etyme or invented.

## Deploy authorised, with Amendments 2 and 3 (Sharath, "Go", 2026-12-05, relayed by Pax)

- **Amendment 2:** the bench and the pipeline go live together from day one.
- **Amendment 3 (13:51 MT):** postings and the bench are organized by each
  firm's specialization areas: its proven strength on the record, not
  generic demand. Tapin's proven strength is SAP (FICO/CO, RAR, BRIM, Group
  Reporting). The second live tenant's areas are named from its own record.
- **Scope:** record 157 alone, cut from live (production 2ce8070), with its
  follow-ups (bench name and photo consent; the two feed fixes). Nothing
  from 155, the conversion build, course reviews or 158 rides.
- **What a deploy can and cannot carry:** the deploy carries the capability
  (the board, the bench, the feed, and grouping by specialization). The
  inventory itself is records on the live tenant: pipeline roles that the
  firm's Owner drafts and approves (the owner-writes ruling), and bench
  people on the firm's bench by their own yes. No deploy and no agent writes
  either into production.

On the record 158 cut (b8e1180b4): Pax accepts pieces 2, 3 and 4; piece 1
(the first-100 cap) and the 158 deploy word wait until the 157 deploy is
done.

## Correction to Amendment 3 (Sharath, 2026-12-05, relayed by Pax 2026-12-06)

SAP is not Tapin's. Tapin's lanes, read from its own record, are: Data
Engineering; BI & Analytics (Tableau-led); AI Data Readiness; and
Trainee-to-bench. SAP (FICO/CO, RAR, BRIM, Group Reporting) belongs to the
second live tenant only and is never shown, grouped or used as an example
under Tapin's name. The line above saying "Tapin's proven strength is SAP"
is withdrawn.
