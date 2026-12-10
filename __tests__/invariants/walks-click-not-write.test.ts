import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

/**
 * Screen by screen (Sharath, 2026-12-07, decision 187): a saved walk in
 * scripts/verify does every transaction on the screen. It may read the
 * database to prove a Save, never write to it, unless the write is tagged
 * on the line above: `// SETUP:` (preparing the world before the walk) or
 * `// SHORTCUT:` (a step done without the screen, which turns the report
 * amber and must call r.shortcut). An untagged write fails the build.
 */
const dir = join(__dirname, '../../scripts/verify')
const files = readdirSync(dir).filter((f) => f.endsWith('.mjs'))
const WRITE = /\.(create|createMany|update|updateMany|upsert|delete|deleteMany)\s*\(|\$executeRaw|\$queryRawUnsafe|\bpsql\b|INSERT\s+INTO|UPDATE\s+\w+\s+SET|DELETE\s+FROM/i
const DB_CLIENT = /@prisma\/client|from ['"]pg['"]|require\(['"]pg['"]\)/

function untaggedWrites(src: string): string[] {
  const lines = src.split('\n')
  const out: string[] = []
  lines.forEach((line, i) => {
    if (!WRITE.test(line) || line.trim().startsWith('//')) return
    // A browser call (page.fill, locator.update…) is not a database write: only db.* and raw SQL count.
    if (!/\bdb\.|\$executeRaw|\$queryRawUnsafe|\bpsql\b|INSERT\s+INTO|UPDATE\s+\w+\s+SET|DELETE\s+FROM/i.test(line)) return
    const above = (lines[i - 1] ?? '').trim()
    if (!/^\/\/ (SETUP|SHORTCUT):/.test(above)) out.push(`line ${i + 1}: ${line.trim().slice(0, 100)}`)
  })
  return out
}

describe('a saved walk does each transaction on the screen, never by writing to the database', () => {
  it('every database write in a walk is tagged SETUP or SHORTCUT on the line above', () => {
    const bad = files.flatMap((f) => untaggedWrites(readFileSync(join(dir, f), 'utf8')).map((l) => `${f} ${l}`))
    expect(bad, `untagged database writes in walks:\n  ${bad.join('\n  ')}`).toEqual([])
  })

  it('a hash in a walk, such as the six-digit sign-in code, is not read as a database write', () => {
    expect(untaggedWrites("const mac = createHmac('sha1', k).update(c).digest()")).toEqual([])
    expect(untaggedWrites("await db.timesheet.update({ where })")).toHaveLength(1)
    expect(untaggedWrites("await sql`UPDATE timesheet SET x = 1`")).toHaveLength(1)
  })

  it('every SHORTCUT write is counted on the report, so the verdict turns amber', () => {
    const missing = files.filter((f) => {
      const src = readFileSync(join(dir, f), 'utf8')
      return /\/\/ SHORTCUT:/.test(src) && !/r\.shortcut\(/.test(src)
    })
    expect(missing).toEqual([])
  })

  it('a walk that opens a database client says why on the record: only learner-flow does today, and the list only shrinks', () => {
    const withClient = files.filter((f) => DB_CLIENT.test(readFileSync(join(dir, f), 'utf8'))).sort()
    expect(withClient.filter((f) => !['learner-flow.mjs'].includes(f))).toEqual([])
  })

  it('the report prints GREEN, AMBER or RED with the screens, Saves, checks and shortcuts it counted', () => {
    const lib = readFileSync(join(dir, 'lib.mjs'), 'utf8')
    expect(lib).toMatch(/'AMBER'/)
    expect(lib).toMatch(/screens · \$\{tally\.saves\} Saves · \$\{checks\} checks/)
  })
})
