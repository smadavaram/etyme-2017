#!/usr/bin/env bash
# Runs the database (integration) test suites against a throwaway local
# Postgres, on any branch. Nothing here reaches a shared, staging or
# production database: the suites connect to localhost:5432 only
# (__integration__/postgres.ts), and the cluster is local and trust-auth.
#
#   scripts/test-db.sh                 every database suite
#   scripts/test-db.sh path/to/file    just those files
#
# Prints the pass and fail counts at the end, as vitest reports them.
set -euo pipefail
cd "$(dirname "$0")/.."
bash scripts/db-local.sh
# The harness reads an optional password; the local cluster trusts local
# connections, so this test-only value is never checked against anything real.
export PGPASSWORD="${PGPASSWORD:-localtest}"
exec npx vitest run -c vitest.integration.config.ts "$@"
