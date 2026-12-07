# 168. LearnAI as a complete course: Sharath's answers — 2026-12-06

Answers to the gap map's open questions (docs/learnai/gap-map-2026-12-06.md).

| Question | Answer |
|---|---|
| What LearnAI is | A free course from Etyme. Every tenant (subdomain) can assign it to its workers and teams. |
| Who grades projects | Agents grade first (Pax and the agents); Sharath reviews by hand. An agent's grade is a draft until a person confirms it. |
| Pass/fail or scored | Both: a score, and a pass mark. |
| Video or text | Text-first workbooks. Sharath shares videos; each one is turned into chapter-based workbook lessons, again and again. |
| Signed out learning | No. A learner signs in to take the course, so Etyme knows how many learners there are and who they are. |

## His words

> Learnai is a free course from Etyme and every subdomain can assig. To all
> their workers and teams to complete. PAC and agents are doing it and then
> sharath will do manually
> Both
> Text first workbooks. I take a YouTube videos and share - you goal is
> convert every minute of knowledge into chapter based workbook again and again
> No, they have to sign in and we as owner of course know how many and who
> are subscribed

## What follows

| Rule | Effect |
|---|---|
| Sign-in required | /learnai stays a public trailer; lessons, progress and certificates need an account |
| Video to workbook | Each video's ideas are rewritten as Etyme's own lessons (try-it, exercise, quiz), in Etyme's examples; never a copy of the speaker's words, examples or structure. No credit to the video (Sharath, 2026-12-06: "Never credit video at this point") |
| Agent grades | Draft only; the certificate waits for a person's confirm (agents never decide about a person) |
| Assignment | A tenant assigns the course to people and teams; it stays free (155, 133) |

## Amendment — video links on the record (Sharath, 2026-12-06)

> Have videos link in DB - but sometimes we will have to merge 2-3 videos

| Rule | Effect |
|---|---|
| Every source video's link is stored in the database | Internal only: never shown to a learner (no credit) |
| One chapter may come from 2–3 videos merged | A source links to many chapters or lessons, and a chapter to many sources |
| Who sees it | Etyme staff and the course's owner; Lane B, no model reads the link list |

## Step 3 built — 2026-12-06 (branch only, not deployed)

```
learner signs in ─▶ answers each step ─▶ Submit ─▶ agent drafts (gateway, learn.grade)
                                                        │  no model: waits
                                                        ▼
                         Etyme staff: Confirm (score) or Return (reason)
                                                        │
              every lesson done + every project CONFIRMED ≥ 70 ─▶ track finished,
              course badge, completion page, review allowed
```

| Rule | Where it holds |
|---|---|
| A lesson, project or completion page needs sign-in; the course page does not | `app/learn/[tenant]/[track]/[lesson]/page.tsx`; sign-in returns to the lesson (`learnReturnPath`) |
| Lessons finished in the browser before sign-in are merged, never lost | `mergeProgress`, the progress route's `merge` |
| Submitting replaces ticking; a step opens when its chapter is done | `checkSubmission`, `project-form.tsx` |
| Pass mark 70, in one place | `PASS_MARK`, `lib/training/grading.ts` |
| An agent's draft never finishes a course | `projectPassed` needs CONFIRMED; only the staff route writes it |
| Graded blind: the firm and the work, never the learner's name | `gradingQueue` |
| Finishing = every lesson + every project confirmed and passing | `trackFinished`, read by the writer, the screen, badges, credentials and reviews |
| The door's promise is true | "Every lesson done and every project passed, graded by a person: a completion on your record, and a link you choose to share." |
| Source video links stored internally | `VideoSource`, `VideoSourceUse` (no screen yet) |

Enrollments completed before this rule stay completed: nothing earned is taken back.

## Pax's answers — 2026-12-06

| Question | Ruling |
|---|---|
| The 3-hour headline | "AI from Zero in 3 Hours" = Beginner + Intermediate (164–177 min per track, computed). Advanced shows apart as "Advanced: after the 3 hours" on the course page and in the certificate wording. The headline is unchanged. |
| AI edits on Etyme's AI (fallback) | Kept where the firm enabled it, and only on purchased, prepaid credits, metered on the ledger with the serving model recorded. Never free or unmetered. A firm's own key runs on its own key. |
| "Free, no sign-in" | Fixed: the public listing and trailer stay public; sign-in is for tracked completion and certificates. A guard test fails on any "no sign-in" course claim. |

## Deploy — 2026-12-06 (Sharath's launch word, deploy-when-green)

| Item | Value |
|---|---|
| Cut | `cut-learnai` 0b2c8f140, from production cut fc057f99a |
| In | step 1 (7aa8cda91), step 2 (93a1f7640), schema (d6a21f016, +82 lines, 0 removed), step 3 (b3abde4eb), 3-hour split + sign-in line (edcdc3869), release fixes (0b2c8f140) |
| Out | subdomain layouts and agency skins (164/167), one-login (161), usage (160), lane tagging |
| Adapted | Step 3's sign-in return lived in the reverted one-login module; in the cut it is `src/lib/learn-return.ts` (lesson → `/login?next=` → back to the lesson, else `/setup`) |
| Release check | type check pass · unit 21,396/21,396 · integration 5,320/5,320 · build pass |
| Gates | no Ruby · brand kit · code identical · 0 schema lines removed |
| Production | 1ca6c24 → 8b76679 |
| Smoke | every page 200; the 5 doors never built 404; inbound email 404 |
| Retest, twice, 1440 + 390, signed out | /learnai public, no "no sign-in" · course page public, "AI from Zero in 3 Hours · levels 1–2 · about 2 h 50 min" + "Advanced: after the 3 hours · about 1 h 51 min", 56 lesson lengths · lesson URL → `/login?next=/learn/…` · home page hero and LearnAI headline unchanged — all pass |
| New table read | No signed-out route reads ProjectSubmission (every reader needs a seat); the build's additive schema sync succeeded. A signed-in read is still owed. |

## Amendment — /learnai is the course directory; free courses open signed out (2026-12-07)

Sharath, relayed by the coordinator:

> "this should be directory page" (on https://www.etyme.com/learnai) · "we built a prototype already"
> "If user is logged into etyme -> transition them to learnAI with permission."
> "if not login positive, a free course will continue to be accessible. But if logged in, it will save history and log."

| Rule | Now |
|---|---|
| /learnai | A course directory in the approved "LearnAI Marketplace" prototype's layout: search, audience chips, the free flagship (AI from Zero, its 4 paths, levels 1–2 times), the shelf (Start Your AI Agency Tonight), the trust band. Real courses only: no example trainings, creators, ratings, learner counts or creator section |
| Signed out, free course | Lessons, recaps and project briefs open and work; nothing is saved on any record (this tab only); a bar says "You're not signed in, so your progress isn't saved. Sign in to keep it.", returning to the same lesson |
| Signed in | Every move saved on her record and logged (`learn.progress_saved`) |
| Signed-in Etyme user arriving | One card, once: "Continue to LearnAI as <name> (<email>)?" — Continue writes `learnai.consent_given` once and opens the course on the same session (no second sign-in, decision 137); Not now writes nothing |
| Still sign-in only | Submitting a project ("Sign in to submit your project", back to it), grading, the completion page, reviews |
| Lessons done before signing in | Offered once: "Keep the N lessons you just did?" — written only on her yes |

Supersedes the 2026-12-06 rule "lessons need sign-in".
