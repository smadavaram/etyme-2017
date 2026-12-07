# Completion timeline, checked against what is left (for Pax)

2026-12-07 · Built from a check of decisions 104, 105, 107 and STATE.md
against the code, tests and commits (13 readers, one completeness critic).
Effort figures are the readers' estimates in weekends, not measurements.

## 1. What is left

| Status | Items |
|---|---:|
| Retested in production | **0** |
| Built, not retested | 16 |
| Partly built | 17 |
| Not started | 18 |
| Waiting on Sharath or the tester | 10 |
| **All 61 items** | |

| Area (source) | Open work, in weekends |
|---|---:|
| Money integrity (104 batch 1): whole cents, void and credit note releasing lines, stored pay periods, ledger row per money event, over-bill second approver, one pay-card rule | 8.5 |
| Hiring chain (104 batch 2): availability/tier/consent, Offer record, insurance gate, bill across parties, date warning | 5 |
| Identity, companies, mail (104 batch 3): one person many addresses, company fields, companies import, mail outbox | 6.5 |
| Screens (104): approvals, payment run maker/checker, tenure display, demo seats | 5 |
| START HERE leftovers: sensitive-number reveal window, two lists owed | 2 |
| Pack batches 2–5 (105): census import, money loop, candidate tracker, queue seeds | 3.5 |
| Tapin: colors, monthly pay in arrears, timesheet on import, walk defects | 4.5 |
| Ask Etyme at 90% (needs the model key) | 4 |
| **Total of these areas** | **about 39** |

The readers' raw sum over every partly built and not started row is 55
weekends; it double-counts the finish-gate rows ("retest Layers 4 and 5",
"five firms live"), which overlap the areas above. 39 is the better figure.

## 2. The finding that changes the plan

**Nothing on the completion list has passed a production retest.** 16 items
are built and waiting only for the tester. Under "the app is completed before
anything new is built", the branch's new work (pricing and billing 175–177,
template rebuild 179, LearnAI stitch, Layer 9, Trainings, Websites) sits
behind this list. The earlier timeline put new work first; it was wrong.

## 3. Proposed order (Pax to rule)

| Weekend | Deploy | Why first |
|---|---|---|
| Dec 12–13 | **No build.** The tester retests the 16 built items in Tapin production | Free: clears a third of the list with no code |
| Dec 19–20 | Money integrity, part 1: whole cents audit, void + credit note releasing lines | Trust flow; before the first pay period |
| Dec 26–27 | **Freeze:** first pay period starts Dec 27. Only payroll fixes | Tapin's first payroll comes first |
| Jan 2–3 | Money integrity, part 2: ledger row per money event, over-bill second approver | Trust flow |
| Jan 9–10 | Stored pay periods; one pay-card rule | Trust flow |
| Jan 16–17 | Payment run maker/checker; approvals screen | Money screens |
| Jan 23–24 | Hiring chain: insurance gate, Offer record, date warning | Papers trust flow |
| Jan 30–31 | Sensitive-number reveal window; mail outbox with retries | Security |
| Feb 6–7 | Identity: one person, many addresses | Security |
| Feb 13–14 | Companies: profile fields, import; Tapin colors | First-week blockers |

After Feb 14, the rest of the list (about 15 weekends: pack batches, Ask at
90%, remaining Tapin items) runs before or alongside the new work, as Pax
rules. **Pricing and billing** is the one new item that could earn an
exception: it is built and Etyme cannot charge without it.

## 4. Waiting on Sharath or the tester (no build can clear these)

Model key, Microsoft and LinkedIn secrets, mail delegation · sending-domain
check and the second firm's 21 invitations · the tester's list of overclaiming
screens · the Vision UI file (does the queue replace the signed-in home?) ·
work before Dec 27 · the analytics cookie line · monthly-pay defaults · a long
week at a changed base: hold the whole week or only the premium · the
105 rulings on entities, mail, pay hold, metering, order · may an agent send
outreach or a final notice.

## 5. STATE.md lines found stale (to fix)

Offer record ("None exists", line 264) · decision queue home still BLOCKED
(154–155, 363) · agent spec "NOT STARTED" contradicts line 543 · entity types
"NOT STARTED" though a column and setup step exist. Weekday live-defect fixes
since Nov 16 were not logged as NOT RELEASED (STATE line 682); needs a check.
