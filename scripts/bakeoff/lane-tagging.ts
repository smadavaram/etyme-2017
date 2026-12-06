/**
 * The lane-tagging bake-off. Dry by default: prints the prompts it would
 * send, a token estimate and a projected cost, and calls nothing.
 *
 *   Dry run (the default):
 *     npx vite-node --config vitest.config.ts scripts/bakeoff/lane-tagging.ts
 *
 *   Labeling (a person, never an agent): open
 *   scripts/bakeoff/lane-tagging.labeled.json and, for each item, set
 *   "label" to exactly one of that item's "lanes" or to "none", and
 *   "labeledBy" to your name. Leave an item null where you are unsure;
 *   unlabeled items are left out of the accuracy.
 *
 *   Real run (only after the owner approves the spend): the register
 *   setting ETYME_MODEL_REGISTER holds a LOW-tier entry for the model, for
 *   TENANT_BUSINESS, region US, with its agreement date, key variable name
 *   and price; the company has the model switched on; then
 *     npx vite-node --config vitest.config.ts scripts/bakeoff/lane-tagging.ts \
 *       --real --company <companyId> --person <personId> --model <registered id>
 *   Each call goes through the gateway and writes its ledger row.
 *
 * Logic: src/lib/skills/lane-tagging-bakeoff.ts.
 */
import { readFileSync } from 'node:fs'
import { runBakeoff } from '@/lib/skills/lane-tagging-bakeoff'

runBakeoff(process.argv.slice(2), {
  readFile: (p) => readFileSync(p, 'utf8'),
  out: (line) => console.log(line),
}).then(
  (r) => { process.exitCode = r.mode === 'REFUSED' ? 1 : 0 },
  (e) => { console.error(String((e as Error)?.message ?? e)); process.exitCode = 1 },
)
