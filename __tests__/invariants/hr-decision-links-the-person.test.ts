import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import path from 'path'

// Decision 209, answer 8: one record per party. HR's background-check
// decision names the person who decided by a link to her record.
const schema = readFileSync(path.join(process.cwd(), 'prisma/schema.prisma'), 'utf8')
const model = (name: string) => schema.slice(schema.indexOf(`model ${name} {`), schema.indexOf('\n}', schema.indexOf(`model ${name} {`)))

describe('HR’s background-check decision links to the person’s record', () => {
  it('the person who decided is a relation to Person, never a bare id', () => {
    expect(model('Verification')).toMatch(/hrDecidedBy\s+Person\?\s+@relation\("verificationHrDecidedBy", fields: \[hrDecidedById\], references: \[id\]\)/)
  })
  it('a person’s record lists the decisions she made, on the same relation', () => {
    expect(model('Person')).toMatch(/Verification\[\]\s+@relation\("verificationHrDecidedBy"\)/)
  })
})
