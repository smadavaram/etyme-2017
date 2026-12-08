#!/usr/bin/env bash
# S3, Dec 20 first release: bring a staging database up to the schema and
# the seeded world, and refuse anything that looks like production.
#
#   scripts/staging-env.sh check   names what is missing, prints no value
#   scripts/staging-env.sh up      check, then db push and seed on staging
#
# Every value comes from the environment (the Vercel "Preview" scope, or a
# local shell). Nothing secret is written to the repository or printed.
set -euo pipefail
cd "$(dirname "$0")/.."

need=(DATABASE_URL NEXTAUTH_SECRET NEXTAUTH_URL ETYME_STAFF_EMAILS)
missing=0
for v in "${need[@]}"; do
  if [ -z "${!v:-}" ]; then echo "missing: $v"; missing=1; else echo "set:     $v"; fi
done

# Staging is never production. Either guard refuses.
if [ "${VERCEL_ENV:-}" = "production" ]; then
  echo "refused: VERCEL_ENV is production. Staging runs in the Preview scope only."; exit 2
fi
if [ -n "${PRODUCTION_DATABASE_HOST:-}" ] && [ -n "${DATABASE_URL:-}" ] && [[ "$DATABASE_URL" == *"$PRODUCTION_DATABASE_HOST"* ]]; then
  echo "refused: DATABASE_URL points at the production database host."; exit 2
fi
if [ -z "${PRODUCTION_DATABASE_HOST:-}" ]; then
  echo "warning: PRODUCTION_DATABASE_HOST is not set, so the script cannot prove this is not production."
fi
# Mail from staging goes nowhere unless somebody turns it on on purpose.
if [ -n "${RESEND_API_KEY:-}" ] && [ "${STAGING_MAIL_ON:-}" != "1" ]; then
  echo "refused: an email key is set. Unset RESEND_API_KEY, or set STAGING_MAIL_ON=1 on purpose."; exit 2
fi

[ "${1:-check}" = "check" ] && exit $missing
[ "$missing" = 0 ] || { echo "refused: fill the missing variables first."; exit 1; }

if [ "${1}" = "up" ]; then
  npx prisma db push --schema prisma/schema.prisma --skip-generate
  npx prisma db seed
  echo "staging is up to the schema and seeded."
else
  echo "usage: scripts/staging-env.sh check|up"; exit 1
fi
