# LearnAI: every Try-it and Exercise, exercised with inputs

Written by `__tests__/invariants/learn-interactive-audit.test.ts`
(run with `LEARN_AUDIT_REPORT=<path>`), 2026-12-04, after Sharath found a live
defect on his phone. Each lesson has two interactives: its Try-it and its
Exercise. Every Try-it rule is driven true and false on its own (word counts at
n-1, n, n+1; a value present, in another case, and absent; an exact answer, a
padded one and a near miss; a question with and without its mark; a statement
with and without one; empty and whitespace-only input), and each line the
learner reads is checked against the answer the input was built to give. The
line's words must say what the rule checks, the right sample must pass and the
wrong one fail, and the prompt must not ask for what the rules refuse. Each
Exercise must have one right answer in range, a reason that says why, and a
right answer not copied word for word from the lesson's example.

## Before the fixes

The first run found 126 failures in 119 of 222 lessons: 119 lines that
described a word count in other words ("It is a whole sentence." on a
five-word floor, "It is one word." on a two-word ceiling), and 6 exercises
whose right answer was printed in the example. The last (it-2-6-5, a
prompt reading "Type question or sheet") was the harness misreading the
prompt, not the lesson; the prompt check was narrowed to "type/write/ask a
question".

## After the fixes

### Totals

| Track | Lessons | Interactives tested | Failures now |
|---|---|---|---|
| IT — Upgrade | 56 | 112 | 0 |
| Entry Level | 54 | 108 | 0 |
| Non-IT | 56 | 112 | 0 |
| Kids / student | 56 | 112 | 0 |
| All | 222 | 444 | 0 |

### Per lesson

| Track | Lesson | Interactives tested | Failures |
|---|---|---|---|
| IT — Upgrade | it-1-1-1 | 2 | none |
| IT — Upgrade | it-1-1-2 | 2 | none |
| IT — Upgrade | it-1-1-3 | 2 | none |
| IT — Upgrade | it-1-1-4 | 2 | none |
| IT — Upgrade | it-1-1-5 | 2 | none |
| IT — Upgrade | it-1-1-6 | 2 | none |
| IT — Upgrade | it-1-2-1 | 2 | none |
| IT — Upgrade | it-1-2-2 | 2 | none |
| IT — Upgrade | it-1-2-3 | 2 | none |
| IT — Upgrade | it-1-2-4 | 2 | none |
| IT — Upgrade | it-1-2-5 | 2 | none |
| IT — Upgrade | it-1-3-1 | 2 | none |
| IT — Upgrade | it-1-3-2 | 2 | none |
| IT — Upgrade | it-1-3-3 | 2 | none |
| IT — Upgrade | it-1-3-4 | 2 | none |
| IT — Upgrade | it-1-3-5 | 2 | none |
| IT — Upgrade | it-1-3-6 | 2 | none |
| IT — Upgrade | it-1-3-7 | 2 | none |
| IT — Upgrade | it-2-4-1 | 2 | none |
| IT — Upgrade | it-2-4-2 | 2 | none |
| IT — Upgrade | it-2-4-3 | 2 | none |
| IT — Upgrade | it-2-4-4 | 2 | none |
| IT — Upgrade | it-2-4-5 | 2 | none |
| IT — Upgrade | it-2-4-6 | 2 | none |
| IT — Upgrade | it-2-5-1 | 2 | none |
| IT — Upgrade | it-2-5-2 | 2 | none |
| IT — Upgrade | it-2-5-3 | 2 | none |
| IT — Upgrade | it-2-5-4 | 2 | none |
| IT — Upgrade | it-2-5-5 | 2 | none |
| IT — Upgrade | it-2-6-1 | 2 | none |
| IT — Upgrade | it-2-6-2 | 2 | none |
| IT — Upgrade | it-2-6-3 | 2 | none |
| IT — Upgrade | it-2-6-4 | 2 | none |
| IT — Upgrade | it-2-6-5 | 2 | none |
| IT — Upgrade | it-3-7-1 | 2 | none |
| IT — Upgrade | it-3-7-2 | 2 | none |
| IT — Upgrade | it-3-7-3 | 2 | none |
| IT — Upgrade | it-3-7-4 | 2 | none |
| IT — Upgrade | it-3-7-5 | 2 | none |
| IT — Upgrade | it-3-7-6 | 2 | none |
| IT — Upgrade | it-3-7-7 | 2 | none |
| IT — Upgrade | it-3-8-1 | 2 | none |
| IT — Upgrade | it-3-8-2 | 2 | none |
| IT — Upgrade | it-3-8-3 | 2 | none |
| IT — Upgrade | it-3-8-4 | 2 | none |
| IT — Upgrade | it-3-8-5 | 2 | none |
| IT — Upgrade | it-3-8-6 | 2 | none |
| IT — Upgrade | it-3-8-7 | 2 | none |
| IT — Upgrade | it-3-8-8 | 2 | none |
| IT — Upgrade | it-3-9-1 | 2 | none |
| IT — Upgrade | it-3-9-2 | 2 | none |
| IT — Upgrade | it-3-9-3 | 2 | none |
| IT — Upgrade | it-3-9-4 | 2 | none |
| IT — Upgrade | it-3-9-5 | 2 | none |
| IT — Upgrade | it-3-9-6 | 2 | none |
| IT — Upgrade | it-3-9-7 | 2 | none |
| Entry Level | entry-1-1-1 | 2 | none |
| Entry Level | entry-1-1-2 | 2 | none |
| Entry Level | entry-1-1-3 | 2 | none |
| Entry Level | entry-1-1-4 | 2 | none |
| Entry Level | entry-1-1-5 | 2 | none |
| Entry Level | entry-1-1-6 | 2 | none |
| Entry Level | entry-1-2-1 | 2 | none |
| Entry Level | entry-1-2-2 | 2 | none |
| Entry Level | entry-1-2-3 | 2 | none |
| Entry Level | entry-1-2-4 | 2 | none |
| Entry Level | entry-1-2-5 | 2 | none |
| Entry Level | entry-1-3-1 | 2 | none |
| Entry Level | entry-1-3-2 | 2 | none |
| Entry Level | entry-1-3-3 | 2 | none |
| Entry Level | entry-1-3-4 | 2 | none |
| Entry Level | entry-1-3-5 | 2 | none |
| Entry Level | entry-1-3-6 | 2 | none |
| Entry Level | entry-1-3-7 | 2 | none |
| Entry Level | entry-2-4-1 | 2 | none |
| Entry Level | entry-2-4-2 | 2 | none |
| Entry Level | entry-2-4-3 | 2 | none |
| Entry Level | entry-2-4-4 | 2 | none |
| Entry Level | entry-2-4-5 | 2 | none |
| Entry Level | entry-2-4-6 | 2 | none |
| Entry Level | entry-2-5-1 | 2 | none |
| Entry Level | entry-2-5-2 | 2 | none |
| Entry Level | entry-2-5-3 | 2 | none |
| Entry Level | entry-2-5-4 | 2 | none |
| Entry Level | entry-2-5-5 | 2 | none |
| Entry Level | entry-2-6-1 | 2 | none |
| Entry Level | entry-2-6-2 | 2 | none |
| Entry Level | entry-2-6-3 | 2 | none |
| Entry Level | entry-2-6-4 | 2 | none |
| Entry Level | entry-2-6-5 | 2 | none |
| Entry Level | entry-3-7-1 | 2 | none |
| Entry Level | entry-3-7-2 | 2 | none |
| Entry Level | entry-3-7-3 | 2 | none |
| Entry Level | entry-3-7-4 | 2 | none |
| Entry Level | entry-3-7-5 | 2 | none |
| Entry Level | entry-3-7-6 | 2 | none |
| Entry Level | entry-3-8-1 | 2 | none |
| Entry Level | entry-3-8-2 | 2 | none |
| Entry Level | entry-3-8-3 | 2 | none |
| Entry Level | entry-3-8-4 | 2 | none |
| Entry Level | entry-3-8-5 | 2 | none |
| Entry Level | entry-3-8-6 | 2 | none |
| Entry Level | entry-3-8-7 | 2 | none |
| Entry Level | entry-3-9-1 | 2 | none |
| Entry Level | entry-3-9-2 | 2 | none |
| Entry Level | entry-3-9-3 | 2 | none |
| Entry Level | entry-3-9-4 | 2 | none |
| Entry Level | entry-3-9-5 | 2 | none |
| Entry Level | entry-3-9-6 | 2 | none |
| Entry Level | entry-3-9-7 | 2 | none |
| Non-IT | nonit-1-1-1 | 2 | none |
| Non-IT | nonit-1-1-2 | 2 | none |
| Non-IT | nonit-1-1-3 | 2 | none |
| Non-IT | nonit-1-1-4 | 2 | none |
| Non-IT | nonit-1-1-5 | 2 | none |
| Non-IT | nonit-1-1-6 | 2 | none |
| Non-IT | nonit-1-2-1 | 2 | none |
| Non-IT | nonit-1-2-2 | 2 | none |
| Non-IT | nonit-1-2-3 | 2 | none |
| Non-IT | nonit-1-2-4 | 2 | none |
| Non-IT | nonit-1-2-5 | 2 | none |
| Non-IT | nonit-1-3-1 | 2 | none |
| Non-IT | nonit-1-3-2 | 2 | none |
| Non-IT | nonit-1-3-3 | 2 | none |
| Non-IT | nonit-1-3-4 | 2 | none |
| Non-IT | nonit-1-3-5 | 2 | none |
| Non-IT | nonit-1-3-6 | 2 | none |
| Non-IT | nonit-1-3-7 | 2 | none |
| Non-IT | nonit-2-4-1 | 2 | none |
| Non-IT | nonit-2-4-2 | 2 | none |
| Non-IT | nonit-2-4-3 | 2 | none |
| Non-IT | nonit-2-4-4 | 2 | none |
| Non-IT | nonit-2-4-5 | 2 | none |
| Non-IT | nonit-2-4-6 | 2 | none |
| Non-IT | nonit-2-5-1 | 2 | none |
| Non-IT | nonit-2-5-2 | 2 | none |
| Non-IT | nonit-2-5-3 | 2 | none |
| Non-IT | nonit-2-5-4 | 2 | none |
| Non-IT | nonit-2-5-5 | 2 | none |
| Non-IT | nonit-2-6-1 | 2 | none |
| Non-IT | nonit-2-6-2 | 2 | none |
| Non-IT | nonit-2-6-3 | 2 | none |
| Non-IT | nonit-2-6-4 | 2 | none |
| Non-IT | nonit-2-6-5 | 2 | none |
| Non-IT | nonit-3-7-1 | 2 | none |
| Non-IT | nonit-3-7-2 | 2 | none |
| Non-IT | nonit-3-7-3 | 2 | none |
| Non-IT | nonit-3-7-4 | 2 | none |
| Non-IT | nonit-3-7-5 | 2 | none |
| Non-IT | nonit-3-7-6 | 2 | none |
| Non-IT | nonit-3-7-7 | 2 | none |
| Non-IT | nonit-3-8-1 | 2 | none |
| Non-IT | nonit-3-8-2 | 2 | none |
| Non-IT | nonit-3-8-3 | 2 | none |
| Non-IT | nonit-3-8-4 | 2 | none |
| Non-IT | nonit-3-8-5 | 2 | none |
| Non-IT | nonit-3-8-6 | 2 | none |
| Non-IT | nonit-3-8-7 | 2 | none |
| Non-IT | nonit-3-8-8 | 2 | none |
| Non-IT | nonit-3-9-1 | 2 | none |
| Non-IT | nonit-3-9-2 | 2 | none |
| Non-IT | nonit-3-9-3 | 2 | none |
| Non-IT | nonit-3-9-4 | 2 | none |
| Non-IT | nonit-3-9-5 | 2 | none |
| Non-IT | nonit-3-9-6 | 2 | none |
| Non-IT | nonit-3-9-7 | 2 | none |
| Kids / student | kids-1-1-1 | 2 | none |
| Kids / student | kids-1-1-2 | 2 | none |
| Kids / student | kids-1-1-3 | 2 | none |
| Kids / student | kids-1-1-4 | 2 | none |
| Kids / student | kids-1-1-5 | 2 | none |
| Kids / student | kids-1-1-6 | 2 | none |
| Kids / student | kids-1-2-1 | 2 | none |
| Kids / student | kids-1-2-2 | 2 | none |
| Kids / student | kids-1-2-3 | 2 | none |
| Kids / student | kids-1-2-4 | 2 | none |
| Kids / student | kids-1-2-5 | 2 | none |
| Kids / student | kids-1-3-1 | 2 | none |
| Kids / student | kids-1-3-2 | 2 | none |
| Kids / student | kids-1-3-3 | 2 | none |
| Kids / student | kids-1-3-4 | 2 | none |
| Kids / student | kids-1-3-5 | 2 | none |
| Kids / student | kids-1-3-6 | 2 | none |
| Kids / student | kids-2-4-0 | 2 | none |
| Kids / student | kids-2-4-1 | 2 | none |
| Kids / student | kids-2-4-2 | 2 | none |
| Kids / student | kids-2-4-3 | 2 | none |
| Kids / student | kids-2-4-4 | 2 | none |
| Kids / student | kids-2-4-5 | 2 | none |
| Kids / student | kids-2-4-6 | 2 | none |
| Kids / student | kids-2-5-1 | 2 | none |
| Kids / student | kids-2-5-2 | 2 | none |
| Kids / student | kids-2-5-3 | 2 | none |
| Kids / student | kids-2-5-4 | 2 | none |
| Kids / student | kids-2-5-5 | 2 | none |
| Kids / student | kids-2-5-6 | 2 | none |
| Kids / student | kids-2-6-1 | 2 | none |
| Kids / student | kids-2-6-2 | 2 | none |
| Kids / student | kids-2-6-3 | 2 | none |
| Kids / student | kids-2-6-4 | 2 | none |
| Kids / student | kids-2-6-5 | 2 | none |
| Kids / student | kids-3-7-1 | 2 | none |
| Kids / student | kids-3-7-2 | 2 | none |
| Kids / student | kids-3-7-3 | 2 | none |
| Kids / student | kids-3-7-4 | 2 | none |
| Kids / student | kids-3-7-5 | 2 | none |
| Kids / student | kids-3-7-6 | 2 | none |
| Kids / student | kids-3-7-7 | 2 | none |
| Kids / student | kids-3-8-1 | 2 | none |
| Kids / student | kids-3-8-2 | 2 | none |
| Kids / student | kids-3-8-3 | 2 | none |
| Kids / student | kids-3-8-4 | 2 | none |
| Kids / student | kids-3-8-5 | 2 | none |
| Kids / student | kids-3-8-6 | 2 | none |
| Kids / student | kids-3-8-7 | 2 | none |
| Kids / student | kids-3-9-1 | 2 | none |
| Kids / student | kids-3-9-2 | 2 | none |
| Kids / student | kids-3-9-3 | 2 | none |
| Kids / student | kids-3-9-4 | 2 | none |
| Kids / student | kids-3-9-5 | 2 | none |
| Kids / student | kids-3-9-6 | 2 | none |
| Kids / student | kids-3-9-7 | 2 | none |

## Fixes

| Track | Lesson | What was wrong | What changed |
|---|---|---|---|
| IT — Upgrade | it-1-1-2 | Rule 3 counts at most 14 words, but its line said "It asks one thing.", which a learner could not check. | Line now reads "It has fourteen words or fewer." |
| IT — Upgrade | it-1-1-3 | Rule 2 counts at least 5 words, but its line said "It is a whole sentence.", which a learner could not check. | Line now reads "It has at least five words." |
| IT — Upgrade | it-1-1-5 | Rule 2 counts at least 5 words, but its line said "It is a whole sentence.", which a learner could not check. | Line now reads "It has at least five words." |
| IT — Upgrade | it-1-1-6 | Rule 2 counts at least 6 words, but its line said "It is a whole sentence.", which a learner could not check. | Line now reads "It has at least six words." |
| IT — Upgrade | it-1-2-4 | Rule 2 counts at least 4 words, but its line said "It is a whole sentence.", which a learner could not check. | Line now reads "It has at least four words." |
| IT — Upgrade | it-1-2-5 | Rule 4 counts at least 10 words, but its line said "It names the job and says each step in words.", which a learner could not check. | Line now reads "It has at least ten words." |
| IT — Upgrade | it-1-3-1 | Rule 2 counts at least 5 words, but its line said "It is a whole sentence.", which a learner could not check. | Line now reads "It has at least five words." |
| IT — Upgrade | it-1-3-4 | Rule 2 counts at most 3 words, but its line said "It is one place.", which a learner could not check. | Line now reads "It has three words or fewer." |
| IT — Upgrade | it-1-3-5 | Rule 2 counts at most 4 words, but its line said "It is a few words.", which a learner could not check. | Line now reads "It has four words or fewer." |
| IT — Upgrade | it-1-3-6 | Rule 2 counts at least 6 words, but its line said "It is a whole sentence.", which a learner could not check. | Line now reads "It has at least six words." |
| IT — Upgrade | it-2-4-2 | Rule 3 counts at least 8 words, but its line said "It is long enough to be clear.", which a learner could not check. | Line now reads "It has at least eight words." |
| IT — Upgrade | it-2-4-4 | Rule 2 counts at least 6 words, but its line said "It is a whole sentence.", which a learner could not check. | Line now reads "It has at least six words." |
| IT — Upgrade | it-2-5-2 | Rule 2 counts at least 4 words, but its line said "It is a whole sentence.", which a learner could not check. | Line now reads "It has at least four words." |
| IT — Upgrade | it-2-5-4 | Rule 2 counts at least 3 words, but its line said "It is a short sentence.", which a learner could not check. | Line now reads "It has at least three words." |
| IT — Upgrade | it-2-5-5 | Rule 3 counts at least 4 words, but its line said "It has a name and a line.", which a learner could not check. | Line now reads "It has at least four words." |
| IT — Upgrade | it-2-5-5 | Rule 4 counts at most 16 words, but its line said "It is short, because every header is read at start.", which a learner could not check. | Line now reads "It has sixteen words or fewer." |
| IT — Upgrade | it-2-6-1 | Rule 2 counts at least 4 words, but its line said "It is a whole line.", which a learner could not check. | Line now reads "It has at least four words." |
| IT — Upgrade | it-2-6-2 | Rule 2 counts at least 5 words, but its line said "It is a whole line.", which a learner could not check. | Line now reads "It has at least five words." |
| IT — Upgrade | it-2-6-4 | Rule 2 counts at least 4 words, but its line said "It is a whole sentence.", which a learner could not check. | Line now reads "It has at least four words." |
| IT — Upgrade | it-3-7-1 | Rule 2 counts at most 4 words, but its line said "It names one page.", which a learner could not check. | Line now reads "It has four words or fewer." |
| IT — Upgrade | it-3-7-2 | Rule 2 counts at least 4 words, but its line said "It is a whole sentence.", which a learner could not check. | Line now reads "It has at least four words." |
| IT — Upgrade | it-3-7-4 | Rule 2 counts at least 3 words, but its line said "It names two things and the link between them.", which a learner could not check. | Line now reads "It has at least three words." |
| IT — Upgrade | it-3-7-6 | Rule 2 counts at least 3 words, but its line said "It is a short sentence.", which a learner could not check. | Line now reads "It has at least three words." |
| IT — Upgrade | it-3-8-1 | Rule 2 counts at least 3 words, but its line said "It is a short sentence.", which a learner could not check. | Line now reads "It has at least three words." |
| IT — Upgrade | it-3-8-6 | The right answer is printed word for word in the example: "More answers an hour, each a little slower", so the exercise tested copying, not understanding. | The right choice is reworded; the reason is unchanged. |
| IT — Upgrade | it-3-9-3 | Rule 1 counts at least 5 words, but its line said "It describes one whole case.", which a learner could not check. | Line now reads "It has at least five words." |
| IT — Upgrade | it-3-9-3 | Rule 2 counts at most 25 words, but its line said "It is one case, not a list.", which a learner could not check. | Line now reads "It has 25 words or fewer." |
| IT — Upgrade | it-3-9-6 | Rule 2 counts at least 5 words, but its line said "It is a whole sentence.", which a learner could not check. | Line now reads "It has at least five words." |
| Entry Level | entry-1-1-2 | Rule 3 counts at most 14 words, but its line said "It asks one thing.", which a learner could not check. | Line now reads "It has fourteen words or fewer." |
| Entry Level | entry-1-1-3 | Rule 2 counts at least 5 words, but its line said "It is a whole sentence.", which a learner could not check. | Line now reads "It has at least five words." |
| Entry Level | entry-1-1-5 | Rule 2 counts at least 5 words, but its line said "It is a whole sentence.", which a learner could not check. | Line now reads "It has at least five words." |
| Entry Level | entry-1-1-6 | Rule 2 counts at least 6 words, but its line said "It is a whole sentence.", which a learner could not check. | Line now reads "It has at least six words." |
| Entry Level | entry-1-2-4 | Rule 2 counts at least 5 words, but its line said "It is a whole sentence.", which a learner could not check. | Line now reads "It has at least five words." |
| Entry Level | entry-1-3-4 | Rule 2 counts at most 3 words, but its line said "It is one place.", which a learner could not check. | Line now reads "It has three words or fewer." |
| Entry Level | entry-1-3-5 | Rule 2 counts at most 4 words, but its line said "It is a few words.", which a learner could not check. | Line now reads "It has four words or fewer." |
| Entry Level | entry-1-3-6 | Rule 2 counts at least 6 words, but its line said "It is a whole sentence.", which a learner could not check. | Line now reads "It has at least six words." |
| Entry Level | entry-2-4-2 | Rule 3 counts at least 7 words, but its line said "It is long enough to choose by.", which a learner could not check. | Line now reads "It has at least seven words." |
| Entry Level | entry-2-4-3 | Rule 2 counts at most 2 words, but its line said "It is one word.", which a learner could not check. | Line now reads "It has two words or fewer." |
| Entry Level | entry-2-4-4 | Rule 2 counts at least 6 words, but its line said "It is a whole sentence.", which a learner could not check. | Line now reads "It has at least six words." |
| Entry Level | entry-2-4-6 | Rule 2 counts at most 8 words, but its line said "It is a few words.", which a learner could not check. | Line now reads "It has eight words or fewer." |
| Entry Level | entry-2-5-2 | Rule 2 counts at least 3 words, but its line said "It is a sentence.", which a learner could not check. | Line now reads "It has at least three words." |
| Entry Level | entry-2-5-3 | Rule 2 counts at most 1 words, but its line said "It holds that one tool and nothing more.", which a learner could not check. | Line now reads "It is one word." |
| Entry Level | entry-2-5-4 | Rule 2 counts at least 5 words, but its line said "It is a whole sentence.", which a learner could not check. | Line now reads "It has at least five words." |
| Entry Level | entry-2-5-4 | The right answer is printed word for word in the example: "Load only the tools this job needs", so the exercise tested copying, not understanding. | The right choice is reworded; the reason is unchanged. |
| Entry Level | entry-2-5-5 | Rule 3 counts at least 4 words, but its line said "It has a name and a line.", which a learner could not check. | Line now reads "It has at least four words." |
| Entry Level | entry-2-5-5 | Rule 4 counts at most 16 words, but its line said "It is short, because every header is read at the start.", which a learner could not check. | Line now reads "It has sixteen words or fewer." |
| Entry Level | entry-2-6-1 | Rule 3 counts at least 4 words, but its line said "It is a whole line.", which a learner could not check. | Line now reads "It has at least four words." |
| Entry Level | entry-2-6-2 | Rule 2 counts at least 6 words, but its line said "It is a whole line.", which a learner could not check. | Line now reads "It has at least six words." |
| Entry Level | entry-2-6-2 | The right answer is printed word for word in the example: "Only the order agent", so the exercise tested copying, not understanding. | The right choice is reworded; the reason is unchanged. |
| Entry Level | entry-2-6-4 | Rule 2 counts at least 4 words, but its line said "It is a sentence.", which a learner could not check. | Line now reads "It has at least four words." |
| Entry Level | entry-2-6-5 | Rule 2 counts at most 3 words, but its line said "It is the name only.", which a learner could not check. | Line now reads "It has three words or fewer." |
| Entry Level | entry-3-7-1 | Rule 2 counts at most 6 words, but its line said "It is a short name.", which a learner could not check. | Line now reads "It has six words or fewer." |
| Entry Level | entry-3-7-2 | Rule 2 counts at least 4 words, but its line said "It is a sentence.", which a learner could not check. | Line now reads "It has at least four words." |
| Entry Level | entry-3-7-6 | Rule 2 counts at most 3 words, but its line said "It is the role only.", which a learner could not check. | Line now reads "It has three words or fewer." |
| Entry Level | entry-3-8-1 | Rule 2 counts at least 4 words, but its line said "It is a sentence.", which a learner could not check. | Line now reads "It has at least four words." |
| Entry Level | entry-3-8-2 | Rule 2 counts at most 2 words, but its line said "It is one answer.", which a learner could not check. | Line now reads "It has two words or fewer." |
| Entry Level | entry-3-8-3 | Rule 2 counts at most 2 words, but its line said "It is one word.", which a learner could not check. | Line now reads "It has two words or fewer." |
| Entry Level | entry-3-8-4 | Rule 2 counts at most 3 words, but its line said "It is the name only.", which a learner could not check. | Line now reads "It has three words or fewer." |
| Entry Level | entry-3-8-5 | Rule 2 counts at most 3 words, but its line said "It is the name only.", which a learner could not check. | Line now reads "It has three words or fewer." |
| Entry Level | entry-3-8-6 | Rule 2 counts at most 2 words, but its line said "It is one word.", which a learner could not check. | Line now reads "It has two words or fewer." |
| Entry Level | entry-3-8-7 | Rule 2 counts at most 2 words, but its line said "It is the number only.", which a learner could not check. | Line now reads "It has two words or fewer." |
| Entry Level | entry-3-9-1 | Rule 2 counts at most 2 words, but its line said "It is one word.", which a learner could not check. | Line now reads "It has two words or fewer." |
| Entry Level | entry-3-9-3 | Rule 3 counts at least 6 words, but its line said "It is long enough to test with.", which a learner could not check. | Line now reads "It has at least six words." |
| Entry Level | entry-3-9-4 | Rule 2 counts at least 6 words, but its line said "It says what the words mean.", which a learner could not check. | Line now reads "It has at least six words." |
| Entry Level | entry-3-9-5 | Rule 2 counts at most 2 words, but its line said "It is one word.", which a learner could not check. | Line now reads "It has two words or fewer." |
| Entry Level | entry-3-9-6 | Rule 2 counts at least 5 words, but its line said "It is a sentence.", which a learner could not check. | Line now reads "It has at least five words." |
| Non-IT | nonit-1-1-2 | Rule 3 counts at most 14 words, but its line said "It asks one thing.", which a learner could not check. | Line now reads "It has fourteen words or fewer." |
| Non-IT | nonit-1-1-3 | Rule 2 counts at least 5 words, but its line said "It is a whole sentence.", which a learner could not check. | Line now reads "It has at least five words." |
| Non-IT | nonit-1-1-5 | Rule 2 counts at least 5 words, but its line said "It is a whole sentence.", which a learner could not check. | Line now reads "It has at least five words." |
| Non-IT | nonit-1-1-6 | Rule 2 counts at least 6 words, but its line said "It is a whole sentence.", which a learner could not check. | Line now reads "It has at least six words." |
| Non-IT | nonit-1-2-4 | Rule 2 counts at least 5 words, but its line said "It is a whole sentence.", which a learner could not check. | Line now reads "It has at least five words." |
| Non-IT | nonit-1-3-4 | Rule 2 counts at most 3 words, but its line said "It is one place.", which a learner could not check. | Line now reads "It has three words or fewer." |
| Non-IT | nonit-1-3-5 | Rule 2 counts at most 4 words, but its line said "It is a few words.", which a learner could not check. | Line now reads "It has four words or fewer." |
| Non-IT | nonit-1-3-6 | Rule 2 counts at least 6 words, but its line said "It is a whole sentence.", which a learner could not check. | Line now reads "It has at least six words." |
| Non-IT | nonit-2-4-2 | Rule 3 counts at least 7 words, but its line said "It says enough for the model to choose.", which a learner could not check. | Line now reads "It has at least seven words." |
| Non-IT | nonit-2-4-3 | Rule 2 counts at most 2 words, but its line said "It is one word.", which a learner could not check. | Line now reads "It has two words or fewer." |
| Non-IT | nonit-2-4-4 | Rule 2 counts at least 7 words, but its line said "It is a whole sentence.", which a learner could not check. | Line now reads "It has at least seven words." |
| Non-IT | nonit-2-4-6 | Rule 2 counts at most 8 words, but its line said "It is a few words.", which a learner could not check. | Line now reads "It has eight words or fewer." |
| Non-IT | nonit-2-5-2 | Rule 2 counts at least 4 words, but its line said "It is a sentence.", which a learner could not check. | Line now reads "It has at least four words." |
| Non-IT | nonit-2-5-3 | Rule 2 counts at most 1 words, but its line said "It holds that one tool and no buying tool.", which a learner could not check. | Line now reads "It is one word." |
| Non-IT | nonit-2-5-4 | Rule 2 counts at least 5 words, but its line said "It is a whole sentence.", which a learner could not check. | Line now reads "It has at least five words." |
| Non-IT | nonit-2-5-5 | Rule 3 counts at least 4 words, but its line said "It has a name and a line.", which a learner could not check. | Line now reads "It has at least four words." |
| Non-IT | nonit-2-5-5 | Rule 4 counts at most 16 words, but its line said "It is short, since every header is read at the start.", which a learner could not check. | Line now reads "It has sixteen words or fewer." |
| Non-IT | nonit-2-6-1 | Rule 3 counts at least 4 words, but its line said "It is a whole line.", which a learner could not check. | Line now reads "It has at least four words." |
| Non-IT | nonit-2-6-2 | Rule 2 counts at least 6 words, but its line said "It is a whole line.", which a learner could not check. | Line now reads "It has at least six words." |
| Non-IT | nonit-2-6-4 | Rule 2 counts at least 4 words, but its line said "It is a sentence.", which a learner could not check. | Line now reads "It has at least four words." |
| Non-IT | nonit-2-6-5 | Rule 2 counts at most 3 words, but its line said "It is the name only.", which a learner could not check. | Line now reads "It has three words or fewer." |
| Non-IT | nonit-3-7-1 | Rule 2 counts at most 6 words, but its line said "It is a short name.", which a learner could not check. | Line now reads "It has six words or fewer." |
| Non-IT | nonit-3-7-2 | Rule 2 counts at least 4 words, but its line said "It is a sentence.", which a learner could not check. | Line now reads "It has at least four words." |
| Non-IT | nonit-3-7-7 | Rule 3 counts at least 6 words, but its line said "It says both things.", which a learner could not check. | Line now reads "It has at least six words." |
| Non-IT | nonit-3-8-1 | Rule 2 counts at least 5 words, but its line said "It is a sentence.", which a learner could not check. | Line now reads "It has at least five words." |
| Non-IT | nonit-3-8-4 | Rule 2 counts at most 6 words, but its line said "It is a short answer.", which a learner could not check. | Line now reads "It has six words or fewer." |
| Non-IT | nonit-3-8-5 | Rule 2 counts at least 2 words, but its line said "It is a few words.", which a learner could not check. | Line now reads "It has at least two words." |
| Non-IT | nonit-3-8-6 | Rule 2 counts at most 4 words, but its line said "It is a short answer.", which a learner could not check. | Line now reads "It has four words or fewer." |
| Non-IT | nonit-3-8-7 | Rule 2 counts at most 2 words, but its line said "It is one word.", which a learner could not check. | Line now reads "It has two words or fewer." |
| Non-IT | nonit-3-8-8 | Rule 2 counts at most 4 words, but its line said "It is a short answer.", which a learner could not check. | Line now reads "It has four words or fewer." |
| Non-IT | nonit-3-9-3 | Rule 2 counts at least 6 words, but its line said "It has a question and an answer.", which a learner could not check. | Line now reads "It has at least six words." |
| Non-IT | nonit-3-9-3 | The right answer is printed word for word in the example: "Food left out that must be in the cooler", so the exercise tested copying, not understanding. | The right choice is reworded; the reason is unchanged. |
| Non-IT | nonit-3-9-4 | Rule 2 counts at least 6 words, but its line said "It says what the word means.", which a learner could not check. | Line now reads "It has at least six words." |
| Non-IT | nonit-3-9-5 | Rule 2 counts at most 2 words, but its line said "It is one word.", which a learner could not check. | Line now reads "It has two words or fewer." |
| Non-IT | nonit-3-9-6 | Rule 2 counts at least 3 words, but its line said "It is a short sentence.", which a learner could not check. | Line now reads "It has at least three words." |
| Kids / student | kids-1-1-2 | Rule 3 counts at most 14 words, but its line said "It asks just one thing.", which a learner could not check. | Line now reads "It has fourteen words or fewer." |
| Kids / student | kids-1-1-3 | Rule 2 counts at least 5 words, but its line said "It is a whole sentence.", which a learner could not check. | Line now reads "It has at least five words." |
| Kids / student | kids-1-1-5 | Rule 2 counts at least 5 words, but its line said "It is a whole sentence.", which a learner could not check. | Line now reads "It has at least five words." |
| Kids / student | kids-1-1-6 | Rule 2 counts at least 6 words, but its line said "It is a whole sentence.", which a learner could not check. | Line now reads "It has at least six words." |
| Kids / student | kids-1-2-2 | The right answer is printed word for word in the example: "The shelf list says 30 packets", so the exercise tested copying, not understanding. | The right choice is reworded; the reason is unchanged. |
| Kids / student | kids-1-2-4 | Rule 2 counts at least 5 words, but its line said "It is a whole sentence.", which a learner could not check. | Line now reads "It has at least five words." |
| Kids / student | kids-1-3-4 | Rule 2 counts at most 3 words, but its line said "It names one place.", which a learner could not check. | Line now reads "It has three words or fewer." |
| Kids / student | kids-1-3-5 | Rule 2 counts at most 4 words, but its line said "It is a few words.", which a learner could not check. | Line now reads "It has four words or fewer." |
| Kids / student | kids-2-4-1 | The right answer is printed word for word in the example: "order_supplies(item: glue sticks, boxes: 6)", so the exercise tested copying, not understanding. | The right choice is reworded; the reason is unchanged. |
| Kids / student | kids-2-4-2 | Rule 3 counts at least 8 words, but its line said "The note tells the model what this tool is for.", which a learner could not check. | Line now reads "It has at least eight words." |
| Kids / student | kids-2-6-4 | Rule 2 counts at least 3 words, but its line said "It is a short phrase.", which a learner could not check. | Line now reads "It has at least three words." |
| Kids / student | kids-3-7-1 | Rule 2 counts at most 6 words, but its line said "It is a short name.", which a learner could not check. | Line now reads "It has six words or fewer." |
| Kids / student | kids-3-7-7 | Rule 3 counts at least 6 words, but its line said "It says both things.", which a learner could not check. | Line now reads "It has at least six words." |
| Kids / student | kids-3-8-1 | Rule 2 counts at least 2 words, but its line said "It is a few words.", which a learner could not check. | Line now reads "It has at least two words." |
| Kids / student | kids-3-8-2 | Rule 2 counts at most 3 words, but its line said "It is a short name.", which a learner could not check. | Line now reads "It has three words or fewer." |
| Kids / student | kids-3-8-3 | Rule 2 counts at most 8 words, but its line said "It is a short answer.", which a learner could not check. | Line now reads "It has eight words or fewer." |
| Kids / student | kids-3-8-4 | Rule 2 counts at least 3 words, but its line said "It is a short sentence.", which a learner could not check. | Line now reads "It has at least three words." |
| Kids / student | kids-3-8-5 | Rule 2 counts at most 3 words, but its line said "It is a short answer.", which a learner could not check. | Line now reads "It has three words or fewer." |
| Kids / student | kids-3-8-6 | Rule 2 counts at most 2 words, but its line said "It is a short answer.", which a learner could not check. | Line now reads "It has two words or fewer." |
| Kids / student | kids-3-8-7 | Rule 2 counts at most 2 words, but its line said "It is a number.", which a learner could not check. | Line now reads "It has two words or fewer." |
| Kids / student | kids-3-9-1 | Rule 2 counts at most 3 words, but its line said "It is a short answer.", which a learner could not check. | Line now reads "It has three words or fewer." |
| Kids / student | kids-3-9-3 | Rule 2 counts at least 6 words, but its line said "It has a question and an answer.", which a learner could not check. | Line now reads "It has at least six words." |
| Kids / student | kids-3-9-5 | Rule 2 counts at most 3 words, but its line said "It is short.", which a learner could not check. | Line now reads "It has three words or fewer." |
| Kids / student | kids-3-9-6 | Rule 2 counts at least 3 words, but its line said "It is a short sentence.", which a learner could not check. | Line now reads "It has at least three words." |

