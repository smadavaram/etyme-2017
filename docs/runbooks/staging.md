# Staging (S3, Dec 20 release)

Staging is a Vercel Preview deployment with its own database. It never
shares a database, an email key or a cron secret with production.

| Step | Who | What |
|---|---|---|
| 1 | Sharath | Create a second Postgres database for staging. Paste its URL into Vercel, Preview scope, as `DATABASE_URL`. Never into chat or the repository. |
| 2 | Sharath | In the Preview scope, set `NEXTAUTH_SECRET` (a new one), `NEXTAUTH_URL`, `ETYME_STAFF_EMAILS`, and `PRODUCTION_DATABASE_HOST` (the host name only). Leave the email key unset. |
| 3 | Agent | `scripts/staging-env.sh check`. It lists each variable as set or missing and prints no value. |
| 4 | Agent | `scripts/staging-env.sh up`. Pushes the schema and seeds the demo world. |
| 5 | Agent | `npm run verify` against the staging URL, read-only. |

The script refuses when `VERCEL_ENV` is production, when `DATABASE_URL`
holds the production host, or when an email key is set without
`STAGING_MAIL_ON=1`.

Not done yet: the staging database itself (step 1 is Sharath's), and no
staging run has happened.
