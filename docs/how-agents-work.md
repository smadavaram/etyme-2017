# How several agents build this without standing on each other

The founder cannot read code and cannot adjudicate a merge conflict.
That single fact decides the whole shape of this.

Parallelism here is bought with a **boundary**, not with coordination.
Five specialists work at the same time because their files do not
overlap, not because they talk to each other often.

---

## The nine

| Agent | Owns | Use it for |
|---|---|---|
| `etyme-money` | Cycles, project order, journal, invoices, payroll, pay models, bench reserves, currency, profitability, AP/AR | Any change to how a figure is calculated, when it is billed, what somebody is paid |
| `etyme-regulatory` | Documents, work authorisation, background checks, classification, tenure, governance, attestations, access | Anything with a legal consequence |
| `etyme-conversation` | Notifications, email, SMS, Teams, invitations, interview scheduling, wording | How something is said, to whom, on which channel, how often |
| `etyme-demand` | Requisitions, approvals, supplier release, submissions, screening, award, the seat | Between a manager needing somebody and a person being chosen |
| `etyme-supply` | Bench, matching, fit, burn, releasing-soon, rolloff, scorecards, resumes | The bench as a business |
| `etyme-market` | Home page, positioning, generated company sites, lead capture, chain distribution | Any public-facing words, and anything forwarding work between companies |
| `etyme-architect` | Schema, database client, auth, company identity, design system, shell | A schema change, a shared component, a decision crossing two domains |
| `etyme-scout` | Nothing — read only | "Does this already exist and who owns it" |
| `etyme-release` | Nothing — read only | Deciding whether it ships |

---

## The boundary is a test, not a page

`src/lib/domains.ts` maps every file to exactly one owner.
`__tests__/invariants/domain-ownership.test.ts` fails when a new file has
no owner, or two domains claim the same path.

A page describing who owns what is wrong within a month. A test is wrong
for exactly one commit.

`mayWrite(agent, path)` answers before an edit rather than after. An
agent that discovers it was out of bounds by breaking somebody else's
tests has already cost more than the check would have.

**Tests are written by every builder** (decided 2026-10-08): `__tests__/` and `__integration__/` are `TEST_FOLDERS` in `domains.ts`, and `mayWrite` allows them to every domain — change the sentences about your own files, and add a new file rather than edit one another domain is working in.

---

## The one queue

`prisma/schema.prisma` belongs to nobody.

Every domain wants a column and they all want it in the same file, and it
is the one artefact where two individually correct changes still produce
a wrong result. So schema changes serialise through `etyme-architect`.

A domain agent that needs a column **says what it needs and why, and
stops**. It does not edit the file.

This is the cost of the parallelism. It is worth paying, and it is the
only such queue.

---

## How one piece of work moves

**0. The matrix.** Find the L3 in `src/lib/matrix.ts`. If there is not
one, the architect adds it before anything else happens — a piece of work
with no process behind it is a piece of work nobody asked for. Read its
L4 tasks; they are acceptance criteria somebody already agreed to.

**1. Scout.** `etyme-scout` answers whether it exists already, who owns
the files, what depends on them, and whether the schema is involved.
Cheap, read-only, and it is the step that stops the same thing being
built twice under two names.

**2. Schema, if any.** `etyme-architect` adds the column, runs format,
validate, generate and the full suite, and says who else is affected.
Nothing else starts until this lands, because everything else compiles
against it.

**3. Spec, as test names.** The domain agent writes five to fifteen
English sentences describing what will be true when it is done, *before
writing code*. If the sentence cannot be written, the requirement is not
yet understood. These are the names the founder reads.

**4. Build.** Pure arithmetic in `src/lib/` with no database in it, then
the route, then the screen. Unit tests on every branch carrying money, a
date, or a legal consequence.

**5. Release.** `etyme-release` runs the type check, the whole suite and
the build, then walks the feature as a person — including the five states
most features ship with one of: loading, empty, error, partial, denied.
It computes one number by hand from the underlying rows, because that is
where money bugs are found. Then it says ship or do not ship, in a
paragraph a non-technical person could read.

**6. Update the matrix.** Status, `implementedBy`, `testedBy` — in the
same change as the code. `__tests__/invariants/matrix.test.ts` fails on a
row claiming BUILT with no files, a named file that does not exist, or a
BUILT row with no tests. A feature built and not recorded breaks the
build on its own commit, which is the cheapest moment it will ever be to
fix.

**`src/lib/matrix.ts` is PLATFORM in `domains.ts`, and a domain agent may
still edit its own rows.** The two rules collided on 2026-09-22 —
`mayWrite` refuses the file, and step 6 above requires the row in the same
commit as the code — and regulatory edited it anyway, said so, and asked
whether that was the wrong call. It was the right one, and the exception is
written down rather than left to each agent's nerve. A domain agent edits
**the rows its own L2 group owns and nothing else in the file**: not another
domain's rows, not the group table, not the shape. The file carries no logic,
rows are namespaced by owner, and two agents editing two rows of a data file
is the cheap case; an OPEN row nobody can act on, or a BUILT feature with no
row, is the expensive one. Commit by explicit path, having checked the file
was clean first, so another agent's in-flight rows are not swept into your
commit. Anything crossing rows — a row moving between groups, a new L2, the
status of somebody else's work — goes to the coordinator as text.

**And that rule protected the wrong agent. Corrected 2026-09-26, hours
after it was written.** Two agents in different domains each edited their
own row on the same afternoon. The one that committed first picked up the
other's uncommitted row and carried it under its own commit message.
Nothing was lost and the file was correct, but the work was misattributed
and neither agent did anything wrong by the rule as written: "check the
file was clean first" stops you inheriting somebody's rows only if you
are the one committing second, and the agent committing *first* has no
reason to look.

So both halves are now stated:

- **Commit your row within the minute you write it.** A row edit held
  back until the end of a long run is a row edit sitting in the path of
  whoever finishes first. It is one string; it does not need to wait for
  your code.
- **Before you commit `src/lib/matrix.ts`, read the diff of that file
  and not just your own memory of it.** If it carries a row that is not
  yours, stop and say so rather than committing it — the other agent is
  still working and the row will land under their own message in a
  minute. `git diff src/lib/matrix.ts` is the whole check.

Regenerating `docs/delivery-matrix.html` has the same hazard, because it
is rebuilt from whatever `MATRIX` currently holds: a regeneration made
while somebody else's row is in the file bakes their work into your
artifact. Regenerate immediately before committing, never earlier.

It is a test because it was a page, and within two agent runs the page
was wrong: accounts receivable still read "not started" after it had been
built and tested. Nobody noticed, because a page cannot notice.

**7. Preview.** A URL the founder clicks. If he cannot click it, it is
not done.

---

## Running several at once

Safe: **different domains, same time.** Money reworking allocations while
supply rewrites the match filter — no shared file, no conflict.

Not safe: **two agents in one domain**, or anything touching the schema
concurrently. That is what the single queue is for.

Before starting a batch, check the boundaries do not overlap. If two
pieces of work want the same domain, they run one after the other. This
is slower and it is still faster than a merge conflict nobody can
adjudicate.

### Two things the boundary does not cover

`src/lib/domains.ts` maps source files. It says nothing about the two
pieces of shared state every agent touches when it verifies, and both
bit repeatedly on 2026-09-17.

**The test database.** `resetDatabase()` drops and creates. The suite
already runs its files one at a time, so a single run is safe; two runs
at once are not, and two at once is the ordinary case here. When they
overlap, one drops the database out from under the other and the victim
fails with `database "etyme_test" is being accessed by other users`, or
`public.Company does not exist`, or a bare data-loss warning — none of
which says "you collided", and all of which read exactly like a
regression in the change under test. That cost six or seven runs and
three false failures in one day, each chased down by hand before being
dismissed.

So **give your run a database of its own** whenever anybody else may be
verifying:

```
ETYME_TEST_DB=etyme_test_<yourname> npx vitest run -c vitest.integration.config.ts
```

The default is `etyme_test` and is unchanged, so CI — which runs alone —
needs to know nothing about this.

**The suite is fast since 2026-09-30.** The world is seeded once per run
into a template database and every file gets a private copy of it
(`freshWorld()`; `resetDatabase()` for an empty schema), four files at a
time, worker n on `<base>_w<n>`. The template is cached across runs under
a hash of the schema, every file the seed reaches and the UTC day. Full
suite: `npm run test:integration`. One file: add its path. Force a
template rebuild: `ETYME_REBUILD_TEMPLATES=1`. Details at the top of
`__integration__/harness.ts`.

**The database server itself.** Postgres dies whenever the container is
paused — every idle stretch long enough to be reclaimed — and does not
come back on its own. On 2026-09-18 it had been down for twenty-two
hours before three agents were launched into it, and each would have
read "connection refused" as a red suite. `resetDatabase()` now checks,
starts it, and refuses with a sentence if it cannot. If you see
`ECONNREFUSED` or `pg_isready` failing, that is the server: start it
(`pg_ctlcluster 16 main start`) and run again. Never diagnose a change
against a database that was not there.

**The build directory.** Two agents running `npm run build` in one tree
clobber `.next`, and the loser gets `ENOENT .next/build-manifest.json`
or a missing `_ssgManifest.js` **after** "Compiled successfully". That
is not your change either. Re-run it when the other finishes; if you
report a red build, say whether anybody else was building.

The rule for both: **a failure you have to interpret is not a signal.**
Before reporting a suite red, check whether the failure names a file you
touched. If it names the harness or the build directory, it is traffic,
not a fault.

---

## Who runs which tests — decided by the founder, 2026-10-06

Builders test their own files. One release pass tests everything.

- **A builder runs only its own tests.** The unit files that import its
  module, and the integration files that walk it, by name. Minutes.
- **A builder never runs the full suite.** Not the unit suite, not
  `npm run test:integration`. On a shared tree a full run tests six
  other agents' half-landed work and the red list is noise.
- **A builder reports its own files green and nothing else.** No red
  lists from builders.
- **One release pass per wave** runs the whole suite once, on a tree
  with nothing uncommitted, and routes each red test to its owner.

Why: on 2026-10-06 seven builders ran the full suite and six ran the
full integration suite. Only the one release pass at the end counted.

---

## A defect closes on a saved check — decided by Pax, 2026-12-06 (→ 172)

| Rule | What it means |
|---|---|
| A defect closes only on a named check | The check would have caught it, and it has joined the release gate. The defect report names it. |
| Checks test behavior | Written from the feature map (`docs/feature-map.md`): what a person sees and does. Never a test that mirrors the code. |
| A verify walk that worked is saved | The first time a walk proves a surface, it becomes a script in `scripts/verify/` or a spec in `__tests__/browser/`. |
| Every direction carries a proof spec | The report gives proof (the check, its result, the page), never a claim. |

After every deploy, run the read-only checks against production
(`.claude/skills/verify-surfaces/SKILL.md`): `npm run verify -- https://www.etyme.com --commit=<sha>`.
They never sign in, write, or create a seat. Regenerate the map with
`npm run feature-map` whenever a page, a menu link or a check changes.

---

## What gets work rejected

**A number nobody can stand behind.** Where the data does not support a
figure, return null and say why. A plausible wrong number is worse than a
blank, because nobody audits good news.

**Silence about a gap.** Reporting a feature as done when a column exists
and nothing writes to it. Adding a column is not building a feature.

**A red test.** No exceptions and no "will fix next commit".

---

## Where the domains map onto the delivery matrix

Each domain answers for named L2 groups, carried in `DOMAINS[].l2` so the
matrix and the code cannot drift apart:

| L1 stream | L2 groups | Owner |
|---|---|---|
| Source to contract | L2.1.1 Demand intake · L2.1.3 Evaluation | `etyme-demand` |
| Source to contract | L2.1.2 Supply response | `etyme-supply` |
| Contract to onboard | L2.2.1 Commercial papering | `etyme-demand` |
| Contract to onboard | L2.2.2 Party onboarding | `etyme-architect` |
| Contract to onboard | L2.2.3 Compliance clearance | `etyme-regulatory` |
| Work to approve | L2.3.1 Capture · L2.3.2 Approval | `etyme-demand`, `etyme-conversation` |
| Approve to invoice | L2.4.1–3 Billing, AR, credit | `etyme-money` |
| Approve to pay | L2.5.1–3 Worker pay, AP, statutory | `etyme-money` |
| Record to report | L2.6.1–2 Ledger, profitability | `etyme-money` |
| Record to report | L2.6.3 Integration | `etyme-architect` |
| Govern and protect | L2.7.1 Workforce risk · L2.7.3 Data and access | `etyme-regulatory` |
| Govern and protect | L2.7.2 Commercial risk | `etyme-supply` |

Distribution between companies — a requirement going down a chain, a
consultant coming back up — belongs to `etyme-market` rather than to
demand or supply. It is neither side's own process; it is the wire
between them, and the rules on it are about what may be said rather than
about who is placed.

L3 is the process with an owner and a service level. L4 is the task an
agent actually picks up. Both are in the delivery matrix, and a change to
either belongs in the same commit as the code that caused it.


## The validation pipeline (decision 173)

Every build: ① walk saved as a string test in `scripts/verify/` · ② unit green · ③ 4–5 named scenarios with failure paths · ④ Forge: full suite + release check on the cut · ⑤ Pax: live validation by doing, twice. Report: `string test saved (name) · unit N/N · scenarios N/N (names) · integration result · deployed version awaiting Pax validation`.
