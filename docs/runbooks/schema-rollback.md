# Rolling back a schema change (S4, Dec 20 release)

| Step | When | Command |
|---|---|---|
| 1 | Before the deploy | `scripts/schema-rollback.sh additive <sha of the last deploy>` |
| 2 | Before the deploy | `scripts/schema-rollback.sh snapshot backup-<date>.dump` (kept off the repository) |
| 3 | Deploy | As `docs/deploying.md` says. |
| 4 | After the deploy | One read-only request that reads the changed table. |
| 5 | If it failed, and step 1 said additive | Redeploy the previous build. The new columns stay; nothing reads them. No restore. |
| 6 | If it failed, and step 1 said not additive | `scripts/schema-rollback.sh restore backup-<date>.dump`, on Sharath's word. Writes made after the snapshot are lost, so the restore is said first. |

On production, restore refuses unless `ROLLBACK_PRODUCTION=yes` is set
for that one run.

`additive` ignores spacing, since `prisma format` realigns columns.

Rehearsed 2026-12-08 on a local database: snapshot, a column dropped and
a row deleted, restore, both back. Not yet rehearsed on staging.
