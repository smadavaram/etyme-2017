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
