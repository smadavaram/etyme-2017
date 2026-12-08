/**
 * The dry run of the Dec 27 pay period on a Tapin-shaped world (WBS T4).
 * Not a simulation stage: run on its own, local database only.
 *
 *   npx vite-node --config vitest.config.ts scripts/simulate/stages/money/dec27-dry-run.ts
 *
 * Writes the invented dry-run firm afresh, works the first period out with
 * the payroll run in its mode that writes nothing, prints the table and
 * says whether anything was written. Refuses any database not on this
 * machine before it connects.
 */
import { refuseUnlessLocal, reportLines } from '@/lib/money/dec27-dry-run'

async function main() {
  const refused = refuseUnlessLocal(process.env.DATABASE_URL)
  if (refused) { console.error(refused); process.exit(2) }
  const { buildTapinShapedWorld, dryRunDec27 } = await import('@/lib/money/dec27-dry-run-db')
  const { prisma } = await import('@/lib/db')
  try {
    const world = await buildTapinShapedWorld()
    const out = await dryRunDec27(world)
    if (out.refused) { console.error(out.refused); process.exitCode = 1; return }
    for (const line of reportLines(out.report!)) console.log(line)
    if (out.report!.wrote.length > 0) process.exitCode = 1
  } finally {
    await prisma.$disconnect()
  }
}

main().catch((err) => { console.error('The dry run failed:', err?.message ?? err); process.exit(1) })
