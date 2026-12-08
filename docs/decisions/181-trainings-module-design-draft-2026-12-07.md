# 181 · The Trainings module: design held as a draft, eight conflicts open

2026-12-07 · Design by Sharath and Pax (main chat). Forge's review recorded at Sharath's word.
**Status: RULED 2026-12-07** (see the end).

## The design, in one line per part

| § | Part | Summary |
|---|---|---|
| 1 | Module | Plugin, off by default, the Owner turns it on; on the tenant's own door; writes to the one ledger; off hides, never deletes |
| 2 | Flow | Activate → get courses → build path → assign → learn → prove → complete → settle |
| 3 | Publishing | Draft → rules → door → money → checks (walked as a learner) → publish → version; the certificate pins its version |
| 4 | Scope | Per course: own door only · named domains · whole directory; tightening never revokes a completion |
| 5 | Money | Free or priced by the trainer; AI cost is the trainer's, with a per-course budget |
| 6 | Superadmin | A console above all tenants: curate, hide for policy, platform numbers; never edits a tenant's content |
| 7 | Model | A course carries scope, allowlist, price terms, AI budget; enrollment lives on the person's ledger |
| 8 | Skills | Nine: Extract, Draft course, Try-its, Project + rubric, Path, Tutor, Grade, List, Improve |
| 9 | Blind spots | The proof is the asset; a certificate is a signature; the record is the lock |
| 10 | Core link | The core notifies and never embeds; deep links into the module |
| 11 | Edges | Certificates stay with the person; plugin off hides only |

## Agreed as written

Plugin off by default, records never deleted (§1) · scope per course (§4) ·
the certificate pins its version (§3.7) · certificates stay with the person (§11) ·
nine skills, no more (§8) · "the proof is the asset" (§9.1) as the reason to build.

## Open: eight conflicts with the record

| # | Design | Record | Recommendation | Rules |
|---|---|---|---|---|
| 1 | §2.5 Sign-in required to learn | 168: free courses open to all; sign-in saves progress (proven twice by the learner-flow walk) | Keep 168: lessons open signed out; projects and certificates need sign-in | Pax |
| 2 | §5 Trainer sets a price | 133: never priced; 180: creators last, free only | Free only at launch; priced courses later as their own decision | Sharath |
| 3 | §6 Console shows trainer earnings | 138: staff screens are metadata only | Console shows counts; earnings only on the trainer's own view | Pax |
| 4 | §10 The name "Trainings", a core menu icon | A client's view never says "training"; the menu table places Training under Candidates (tested) | Keep the menu table; "Trainings" on the module's own door only; a client reads "certification" | Pax |
| 5 | §10 Events in the decision queue | The count is decisions owed (Yes / Not now) | Only "project awaiting confirmation" and "budget dry" are cards; the rest go to the activity log | Pax |
| 6 | §2.6 The firm's own agent grades | 180 #5: Etyme staff confirm for now | Agent drafts, a person confirms: Etyme staff for Etyme's courses, the publisher's named mentor for its own | Pax |
| 7 | §5 Sales settle to the trainer | Etyme never moves money; payouts held on the client-fee (a)/(b) answer; the payment-provider link is not built | No paid sales until those land | Sharath |
| 8 | §5 Platform takes its flow share | 175 sets flow for staffing money only | No course rate until Sharath sets one | Sharath |

## Recommended fixes (adopt with the rulings)

| Gap | Fix |
|---|---|
| Trainer-paid AI sends company B's learner text to trainer A's model or keys | The trainer pays the bill; every call runs under the learner's own company's data lane. Cost moves, data never does |
| "Improve" shows a trainer other firms' learners' answers | Counts per lesson only, never a learner's own text |
| A certificate as Etyme's signature on strangers' rubrics | "Issued by [publisher] · Recorded on Etyme"; only Etyme's own courses read "Issued by Etyme" (180 #1) |
| Publishing assumes lessons in the database; they live in code | Move lessons into the database first; it is the largest piece of the build |

## Build order, once ruled

1 Lessons into the database · 2 publish + version + scope · 3 assign to both records ·
4 grade with a person's confirm · 5 certificate with its issuer · 6 the console ·
7 money last, after rulings 2, 7 and 8.

## Resolved — Sharath, 2026-12-07

Sharath: "Resolve conflicts with security as the first criteria and user
benefit as the second." Each conflict below is closed by that test: the safer
answer wins; where both are safe, the answer that serves the user wins.

| # | Conflict | Resolution | Criterion |
|---|---|---|---|
| 1 | Sign-in to learn | Lessons open signed out; projects, grades and certificates need sign-in | Security holds (nothing personal kept signed out); benefit: no wall at the door |
| 2 | Trainer prices | Free only at launch; priced courses later as their own decision | Security: no money path built before settlement is safe |
| 3 | Console earnings | Console shows counts only; earnings on the trainer's own view | Security: staff screens stay metadata only (138) |
| 4 | The name | "Trainings" on the module's door; a client reads "certification"; menu table unchanged | Benefit: each reader sees their own word |
| 5 | Queue events | Cards only for "project waiting for your OK" and "AI budget ran out"; the rest in the activity log | Benefit: the count stays decisions owed |
| 6 | Who grades | The AI drafts; a named person confirms: Etyme staff for Etyme's courses, the publisher's named mentor for its own | Security: no certificate without a person |
| 7 | Settlement to trainers | No paid sales until payouts are safe (payment-provider link built, client-fee answer given) | Security: Etyme never moves money unsafely |
| 8 | Etyme's share of sales | No rate until Sharath sets one; no agent invents it | Security of the price rule |

Fixes adopted: AI calls run under the learner's own company's data lane (the
trainer pays only the bill) · "Improve" shows counts, never a learner's words ·
certificates read "Issued by [publisher] · Recorded on Etyme" · lessons move
into the database first. **Status: ruled; build waits on the order of work.**

## Amendment — Pax's verification pack, 2026-12-07

Sharath's rulings Pax relayed, checked against this record. Added where missing.

| # | Ruling | Was in 181? | Now |
|---|---|---|---|
| 1 | **The trainer pays the AI** ("it's his magnet", 05:55): learner Q&A, grading and agent use on a course draw on the publishing trainer's AI package, never the learner's or the learner's company's. Each course has a per-course AI budget set by the trainer; when it runs dry, a trainer setting picks pause enrollment or pause agent help; **default: pause agent help, enrollment stays open.** For LearnAI, Etyme is the trainer and pays | Partly (trainer's cost, a budget) | Added in full. The data rule stands with it: the call runs under the learner's own company's data lane; only the bill moves |
| 2 | **The spec of record governs**: Pax's workspace file `goals/100-customers-for-etyme/files/trainings-module-design-2026-12-07.md`. Where it conflicts with earlier training directions, the spec wins. Priced-course mechanics stay design only; **course price surfaces OFF through about February 2027** (the product-market-fit window) | No | Added. The file is not in this repository; this record summarizes it |
| 3 | **"Trainings" everywhere** (nav, door, notifications); a rename of the live /learn route is its own Validation Pipeline decision, never silent. **The core notifies, never embeds**: assignment, graded project, awaiting confirmation, certificate, enrollment or sale, AI budget dry surface on the decision queue, deep-linked through the central ledger | Conflicts with rulings 4 and 5 above | Recorded; **open conflict below** |

### Open conflicts (not rebuilt; for Sharath)

| Ruled earlier today (06:01, spec) | Ruled later today (security first, benefit second) | Recommendation |
|---|---|---|
| "Trainings" everywhere, including the core nav | 4: "Trainings" on the module's door; a client reads "certification"; menu table unchanged | Use "Trainings" in nav and notifications for firms and learners; a **client's** view keeps "certification" (standing rule). One word per reader |
| Every training event on the decision queue | 5: only "awaiting your OK" and "AI budget dry" are cards; the rest in the activity log | All six events **notify**, deep-linked; only the two that need a yes count in the Ask Etyme number. Nothing is lost; the count stays honest |
| §2.5 sign-in required to learn (spec) | 1: lessons open signed out | Keep lessons open signed out (168, proven twice); the spec's own reason, tracking and certificates, is fully met by sign-in at the project |

## Amendment — the three open conflicts closed (Pax, 2026-12-07)

Pax accepted Forge's recommendations. The later security-first rulings govern
where they conflict with the 06:01 spec.

| # | Topic | Ruled |
|---|---|---|
| 1 | Name | "Trainings" in the menu and notifications for firms and learners; the module's own site is "Trainings"; a client's view keeps "certification" |
| 2 | Decision queue | All six training events notify and deep-link to the item; only "project waiting for your OK" and "AI budget ran out" become cards and count |
| 3 | Sign-in | Lessons open signed out; sign-in required at the project step and for completions and certificates on the record |

The live /learn route is not renamed here; a rename is its own Validation
Pipeline decision.
