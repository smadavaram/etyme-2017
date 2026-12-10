import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'

/**
 * Decision 207 and its amendment: the columns the start rule
 * (src/app/api/contracts/[id]/activate/start-waits-on.ts) reads, read from
 * the schema. Every one is defaulted or nullable, so existing rows keep working.
 */

const schema = readFileSync(join(process.cwd(), 'prisma/schema.prisma'), 'utf8')

function block(kind: 'model' | 'enum', name: string): string {
  const m = schema.match(new RegExp(`^${kind} ${name} \\{([\\s\\S]*?)^\\}`, 'm'))
  if (!m) throw new Error(`${kind} ${name} not found`)
  return m[1]
}
const line = (b: string, field: string) => b.split('\n').find((l) => new RegExp(`^\\s+${field}\\s`).test(l)) ?? ''

describe('the start rule has columns to read (decision 207)', () => {
  it('a job request says whether a start waits on a background check, and by default it does not', () => {
    expect(line(block('model', 'Requirement'), 'backgroundCheckMode')).toMatch(/BackgroundCheckMode\s+@default\(NOT_REQUIRED\)/)
    const e = block('enum', 'BackgroundCheckMode')
    for (const v of ['NOT_REQUIRED', 'PARALLEL', 'SEQUENCE_AFTER_BGC']) expect(e).toMatch(new RegExp(`\\b${v}\\b`))
  })

  it('a job request may set its own minimum years of experience, and none set means the company minimum', () => {
    expect(line(block('model', 'Requirement'), 'minExperienceYears')).toMatch(/Int\?/)
  })

  it('a company minimum years of experience is optional, so a company that never set one reads 7', () => {
    expect(line(block('model', 'Company'), 'minExperienceYears')).toMatch(/Int\?/)
  })

  it('an I-9 records the day each of its two sections was completed, both empty until done', () => {
    const v = block('model', 'Verification')
    expect(line(v, 'section1CompletedAt')).toMatch(/DateTime\?/)
    expect(line(v, 'section2CompletedAt')).toMatch(/DateTime\?/)
  })

  it('a background check records HR decision apart from the provider verdict, with who decided and when', () => {
    const v = block('model', 'Verification')
    expect(line(v, 'hrDecision')).toMatch(/BgcHrDecision\?/)
    expect(line(v, 'hrDecidedById')).toMatch(/String\?/)
    expect(line(v, 'hrDecidedAt')).toMatch(/DateTime\?/)
    const e = block('enum', 'BgcHrDecision')
    expect(e).toMatch(/\bPROCEED\b/)
    expect(e).toMatch(/\bDECLINE\b/)
  })

  it('years of experience are a kind of verification, holding verified years apart from claimed years', () => {
    expect(block('enum', 'VerificationType')).toMatch(/^\s+EXPERIENCE\b/m)
    const v = block('model', 'Verification')
    expect(line(v, 'verifiedYears')).toMatch(/Int\?/)
    expect(line(v, 'claimedYears')).toMatch(/Int\?/)
  })
})
