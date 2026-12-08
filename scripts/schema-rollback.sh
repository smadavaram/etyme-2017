#!/usr/bin/env bash
# S4, Dec 20 first release: take a snapshot before a schema change, say
# whether the change is additive, and put the database back if it fails.
#
#   scripts/schema-rollback.sh snapshot <file>   full dump, custom format
#   scripts/schema-rollback.sh additive <ref>    is the schema change since <ref> additive?
#   scripts/schema-rollback.sh restore <file>    put the database back from the dump
#
# Reads DATABASE_URL from the environment and never prints it. Refuses
# production unless ROLLBACK_PRODUCTION=yes is typed for that one run.
set -euo pipefail
cd "$(dirname "$0")/.."

: "${DATABASE_URL:?DATABASE_URL is not set}"
url="${DATABASE_URL%%\?*}"   # pg tools do not read Prisma's query options

guard() {
  if [ "${VERCEL_ENV:-}" = "production" ] || { [ -n "${PRODUCTION_DATABASE_HOST:-}" ] && [[ "$DATABASE_URL" == *"$PRODUCTION_DATABASE_HOST"* ]]; }; then
    [ "${ROLLBACK_PRODUCTION:-}" = "yes" ] || { echo "refused: this is production. Set ROLLBACK_PRODUCTION=yes for this one run, on the owner's word."; exit 2; }
  fi
}

case "${1:-}" in
  snapshot)
    f="${2:?name the file}"
    pg_dump --format=custom --no-owner --file "$f" "$url"
    echo "snapshot written: $f ($(wc -c < "$f") bytes)"
    ;;
  additive)
    ref="${2:?name the commit the database is on now}"
    removed=$(git diff -w "$ref" -- prisma/schema.prisma | grep -E '^-[^-]' | grep -vE '^-\s*(//|$)' || true)
    if [ -z "$removed" ]; then
      echo "additive: no schema line removed since $ref. Rolling back is redeploying the previous build; the new columns stay and nothing reads them."
    else
      echo "not additive: these lines are removed or changed since $ref. Take a snapshot first; rolling back needs restore."
      echo "$removed"; exit 3
    fi
    ;;
  restore)
    f="${2:?name the snapshot file}"
    guard
    pg_restore --clean --if-exists --no-owner --single-transaction --dbname "$url" "$f"
    echo "restored from $f."
    ;;
  *) echo "usage: scripts/schema-rollback.sh snapshot|additive|restore <arg>"; exit 1 ;;
esac
