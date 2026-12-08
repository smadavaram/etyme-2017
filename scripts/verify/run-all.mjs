// Every read-only surface check against one base URL. Exit 1 if any fails.
//   node scripts/verify/run-all.mjs https://www.etyme.com --commit=8b76679 --slug=tapin
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const pass = process.argv.slice(2)
let failed = 0
for (const c of ['health', 'home', 'pricing', 'billing', 'learnai', 'founder-course', 'tenant-site', 'tenant-hosts', 'learner-flow']) {
  const out = spawnSync(process.execPath, [join(here, `${c}.mjs`), ...pass], { stdio: 'inherit', env: process.env })
  if (out.status !== 0) failed++
}
console.log(failed ? `\n${failed} check file(s) failed` : '\nall checks passed')
process.exitCode = failed ? 1 : 0
