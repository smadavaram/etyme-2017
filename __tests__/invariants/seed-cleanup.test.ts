import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import {
  CLEANUP_PHRASE, PRODUCT_LEDGER_SOURCES, SHARED_LEDGER_SOURCES, SEED_CV_TEXT, SEED_CREDIT_NOTE, SEED_MATCH_OVERRIDE, SEED_VISA_FILED_NOTE, SEED_VISA_FILES,
} from '@/lib/seed-cleanup'

/**
 * The markers lib/seed-cleanup deletes by. Each has to be something only
 * a seed wrote, and each has to stay in step with the seed that wrote it.
 */

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f)
    return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(f) ? [p] : []
  })
}
const SRC = files(join(__dirname, '../../src'))
const read = (rel: string) => readFileSync(join(__dirname, '../../src', rel), 'utf8')

describe('what the cleanup deletes by', () => {
  it("only the seed and the money-event ledger write journal entries, journal lines or ledger accounts, so the cleanup's key can tell the two apart", () => {
    const writes = /\b(journalEntry|journalLine|ledgerAccount)\.(create|createMany|createManyAndReturn|upsert)\b/
    const writers = SRC.filter((f) => writes.test(readFileSync(f, 'utf8'))).map((f) => f.split('/src/')[1])
    // A third writer means lib/seed-cleanup's key has to be rethought
    // before the cleanup is run again.
    expect(writers.sort()).toEqual(['lib/money/ledger-events.ts', 'lib/seed-order-to-cash.ts'])
  })

  it('every source only the money-event ledger books under is refused by the cleanup, and a source it shares with the seed is taken only by a seed record\'s id, so a real booking is never taken as the seed\'s', () => {
    const events = read('lib/money/ledger-events.ts')
    const booked = new Set([...events.matchAll(/source:\s*'([A-Z_]+)'/g)].map((m) => m[1]))
    for (const s of ['PAYMENT', 'PAYMENT_RUN', 'CREDIT_NOTE', 'VENDOR_BILL']) expect(booked.has(s) || events.includes(`'${s}'`)).toBe(true)
    for (const s of booked) expect(PRODUCT_LEDGER_SOURCES.has(s) || SHARED_LEDGER_SOURCES.has(s), s).toBe(true)
    // The type every booking is written under names the same sources and
    // no other, so a source passed as a variable is held to the list too.
    const union = /export type LedgerSource = ([^\n]+)/.exec(events)?.[1] ?? ''
    const all = [...PRODUCT_LEDGER_SOURCES, ...SHARED_LEDGER_SOURCES].sort()
    expect([...union.matchAll(/'([A-Z_]+)'/g)].map((m) => m[1]).sort()).toEqual(all)
    for (const s of booked) expect(all).toContain(s)
    // And the cleanup's own key refuses them before it reads anything else.
    expect(read('lib/seed-cleanup.ts')).toMatch(/if \(!s\) return false\s+(?:\/\/[^\n]*\s+)?if \(PRODUCT_LEDGER_SOURCES\.has\(e\.source\)\) return false/)
  })

  it("the seed's CV is matched whole, and a real CV using the same phrase is not", () => {
    const seeded =
      'Maya Lindqvist\nFreight audit — Toledo, OH\n\nSkills: Freight audit, Rate negotiation\nWork authorization: USC\n\n' +
      'Experience\nContract assignments delivering Freight audit and Rate negotiation work for enterprise clients.\n'
    expect(SEED_CV_TEXT.test(seeded)).toBe(true)
    expect(SEED_CV_TEXT.test('Contract assignments delivering Freight audit work for enterprise clients.\n')).toBe(false)
    expect(SEED_CV_TEXT.test(seeded + 'Led a team of four at Tern Logistics.\n')).toBe(false)
  })

  it('every sentence the cleanup matches on is still the one the seed writes', () => {
    const otc = read('lib/seed-order-to-cash.ts')
    expect(otc).toContain(SEED_CREDIT_NOTE)
    expect(otc).toContain(SEED_MATCH_OVERRIDE.slice(0, 60))
    const standing = read('lib/seed-standing.ts')
    expect(standing).toContain('fileHash: `seed:${v.id}`')
    expect(standing).toContain(SEED_VISA_FILED_NOTE)
    for (const f of SEED_VISA_FILES) expect(standing).toContain(f)
    expect(read('lib/seed-pipeline.ts')).toContain('Contract assignments delivering ${')
  })

  it('the run asks for a typed sentence, not a flag', () => {
    expect(CLEANUP_PHRASE).toBe('delete seed rows outside the demo world')
  })
})
