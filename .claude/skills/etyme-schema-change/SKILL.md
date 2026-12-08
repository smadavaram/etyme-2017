---
name: etyme-schema-change
description: Make one change to prisma/schema.prisma at a time, through etyme-architect, with a safe migration and data move, never during a release check. ALWAYS use when any work package needs a new column, table, enum value or relation, or changes an existing one.
metadata: { author: etyme, decision: "CLAUDE.md Several agents at once; 173, 187" }
---

# Schema change

`prisma/schema.prisma` belongs to nobody. Two correct changes can still
collide there, so changes queue: one at a time, owned by `etyme-architect`.

```
1 ask → 2 queue → 3 design → 4 migrate → 5 move data → 6 prove → 7 release note
```

| Step | Do | Done when |
|---|---|---|
| 1 Ask | The domain agent writes what it needs and why (the field, its meaning, who reads it, which decision) and stops | A row in STATE.md "Schema queue" |
| 2 Queue | The architect takes one item at a time; no other schema edit is open; no release check is running | The item is marked in progress |
| 3 Design | Additive first: new nullable column or new table; never rename or drop in the same change; enum values only appended | The diff adds lines and removes none |
| 4 Migrate | Write the migration and run it on a throwaway local copy; `npx prisma generate`; type check | Migration applies cleanly from the last deployed schema |
| 5 Move data | Any backfill is a script that is re-runnable, logs counts, and never runs on production from a session | Counts before and after match |
| 6 Prove | The package's tests and the invariants that read the schema (domain-ownership, contract tests) pass | Green |
| 7 Release note | Name the table to read after deploy; one read-only request on it proves the column exists (CLAUDE.md lesson) | Note in the cut line |

## Never
- A schema change while a release check runs (it voids the check).
- Removing a column, a table or an enum value without a ruling and a two-step
  release (stop writing, then remove in a later cut).
- Money or tenure columns without a Fable review (`etyme-fable-review`).
- Anything that crosses tenants, or stores a secret, a full bank number or a
  social security number outside the sealed fields.

## Escalate (`etyme-escalation`)
A field whose meaning is a money or legal rule nobody has ruled; two packages
that need the same column with different meanings.
